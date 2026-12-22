import { NextResponse, type NextRequest } from "next/server";
import { persistConnectionKeys } from "@/lib/account/connections";
import { readSessionFromCookies } from "@/lib/session-server";
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  sessionCookieOptions,
  sessionCredentials,
} from "@/lib/session";
import { hasStravaWriteScope } from "@/lib/strava/config";
import {
  clearStravaOAuthStateCookieOptions,
  readStravaOAuthStateToken,
  STRAVA_OAUTH_COOKIE,
  type StravaReturnTo,
} from "@/lib/strava/oauth-state";
import { exchangeStravaCode, StravaRequestError } from "@/lib/strava/server";

export const dynamic = "force-dynamic";

function finish(
  request: NextRequest,
  returnTo: StravaReturnTo,
  params: Record<string, string>,
  clearPending: boolean,
): NextResponse {
  const url = new URL(returnTo, request.nextUrl.origin);
  url.search = "";
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  const response = NextResponse.redirect(url, 303);
  response.headers.set("Cache-Control", "no-store");
  if (clearPending) {
    response.cookies.set(
      STRAVA_OAUTH_COOKIE,
      "",
      clearStravaOAuthStateCookieOptions(),
    );
  }
  return response;
}

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams;
  const pending = await readStravaOAuthStateToken(
    request.cookies.get(STRAVA_OAUTH_COOKIE)?.value,
  );
  const returnTo: StravaReturnTo = pending?.returnTo ?? "/automation";

  if (query.get("error")) {
    return finish(
      request,
      returnTo,
      { strava: "error", reason: "denied" },
      true,
    );
  }

  const code = query.get("code") ?? "";
  const state = query.get("state") ?? "";
  if (!pending || !code || !state || state !== pending.state) {
    return finish(
      request,
      returnTo,
      { strava: "error", reason: "state" },
      true,
    );
  }

  const session = await readSessionFromCookies();
  if (!session) {
    return finish(request, returnTo, { strava: "error", reason: "state" }, true);
  }
  if (session.demo) {
    return finish(
      request,
      returnTo,
      { strava: "error", reason: "demo" },
      true,
    );
  }

  try {
    const exchange = await exchangeStravaCode(code);
    const grantedScope = exchange.tokens.scope ?? query.get("scope");
    if (!hasStravaWriteScope(grantedScope)) {
      return finish(
        request,
        returnTo,
        { strava: "error", reason: "scope" },
        true,
      );
    }

    const nextCredentials = sessionCredentials(session);
    nextCredentials.stravaAccessToken = exchange.tokens.accessToken;
    nextCredentials.stravaRefreshToken = exchange.tokens.refreshToken;
    nextCredentials.stravaExpiresAt = exchange.tokens.expiresAt;
    nextCredentials.stravaAthleteId = exchange.athleteId;
    if (exchange.athleteName) {
      nextCredentials.stravaAthleteName = exchange.athleteName;
    } else {
      delete nextCredentials.stravaAthleteName;
    }
    nextCredentials.stravaConnectedAt = Math.floor(Date.now() / 1_000);
    if (exchange.tokens.scope) {
      nextCredentials.stravaScope = exchange.tokens.scope;
    } else {
      delete nextCredentials.stravaScope;
    }

    await persistConnectionKeys(session, nextCredentials);
    const token = await createSessionToken(nextCredentials);
    const response = finish(request, returnTo, { strava: "connected" }, true);
    response.cookies.set(SESSION_COOKIE_NAME, token, sessionCookieOptions());
    return response;
  } catch (error) {
    let reason = "server";
    if (error instanceof StravaRequestError) {
      if (error.kind === "rate_limited") reason = "rate";
      else if (error.kind === "unauthorized") reason = "auth";
      else if (error.kind === "not_configured") reason = "config";
    }
    return finish(request, returnTo, { strava: "error", reason }, true);
  }
}
