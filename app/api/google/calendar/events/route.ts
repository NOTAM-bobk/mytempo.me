import { NextResponse, type NextRequest } from "next/server";
import { isValidDateKey } from "@/lib/date-keys";
import { googleProxyFailure } from "@/lib/google/errors";
import { listGoogleCalendarEventsForCalendars } from "@/lib/google/server";
import {
  ensureGoogleAccessToken,
  getGoogleCalendarId,
  getGoogleTimeZone,
  setRefreshedGoogleSession,
} from "@/lib/google/session";
import {
  MAX_GOOGLE_OVERLAY_CALENDARS,
  normalizeGoogleCalendarId,
  normalizeGoogleTimeZone,
} from "@/lib/google/shared";
import { jsonError } from "@/lib/http";
import { proxyRateLimiter } from "@/lib/security/rate-limit";
import { readSessionFromCookies } from "@/lib/session-server";

export const dynamic = "force-dynamic";

/** Google Calendar events for the signed-in session, in the requested range. */
export async function GET(request: NextRequest) {
  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(
      401,
      "unauthorized",
      "Sign in to load Google Calendar events.",
    );
  }
  if (session.demo || !session.googleCalendarAccessToken) {
    return jsonError(
      401,
      "reauth_required",
      "Connect Google Calendar in Settings to show events on your calendar.",
    );
  }

  const params = request.nextUrl.searchParams;
  const oldest = params.get("oldest") ?? "";
  const newest = params.get("newest") ?? "";
  if (!isValidDateKey(oldest) || !isValidDateKey(newest) || oldest > newest) {
    return jsonError(400, "invalid_query", "Provide a valid date range.");
  }

  // Optional overlay calendars. With none, events come from the chosen
  // Google calendar, as before.
  const requestedCalendars = params
    .getAll("calendar")
    .map((value) => value.trim())
    .filter(Boolean);
  if (requestedCalendars.length > MAX_GOOGLE_OVERLAY_CALENDARS) {
    return jsonError(
      400,
      "invalid_query",
      "Choose fewer Google calendars to overlay.",
      { field: "calendar" },
    );
  }
  const overlayCalendarIds: string[] = [];
  for (const value of requestedCalendars) {
    const id = normalizeGoogleCalendarId(value);
    if (!id) {
      return jsonError(400, "invalid_query", "Provide valid calendars.", {
        field: "calendar",
      });
    }
    if (!overlayCalendarIds.includes(id)) overlayCalendarIds.push(id);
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
    const timeZone =
      normalizeGoogleTimeZone(params.get("tz")) ?? getGoogleTimeZone(session);
    const events = await listGoogleCalendarEventsForCalendars(
      accessToken,
      { from: oldest, to: newest },
      overlayCalendarIds.length > 0
        ? overlayCalendarIds
        : [getGoogleCalendarId(session)],
      {
        timeZone,
        signal: request.signal,
      },
    );
    const response = NextResponse.json({ events });
    response.headers.set("Cache-Control", "no-store");
    if (refreshed) {
      await setRefreshedGoogleSession(response, session, "calendar", refreshed);
    }
    return response;
  } catch (error) {
    const failure = googleProxyFailure(error);
    return jsonError(failure.status, failure.code, failure.message, {
      headers:
        failure.retryAfterSeconds !== undefined
          ? { "Retry-After": String(failure.retryAfterSeconds) }
          : undefined,
    });
  }
}
