import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { noStoreJson, readJsonBody } from "@/lib/account/route-helpers";
import { dateKeyInTimeZone } from "@/lib/google/calendar";
import { googleProxyFailure } from "@/lib/google/errors";
import {
  GoogleApiError,
  listGoogleCalendarEvents,
  listGoogleCalendars,
  listGoogleTaskLists,
} from "@/lib/google/server";
import {
  ensureGoogleAccessToken,
  getGoogleCalendarId,
  getGoogleTaskListId,
  getGoogleTimeZone,
  setRefreshedGoogleSession,
} from "@/lib/google/session";
import { normalizeGoogleCalendarId } from "@/lib/google/shared";
import { jsonError } from "@/lib/http";
import { googleWriteRateLimiter } from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/same-origin";
import { readSessionFromCookies } from "@/lib/session-server";

export const dynamic = "force-dynamic";

const checkBodySchema = z
  .object({
    kind: z.enum(["tasks", "calendar"]),
  })
  .strict();

function failureResponse(error: unknown): NextResponse {
  const failure = googleProxyFailure(error);
  return jsonError(failure.status, failure.code, failure.message, {
    headers:
      failure.retryAfterSeconds !== undefined
        ? { "Retry-After": String(failure.retryAfterSeconds) }
        : undefined,
  });
}

/** Check that a Google connection still works and report what it can reach. */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "This request came from another site.");
  }
  const parsedBody = await readJsonBody(request, 1_024);
  if (!parsedBody.ok) return parsedBody.response;
  const parsed = checkBodySchema.safeParse(parsedBody.body);
  if (!parsed.success) {
    return jsonError(400, "validation_error", "Choose a Google connection.");
  }
  const { kind } = parsed.data;

  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(401, "unauthorized", "Sign in to check your connection.");
  }
  if (session.demo) {
    return jsonError(
      403,
      "demo_read_only",
      "Demo mode is read-only. Connect your account to check Google.",
    );
  }
  if (kind === "tasks" && !session.googleTasksAccessToken) {
    return jsonError(
      401,
      "reauth_required",
      "Connect Google Tasks in Settings first.",
    );
  }
  if (kind === "calendar" && (!session.googleCalendarAccessToken || !session.account)) {
    return jsonError(
      401,
      "reauth_required",
      "Connect Google Calendar in Settings first.",
    );
  }

  const limit = googleWriteRateLimiter.check(`googleCheck:${session.sid}`);
  if (!limit.allowed) {
    return jsonError(
      429,
      "rate_limited",
      "Too many connection checks. Wait a minute, then try again.",
      { headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  try {
    const { accessToken, refreshed } = await ensureGoogleAccessToken(
      session,
      kind,
    );
    let result: { ok: boolean; message: string; needsReconnect: boolean };

    if (kind === "tasks") {
      const lists = await listGoogleTaskLists(accessToken, {
        signal: request.signal,
      });
      const stored = getGoogleTaskListId(session);
      const storedList = stored
        ? (lists.find((list) => list.id === stored) ?? null)
        : null;
      const selected = storedList ?? lists[0] ?? null;
      const chosenMissing = stored !== null && storedList === null && selected !== null;
      result = {
        ok: true,
        message: selected
          ? chosenMissing
            ? `Google Tasks is ready. The chosen task list is not in your Google account, so new tasks go to ${selected.title}.`
            : `Google Tasks is ready. New tasks go to ${selected.title}.`
          : "Google Tasks is ready. No task list was found.",
        needsReconnect: false,
      };
    } else {
      try {
        const calendars = await listGoogleCalendars(accessToken, {
          signal: request.signal,
        });
        const stored = normalizeGoogleCalendarId(session.googleCalendarId);
        const selected = stored
          ? (calendars.find((calendar) => calendar.id === stored) ?? null)
          : (calendars.find((calendar) => calendar.primary) ??
            calendars[0] ??
            null);
        result = {
          ok: true,
          message: selected
            ? `Google Calendar is ready. Planned training copies to ${selected.name}.`
            : "Google Calendar is ready.",
          needsReconnect: false,
        };
      } catch (error) {
        if (
          error instanceof GoogleApiError &&
          error.kind === "insufficient_scope"
        ) {
          // The connection was approved before the calendar-list permission
          // was added. It can still read and copy events.
          const today = dateKeyInTimeZone(
            Date.now(),
            getGoogleTimeZone(session) ?? "UTC",
          );
          await listGoogleCalendarEvents(
            accessToken,
            { from: today, to: today },
            {
              calendarId: getGoogleCalendarId(session),
              timeZone: getGoogleTimeZone(session),
              signal: request.signal,
            },
          );
          result = {
            ok: true,
            message:
              "Google Calendar is ready for events. Connect Google Calendar again to allow choosing a calendar.",
            needsReconnect: true,
          };
        } else {
          throw error;
        }
      }
    }

    const response = noStoreJson(result);
    if (refreshed) {
      await setRefreshedGoogleSession(response, session, kind, refreshed);
    }
    return response;
  } catch (error) {
    return failureResponse(error);
  }
}
