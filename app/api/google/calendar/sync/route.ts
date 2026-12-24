import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { readJsonBody } from "@/lib/account/route-helpers";
import { listAccountEvents } from "@/lib/account/supabase";
import { addDays, isValidDateKey } from "@/lib/date-keys";
import {
  googleEventMatches,
  googleOwnerKey,
  googleTrainingCopyStartDay,
  MAX_GOOGLE_SYNC_EVENTS,
  selectPlannedTrainingEvents,
  siteEventToGoogleBody,
  type GoogleTrainingEvent,
} from "@/lib/google/calendar";
import {
  CoachStoreError,
  isCoachStoreConfigured,
  listCoachCalendarEvents,
} from "@/lib/coach/supabase";
import { googleProxyFailure } from "@/lib/google/errors";
import {
  createTrainingGoogleEvent,
  deleteTrainingGoogleEvent,
  GoogleApiError,
  listTrainingGoogleEvents,
  updateTrainingGoogleEvent,
} from "@/lib/google/server";
import {
  ensureGoogleAccessToken,
  setRefreshedGoogleSession,
} from "@/lib/google/session";
import { jsonError } from "@/lib/http";
import { proxyFailure } from "@/lib/intervals/errors";
import { toPublicEvents } from "@/lib/intervals/sanitize";
import { intervalsGet, IntervalsRequestError } from "@/lib/intervals/server";
import type { CalendarEventSummary } from "@/lib/intervals/types";
import { eventTouchesRange } from "@/lib/planning";
import { googleWriteRateLimiter } from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/same-origin";
import { readSessionFromCookies } from "@/lib/session-server";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const MAX_SYNC_RANGE_DAYS = 92;

const syncBodySchema = z
  .object({
    from: z
      .string()
      .trim()
      .refine((value) => isValidDateKey(value), "Provide a valid start date."),
    to: z
      .string()
      .trim()
      .refine((value) => isValidDateKey(value), "Provide a valid end date."),
    timeZone: z
      .string()
      .trim()
      .min(1)
      .max(64)
      .regex(
        /^[A-Za-z0-9_+\-/]+$/,
        "Use a valid time zone name.",
      )
      .optional(),
  })
  .strict();

function failureResponse(error: unknown): NextResponse {
  if (error instanceof IntervalsRequestError) {
    const failure = proxyFailure(error);
    return jsonError(failure.status, failure.code, failure.message, {
      headers:
        failure.code === "rate_limited" ? { "Retry-After": "60" } : undefined,
    });
  }
  const failure = googleProxyFailure(error);
  return jsonError(failure.status, failure.code, failure.message, {
    headers:
      failure.retryAfterSeconds !== undefined
        ? { "Retry-After": String(failure.retryAfterSeconds) }
        : undefined,
  });
}

