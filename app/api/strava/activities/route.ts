import type { NextRequest } from "next/server";
import { jsonError } from "@/lib/http";
import { proxyRateLimiter } from "@/lib/security/rate-limit";
import { readSessionFromCookies } from "@/lib/session-server";
import { fetchStravaActivities } from "@/lib/strava/server";
import {
  ensureStravaAccessToken,
  hasStravaAccount,
  noStoreJson,
  setRefreshedStravaSession,
  stravaErrorResponse,
} from "@/lib/strava/session";

export const dynamic = "force-dynamic";

const DEFAULT_DAYS = 30;
const MAX_DAYS = 90;

function parseDays(value: string | null): number {
  if (!value) return DEFAULT_DAYS;
  if (!/^\d{1,2}$/.test(value)) return DEFAULT_DAYS;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 1) return DEFAULT_DAYS;
  return Math.min(parsed, MAX_DAYS);
}

/** Recent Strava activities for the automation test picker and recap periods. */
export async function GET(request: NextRequest) {
  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(401, "reauth_required", "Connect an account to continue.");
  }
  if (!hasStravaAccount(session)) {
    return jsonError(409, "strava_not_connected", "Connect Strava to continue.");
  }

  const limit = proxyRateLimiter.check(session.sid);
  if (!limit.allowed) {
    return jsonError(
      429,
      "rate_limited",
      "Too many requests. Wait a few seconds, then try again.",
      { headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const days = parseDays(request.nextUrl.searchParams.get("days"));
  const after = Math.floor(Date.now() / 1_000) - days * 24 * 60 * 60;

  try {
    const { accessToken, refreshed } = await ensureStravaAccessToken(session);
    const activities = await fetchStravaActivities(accessToken, {
      after,
      perPage: 100,
      page: 1,
    });
    activities.sort((a, b) => (b.startEpoch ?? 0) - (a.startEpoch ?? 0));
    const response = noStoreJson({ activities });
    if (refreshed) {
      await setRefreshedStravaSession(response, session, refreshed);
    }
    return response;
  } catch (error) {
    return stravaErrorResponse(error, session);
  }
}
