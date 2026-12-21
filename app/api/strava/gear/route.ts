import { proxyRateLimiter } from "@/lib/security/rate-limit";
import { readSessionFromCookies } from "@/lib/session-server";
import { fetchStravaAthlete } from "@/lib/strava/server";
import {
  ensureStravaAccessToken,
  hasStravaAccount,
  noStoreJson,
  setRefreshedStravaSession,
  stravaErrorResponse,
} from "@/lib/strava/session";
import { jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Strava shoes and bikes for the rule editor's gear picker. */
export async function GET() {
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

  try {
    const { accessToken, refreshed } = await ensureStravaAccessToken(session);
    const athlete = await fetchStravaAthlete(accessToken);
    const response = noStoreJson({
      athlete: { id: athlete.id, name: athlete.name },
      shoes: athlete.shoes,
      bikes: athlete.bikes,
    });
    if (refreshed) {
      await setRefreshedStravaSession(response, session, refreshed);
    }
    return response;
  } catch (error) {
    return stravaErrorResponse(error, session);
  }
}
