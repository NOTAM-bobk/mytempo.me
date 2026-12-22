import { NextResponse, type NextRequest } from "next/server";
import { persistConnectionKeys } from "@/lib/account/connections";
import { GarminMcpError } from "@/lib/garmin-mcp/client";
import {
  exchangeGarminMcpOAuthCode,
  GarminMcpOAuthError,
} from "@/lib/garmin-mcp/oauth";
import {
  clearOAuthStateCookieOptions,
  GARMIN_MCP_OAUTH_COOKIE,
  readOAuthStateToken,
} from "@/lib/garmin-mcp/oauth-state";
import { validateGarminMcpConnection } from "@/lib/garmin-mcp/validate";
import { readSessionFromCookies } from "@/lib/session-server";
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  sessionCookieOptions,
  sessionCredentials,
} from "@/lib/session";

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

function finish(
  request: NextRequest,
  params: Record<string, string>,
  clearPending: boolean,
) {
  const response = NextResponse.redirect(settingsUrl(request, params), 303);
  response.headers.set("Cache-Control", "no-store");
  if (clearPending) {
    response.cookies.set(
      GARMIN_MCP_OAUTH_COOKIE,
      "",
      clearOAuthStateCookieOptions(),
    );
  }
  return response;
}

function errorReason(error: unknown): string {
  if (error instanceof GarminMcpOAuthError) {
    return error.kind === "token" ? "auth" : "server";
  }
  if (error instanceof GarminMcpError) {
    return error.kind === "unauthorized" || error.kind === "forbidden"
      ? "auth"
      : "validation";
  }
  return "server";
}

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams;
  const pending = await readOAuthStateToken(
    request.cookies.get(GARMIN_MCP_OAUTH_COOKIE)?.value,
  );

  if (query.get("error")) {
    return finish(
      request,
      { garminMcp: "error", reason: "denied" },
      true,
    );
  }

  const code = query.get("code") ?? "";
  const state = query.get("state") ?? "";
  if (!pending || !code || !state || state !== pending.state) {
    return finish(request, { garminMcp: "error", reason: "state" }, true);
  }

  const session = await readSessionFromCookies();
  if (!session) {
    return NextResponse.redirect(new URL("/", request.nextUrl.origin));
  }

  try {
    const { accessToken } = await exchangeGarminMcpOAuthCode({
      tokenEndpoint: pending.tokenEndpoint,
      clientId: pending.clientId,
      ...(pending.clientSecret ? { clientSecret: pending.clientSecret } : {}),
      code,
      redirectUri: pending.redirectUri,
      codeVerifier: pending.verifier,
      ...(pending.resource ? { resource: pending.resource } : {}),
    });
    await validateGarminMcpConnection({
      url: pending.mcpUrl,
      token: accessToken,
    });

    const nextCredentials = sessionCredentials(session);
    nextCredentials.garminMcpUrl = pending.mcpUrl;
    nextCredentials.garminMcpToken = accessToken;
    await persistConnectionKeys(session, nextCredentials);
    const token = await createSessionToken(nextCredentials);

    const response = finish(request, { garminMcp: "connected" }, true);
    response.cookies.set(SESSION_COOKIE_NAME, token, sessionCookieOptions());
    return response;
  } catch (error) {
    return finish(
      request,
      { garminMcp: "error", reason: errorReason(error) },
      true,
    );
  }
}
