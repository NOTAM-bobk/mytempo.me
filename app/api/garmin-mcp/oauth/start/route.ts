import { NextResponse, type NextRequest } from "next/server";
import {
  GarminMcpError,
  normalizeGarminMcpUrl,
} from "@/lib/garmin-mcp/client";
import {
  buildGarminMcpAuthorizeUrl,
  createPkcePair,
  discoverGarminMcpOAuth,
  GarminMcpOAuthError,
  normalizeOAuthUrl,
  registerGarminMcpOAuthClient,
} from "@/lib/garmin-mcp/oauth";
import {
  createOAuthStateToken,
  GARMIN_MCP_OAUTH_COOKIE,
  oauthStateCookieOptions,
} from "@/lib/garmin-mcp/oauth-state";
import { normalizeOutboundUrl } from "@/lib/security/outbound-url";
import { connectRateLimiter } from "@/lib/security/rate-limit";
import { readSessionFromCookies } from "@/lib/session-server";
import { garminMcpUrlSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

function settingsUrl(request: NextRequest, params: Record<string, string>) {
  const url = request.nextUrl.clone();
  url.pathname = "/settings";
  url.search = "";
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return url;
}

function errorRedirect(request: NextRequest, reason: string) {
  const response = NextResponse.redirect(
    settingsUrl(request, { garminMcp: "error", reason }),
    303,
  );
  response.headers.set("Cache-Control", "no-store");
  return response;
}

function allowLocalMcp(): boolean {
  const raw = process.env.GARMIN_MCP_ALLOW_LOCAL?.trim().toLowerCase();
  return raw === "1" || raw === "true";
}

/** Callback URL registered with the authorization server. */
function resolveCallbackUrl(request: NextRequest): string | null {
  const configured = process.env.GARMIN_MCP_OAUTH_REDIRECT_URI?.trim();
  const candidate =
    configured ||
    new URL("/api/garmin-mcp/oauth/callback", request.nextUrl.origin).href;
  const checked = normalizeOutboundUrl(candidate, {
    allowLocal: allowLocalMcp(),
    maxLength: 300,
    allowSearch: false,
  });
  return checked.ok ? checked.url.href : null;
}

export async function GET(request: NextRequest) {
  const session = await readSessionFromCookies();
  if (!session) {
    return NextResponse.redirect(new URL("/", request.nextUrl.origin));
  }
  if (session.demo || !session.account) return errorRedirect(request, "account");
  const limit = connectRateLimiter.check(`garminMcpOAuth:${session.sid}`);
  if (!limit.allowed) return errorRedirect(request, "rate");

  const parsedUrl = garminMcpUrlSchema.safeParse(
    request.nextUrl.searchParams.get("url") ?? "",
  );
  if (!parsedUrl.success) return errorRedirect(request, "url");

  let mcpUrl: string;
  try {
    mcpUrl = normalizeGarminMcpUrl(parsedUrl.data);
  } catch {
    return errorRedirect(request, "url");
  }

  const callbackUrl = resolveCallbackUrl(request);
  if (!callbackUrl) return errorRedirect(request, "config");

  try {
    const server = await discoverGarminMcpOAuth(mcpUrl);
    const client = await registerGarminMcpOAuthClient(server, callbackUrl);
    const pkce = await createPkcePair();
    const stateToken = await createOAuthStateToken({
      state: pkce.state,
      verifier: pkce.verifier,
      mcpUrl,
      redirectUri: callbackUrl,
      tokenEndpoint: server.tokenEndpoint,
      clientId: client.clientId,
      ...(client.clientSecret ? { clientSecret: client.clientSecret } : {}),
      tokenAuthMethod: client.tokenAuthMethod,
      ...(server.resource ? { resource: server.resource } : {}),
      ...(server.scopes.length > 0
        ? { scope: server.scopes.join(" ") }
        : {}),
    });
    const authorizeUrl = normalizeOAuthUrl(
      buildGarminMcpAuthorizeUrl({
        server,
        clientId: client.clientId,
        redirectUri: callbackUrl,
        state: pkce.state,
        codeChallenge: pkce.challenge,
      }),
      { allowSearch: true },
    );
    const response = NextResponse.redirect(authorizeUrl, 302);
    response.headers.set("Cache-Control", "no-store");
    response.cookies.set(
      GARMIN_MCP_OAUTH_COOKIE,
      stateToken,
      oauthStateCookieOptions(),
    );
    return response;
  } catch (error) {
    let reason = "server";
    if (error instanceof GarminMcpOAuthError) reason = error.kind;
    else if (error instanceof GarminMcpError) reason = "discovery";
    return errorRedirect(request, reason);
  }
}
