import { NextResponse, type NextRequest } from "next/server";
import { jsonError } from "@/lib/http";
import {
  buildGoogleAuthorizeUrl,
  getGoogleConnectionConfig,
  isGoogleConnectionKind,
  resolveGoogleRedirectUri,
  type GoogleConnectionKind,
} from "@/lib/google/config";
import {
  createGoogleOAuthState,
  createGoogleOAuthStateToken,
  GOOGLE_OAUTH_COOKIE,
  googleOAuthStateCookieOptions,
} from "@/lib/google/oauth-state";
import { googleNoticeParam } from "@/lib/google/session";
import { connectRateLimiter } from "@/lib/security/rate-limit";
import { readSessionFromCookies } from "@/lib/session-server";

export const dynamic = "force-dynamic";

function finish(
  request: NextRequest,
  kind: GoogleConnectionKind,
  params: Record<string, string>,
): NextResponse {
  const url = new URL("/settings", request.nextUrl.origin);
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
  kind: GoogleConnectionKind,
  reason: string,
): NextResponse {
  return finish(request, kind, {
    [googleNoticeParam(kind)]: "error",
    reason,
  });
}

export async function GET(request: NextRequest) {
  const rawKind = request.nextUrl.searchParams.get("kind");
  if (!isGoogleConnectionKind(rawKind)) {
    return jsonError(
      400,
      "validation_error",
      "Choose Google Tasks or Google Calendar to connect.",
    );
  }
  const kind = rawKind;

  const session = await readSessionFromCookies();
  if (!session) {
    return NextResponse.redirect(new URL("/", request.nextUrl.origin), 303);
  }
  if (session.demo) return errorRedirect(request, kind, "demo");
  if (!session.account) return errorRedirect(request, kind, "account");

  const config = getGoogleConnectionConfig();
  const redirectUri = config ? resolveGoogleRedirectUri(request, config) : null;
  if (!config || !redirectUri) {
    return errorRedirect(request, kind, "config");
  }

  const limit = connectRateLimiter.check(`googleOAuth:${session.sid}:${kind}`);
  if (!limit.allowed) return errorRedirect(request, kind, "rate");

  try {
    const state = createGoogleOAuthState();
    const stateToken = await createGoogleOAuthStateToken({
      state,
      kind,
      returnTo: "/settings",
    });
    const authorizeUrl = buildGoogleAuthorizeUrl({
      clientId: config.clientId,
      redirectUri,
      state,
      kind,
    });
    const response = NextResponse.redirect(authorizeUrl, 302);
    response.headers.set("Cache-Control", "no-store");
    response.cookies.set(
      GOOGLE_OAUTH_COOKIE,
      stateToken,
      googleOAuthStateCookieOptions(),
    );
    return response;
  } catch {
    return errorRedirect(request, kind, "server");
  }
}
