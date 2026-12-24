import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { noStoreJson, readJsonBody } from "@/lib/account/route-helpers";
import { addDays } from "@/lib/date-keys";
import {
  dateKeyInTimeZone,
  googleOwnerKey,
} from "@/lib/google/calendar";
import { googleProxyFailure } from "@/lib/google/errors";
import {
  deleteOwnerTrainingCopies,
  GoogleApiError,
  listGoogleCalendars,
} from "@/lib/google/server";
import {
  applyRefreshedGoogleTokens,
  ensureGoogleAccessToken,
  getGoogleCalendarId,
  persistGoogleSession,
  setRefreshedGoogleSession,
} from "@/lib/google/session";
import {
  GOOGLE_CALENDAR_ID_PATTERN,
  GOOGLE_PRIMARY_CALENDAR_ID,
  normalizeGoogleCalendarId,
  normalizeGoogleTimeZone,
} from "@/lib/google/shared";
import { resetGoogleSyncHistory } from "@/lib/google/sync";
import { jsonError } from "@/lib/http";
import {
  googleWriteRateLimiter,
  proxyRateLimiter,
} from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/same-origin";
import { sessionCredentials } from "@/lib/session";
import { readSessionFromCookies } from "@/lib/session-server";

export const dynamic = "force-dynamic";

const calendarSelectSchema = z
  .object({
    calendarId: z
      .string()
      .trim()
      .regex(GOOGLE_CALENDAR_ID_PATTERN, "Choose a valid calendar."),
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

/** Calendars the athlete can use and the current choice. */
export async function GET(request: NextRequest) {
  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(401, "unauthorized", "Sign in to load Google calendars.");
  }
  if (session.demo || !session.googleCalendarAccessToken) {
    return jsonError(
      401,
      "reauth_required",
      "Connect Google Calendar in Settings to choose a calendar.",
    );
  }

  const limit = proxyRateLimiter.check(session.sid);
  if (!limit.allowed) {
    return jsonError(
      429,
      "rate_limited",
      "Too many requests. Wait a minute, then try again.",
      { headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  try {
    const { accessToken, refreshed } = await ensureGoogleAccessToken(
      session,
      "calendar",
    );
    const stored = normalizeGoogleCalendarId(session.googleCalendarId);
    let payload: Record<string, unknown>;
    try {
      const calendars = await listGoogleCalendars(accessToken, {
        signal: request.signal,
      });
      const selected = stored
        ? (calendars.find((calendar) => calendar.id === stored) ?? null)
        : (calendars.find((calendar) => calendar.primary) ??
          calendars[0] ??
          null);
      payload = {
        ok: true,
        calendars,
        selectedId:
          selected?.id ?? stored ?? GOOGLE_PRIMARY_CALENDAR_ID,
        selectedCalendar: selected,
        defaultToPrimary: stored === null,
        needsReconnect: false,
      };
    } catch (error) {
      if (
        error instanceof GoogleApiError &&
        error.kind === "insufficient_scope"
      ) {
        // Older connections lack the calendar-list permission. The picker
        // asks the person to connect again instead of failing the page.
        payload = {
          ok: true,
          calendars: [],
          selectedId: getGoogleCalendarId(session),
          selectedCalendar: null,
          defaultToPrimary: stored === null,
          needsReconnect: true,
        };
      } else {
        throw error;
      }
    }
    const response = noStoreJson(payload);
    if (refreshed) {
      await setRefreshedGoogleSession(response, session, "calendar", refreshed);
    }
    return response;
  } catch (error) {
    return failureResponse(error);
  }
}

/**
 * Choose which Google calendar receives planned training copies. Copies this
 * account added to the previous calendar are removed, and sync history starts
 * fresh for the new calendar.
 */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "This request came from another site.");
  }
  const parsedBody = await readJsonBody(request, 4_096);
  if (!parsedBody.ok) return parsedBody.response;
  const parsed = calendarSelectSchema.safeParse(parsedBody.body);
  if (!parsed.success) {
    return jsonError(400, "validation_error", "Choose a calendar.", {
      field: "calendarId",
    });
  }

  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(401, "unauthorized", "Sign in to choose a calendar.");
  }
  if (session.demo) {
    return jsonError(
      403,
      "demo_read_only",
      "Demo mode is read-only. Connect your account to choose a calendar.",
    );
  }
  if (!session.googleCalendarAccessToken || !session.account) {
    return jsonError(
      401,
      "reauth_required",
      "Connect Google Calendar in Settings to choose a calendar.",
    );
  }

  const limit = googleWriteRateLimiter.check(
    `googleCalendarChoice:${session.sid}`,
  );
  if (!limit.allowed) {
    return jsonError(
      429,
      "rate_limited",
      "Too many calendar changes. Wait a minute, then try again.",
      { headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  try {
    const { accessToken, refreshed } = await ensureGoogleAccessToken(
      session,
      "calendar",
    );
    const calendars = await listGoogleCalendars(accessToken, {
      signal: request.signal,
    });
    const chosen = calendars.find(
      (calendar) => calendar.id === parsed.data.calendarId,
    );
    if (!chosen) {
      return jsonError(
        404,
        "not_found",
        "Google did not find this calendar. Reload the list and try again.",
      );
    }

    const previousId = getGoogleCalendarId(session);
    let removedCopies = 0;
    let cleanupFailed = false;
    if (previousId !== chosen.id) {
      try {
        const owner = await googleOwnerKey(session.account.id);
        const timeZone =
          normalizeGoogleTimeZone(session.googleTimeZone) ?? "UTC";
        const today = dateKeyInTimeZone(Date.now(), timeZone);
        const cleanup = await deleteOwnerTrainingCopies(accessToken, {
          calendarId: previousId,
          owner,
          range: { from: addDays(today, -7), to: addDays(today, 180) },
        });
        removedCopies = cleanup.deleted;
        cleanupFailed = cleanup.failed || cleanup.remaining > 0;
      } catch {
        cleanupFailed = true;
      }
    }

    let next = sessionCredentials(session);
    if (refreshed) next = applyRefreshedGoogleTokens(next, "calendar", refreshed);
    next.googleCalendarId = chosen.id;
    const response = noStoreJson({
      ok: true,
      calendar: chosen,
      selectedId: chosen.id,
      removedCopies,
      cleanupFailed,
    });
    try {
      await persistGoogleSession(response, session, next);
    } catch {
      return jsonError(
        500,
        "internal_error",
        "Could not save the calendar choice. Try again.",
      );
    }
    if (previousId !== chosen.id) {
      await resetGoogleSyncHistory(session.account.id).catch(() => undefined);
    }
    return response;
  } catch (error) {
    return failureResponse(error);
  }
}
