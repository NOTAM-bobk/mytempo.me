import { NextResponse, type NextRequest } from "next/server";
import { connectRateLimiter } from "@/lib/security/rate-limit";
import { readSessionFromCookies } from "@/lib/session-server";
import {
  buildStravaAuthorizeUrl,
  getStravaConfig,
  resolveStravaRedirectUri,
} from "@/lib/strava/config";
import {
  createStravaOAuthState,
  createStravaOAuthStateToken,
  STRAVA_OAUTH_COOKIE,
  stravaOAuthStateCookieOptions,
  type StravaReturnTo,
} from "@/lib/strava/oauth-state";

export const dynamic = "force-dynamic";

function safeReturnTo(value: string | null): StravaReturnTo {
  return value === "/settings" ? "/settings" : "/automation";
}

function finish(
  request: NextRequest,
  returnTo: StravaReturnTo,
  params: Record<string, string>,
): NextResponse {
  const url = new URL(returnTo, request.nextUrl.origin);
  url.search = "";
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  const response = NextResponse.redirect(url, 303);
  response.headers.set("Cache-Control", "no-store");
  return response;
}

function errorRedirect(
  request: NextRequest,
  returnTo: StravaReturnTo,
  reason: string,
): NextResponse {
  return finish(request, returnTo, { strava: "error", reason });
}

export async function GET(request: NextRequest) {
  const returnTo = safeReturnTo(request.nextUrl.searchParams.get("returnTo"));
  const session = await readSessionFromCookies();
  if (!session) {
    return NextResponse.redirect(new URL("/", request.nextUrl.origin), 303);
  }
  if (session.demo) return errorRedirect(request, returnTo, "demo");
  if (!session.account) return errorRedirect(request, returnTo, "account");

  const config = getStravaConfig();
  const redirectUri = config ? resolveStravaRedirectUri(request, config) : null;
  if (!config || !redirectUri) {
    return errorRedirect(request, returnTo, "config");
  }

  const limit = connectRateLimiter.check(`stravaOAuth:${session.sid}`);
  if (!limit.allowed) return errorRedirect(request, returnTo, "rate");

  try {
    const state = createStravaOAuthState();
    const stateToken = await createStravaOAuthStateToken({ state, returnTo });
    const authorizeUrl = buildStravaAuthorizeUrl({
      clientId: config.clientId,
      redirectUri,
      state,
    });
    const response = NextResponse.redirect(authorizeUrl, 302);
    response.headers.set("Cache-Control", "no-store");
    response.cookies.set(
      STRAVA_OAUTH_COOKIE,
      stateToken,
      stravaOAuthStateCookieOptions(),
    );
    return response;
  } catch {
    return errorRedirect(request, returnTo, "server");
  }
}
