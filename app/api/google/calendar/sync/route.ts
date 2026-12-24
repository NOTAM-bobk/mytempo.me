import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { readJsonBody } from "@/lib/account/route-helpers";
import { addDays, isValidDateKey } from "@/lib/date-keys";
import { googleProxyFailure } from "@/lib/google/errors";
import {
  applyRefreshedGoogleTokens,
  ensureGoogleAccessToken,
  getGoogleCalendarId,
  getGoogleTimeZone,
  persistGoogleSession,
} from "@/lib/google/session";
import { normalizeGoogleTimeZone } from "@/lib/google/shared";
import { recordGoogleSyncFailure, syncPlannedTrainingToGoogle } from "@/lib/google/sync";
import { loadGoogleSyncSourceEvents } from "@/lib/google/sync-source";
import { jsonError } from "@/lib/http";
import { proxyFailure } from "@/lib/intervals/errors";
import { IntervalsRequestError } from "@/lib/intervals/server";
import { googleWriteRateLimiter } from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/same-origin";
import { sessionCredentials } from "@/lib/session";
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
      .refine(
        (value) => normalizeGoogleTimeZone(value) !== null,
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

function syncFailureMessage(error: unknown): string {
  if (error instanceof IntervalsRequestError) return proxyFailure(error).message;
  if (
    error instanceof Error &&
    (error.name === "AccountStoreError" || error.name === "CoachStoreError")
  ) {
    return error.message;
  }
  const failure = googleProxyFailure(error);
  return failure.code === "internal_error"
    ? "Could not read planned training or reach Google. Try again."
    : failure.message;
}

/**
 * Site to Google sync: copy planned training (workouts and races) for the
 * requested range to the chosen Google Calendar and remove copies for plans
 * that no longer exist. Edits and deletions made in Google Calendar are kept.
 * The browser's time zone is stored on the account so background sync uses it.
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

  const calendarId = getGoogleCalendarId(session);
  const storedTimeZone = getGoogleTimeZone(session);
  const requestedTimeZone = normalizeGoogleTimeZone(timeZone);
  const effectiveTimeZone = requestedTimeZone ?? storedTimeZone ?? undefined;

  try {
    const { accessToken, refreshed } = await ensureGoogleAccessToken(
      session,
      "calendar",
    );

    // The source window is one local day wider on each side than the
    // requested range, matching the padded Google listing.
    const sourceRange = { from: addDays(from, -1), to: addDays(to, 1) };
    const sourceEvents = await loadGoogleSyncSourceEvents(
      {
        accountId: session.account.id,
        apiKey: session.apiKey,
        athleteId: session.athleteId,
      },
      sourceRange,
      request.signal,
    );
    const result = await syncPlannedTrainingToGoogle({
      accountId: session.account.id,
      accessToken,
      calendarId,
      range: { from, to },
      timeZone: effectiveTimeZone,
      sourceEvents,
      trigger: "browser",
      signal: request.signal,
    });

    const response = NextResponse.json({
      ok: true,
      result,
      lastSyncedAt: new Date().toISOString(),
    });
    response.headers.set("Cache-Control", "no-store");

    let next = sessionCredentials(session);
    if (refreshed) next = applyRefreshedGoogleTokens(next, "calendar", refreshed);
    const shouldStoreTimeZone =
      requestedTimeZone !== null && requestedTimeZone !== storedTimeZone;
    if (shouldStoreTimeZone) next.googleTimeZone = requestedTimeZone;
    if (refreshed || shouldStoreTimeZone) {
      try {
        await persistGoogleSession(response, session, next);
      } catch {
        // Keep the sync result even if the session cannot be reissued.
      }
    }
    return response;
  } catch (error) {
    await recordGoogleSyncFailure(
      session.account.id,
      syncFailureMessage(error),
    ).catch(() => undefined);
    return failureResponse(error);
  }
}