/**
 * Two-way sync, site to Google: copy planned training (workouts and races)
 * for the requested range to Google Calendar and remove copies for plans
 * that no longer exist. Google events are matched by private extended
 * properties, so no local mapping table is needed.
 */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "This request came from another site.");
  }
  const parsedBody = await readJsonBody(request, 4_096);
  if (!parsedBody.ok) return parsedBody.response;
  const parsed = syncBodySchema.safeParse(parsedBody.body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return jsonError(
      400,
      "validation_error",
      issue?.message ?? "Provide a valid date range.",
    );
  }
  const { from, to, timeZone } = parsed.data;
  if (from > to || addDays(from, MAX_SYNC_RANGE_DAYS) < to) {
    return jsonError(
      400,
      "validation_error",
      "Choose a date range of 92 days or less.",
    );
  }

  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(401, "unauthorized", "Sign in to sync Google Calendar.");
  }
  if (session.demo) {
    return jsonError(
      403,
      "demo_read_only",
      "Demo mode is read-only. Connect your account to sync Google Calendar.",
    );
  }
  if (!session.googleCalendarAccessToken || !session.account) {
    return jsonError(
      401,
      "reauth_required",
      "Connect Google Calendar in Settings to sync planned training.",
    );
  }

  const limit = googleWriteRateLimiter.check(`googleSync:${session.sid}`);
  if (!limit.allowed) {
    return jsonError(
      429,
      "rate_limited",
      "Too many calendar syncs. Wait a minute, then try again.",
      { headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  try {
    const { accessToken, refreshed } = await ensureGoogleAccessToken(
      session,
      "calendar",
    );

    // Read planned events from the same source the calendar shows: intervals.icu
    // (when connected), account events, and coach-assigned activities. The
    // source window is one local day wider on each side than the requested
    // range, matching the padded Google listing.
    const sourceRange = { from: addDays(from, -1), to: addDays(to, 1) };
    let sourceEvents: CalendarEventSummary[] = [];
    if (session.apiKey && session.athleteId) {
      const raw = await intervalsGet(
        `/athlete/${encodeURIComponent(session.athleteId)}/events`,
        session.apiKey,
        {
          query: { oldest: sourceRange.from, newest: sourceRange.to },
          signal: request.signal,
        },
      );
      const events = toPublicEvents(raw);
      if (!events) throw new IntervalsRequestError("invalid_response");
      sourceEvents = events;
    } else {
      const events = await listAccountEvents(session.account.id, 1_000);
      sourceEvents = events.filter((event) => eventTouchesRange(event, sourceRange));
    }
    if (isCoachStoreConfigured()) {
      try {
        const coachEvents = await listCoachCalendarEvents({
          athleteAccountId: session.account.id,
          from: sourceRange.from,
          to: sourceRange.to,
        });
        sourceEvents = [...sourceEvents, ...coachEvents];
      } catch (error) {
        // Do not delete copies when coach plans could not be read.
        if (!(error instanceof CoachStoreError && error.code === "coach_not_ready")) {
          throw error;
        }
      }
    }
    const planned = selectPlannedTrainingEvents(sourceEvents).slice(
      0,
      MAX_GOOGLE_SYNC_EVENTS,
    );
    const plannedIds = new Set(planned.map((event) => event.id));
    const owner = await googleOwnerKey(session.account.id);

    const existing = (
      await listTrainingGoogleEvents(accessToken, { from, to }, {
        signal: request.signal,
      })
    ).filter((item) => item.owner === owner);
    const byPlanId = new Map<string, GoogleTrainingEvent[]>();
    for (const item of existing) {
      const list = byPlanId.get(item.zone2EventId) ?? [];
      list.push(item);
      byPlanId.set(item.zone2EventId, list);
    }

    let pushed = 0;
    let updated = 0;
    let removed = 0;
    let writes = 0;

    // Remove copies for plans that are gone or duplicated. A copy outside the
    // padded local source window belongs to another range (or time zone edge)
    // and stays until that range is synced.
    for (const [planId, copies] of byPlanId) {
      const keepFirst = plannedIds.has(planId) ? 1 : 0;
      for (const copy of copies.slice(keepFirst)) {
        if (writes >= MAX_GOOGLE_SYNC_EVENTS) break;
        if (!plannedIds.has(planId)) {
          const startDay = googleTrainingCopyStartDay(copy);
          if (startDay < sourceRange.from || startDay > sourceRange.to) continue;
        }
        await deleteTrainingGoogleEvent(accessToken, copy.id, {
          signal: request.signal,
        });
        writes += 1;
        removed += 1;
      }
    }

    for (const event of planned) {
      if (writes >= MAX_GOOGLE_SYNC_EVENTS) break;
      const body = siteEventToGoogleBody(event, timeZone, owner);
      if (!body) continue;
      const copies = byPlanId.get(event.id);
      const current = copies?.[0];
      if (current) {
        if (googleEventMatches(current, body)) continue;
        try {
          await updateTrainingGoogleEvent(accessToken, current.id, body, {
            signal: request.signal,
          });
        } catch (error) {
          if (error instanceof GoogleApiError && error.kind === "not_found") {
            await createTrainingGoogleEvent(accessToken, body, {
              signal: request.signal,
            });
          } else {
            throw error;
          }
        }
        writes += 1;
        updated += 1;
      } else {
        await createTrainingGoogleEvent(accessToken, body, {
          signal: request.signal,
        });
        writes += 1;
        pushed += 1;
      }
    }

    const response = NextResponse.json({ ok: true, pushed, updated, removed });
    response.headers.set("Cache-Control", "no-store");
    if (refreshed) {
      await setRefreshedGoogleSession(response, session, "calendar", refreshed);
    }
    return response;
  } catch (error) {
    return failureResponse(error);
  }
}
