import { normalizeOutboundUrl } from "@/lib/security/outbound-url";
import { STRAVA_OAUTH_AUTHORIZE_URL, STRAVA_SCOPES } from "./types";

export type StravaConfig = {
  clientId: string;
  clientSecret: string;
  /** Optional explicit callback URL. When unset it is derived from the request. */
  redirectUri: string | null;
};

const CLIENT_ID_PATTERN = /^[A-Za-z0-9]{1,32}$/;
const CLIENT_SECRET_PATTERN = /^[\x21-\x7E]{8,128}$/;
const REDIRECT_PATH = "/api/strava/oauth/callback";

/**
 * Server-only Strava app credentials. Set STRAVA_CLIENT_ID and
 * STRAVA_CLIENT_SECRET in the hosting environment. STRAVA_REDIRECT_URI is
 * optional when the app runs on the same host that Strava redirects to.
 */
export function getStravaConfig(): StravaConfig | null {
  const clientId = process.env.STRAVA_CLIENT_ID?.trim() ?? "";
  const clientSecret = process.env.STRAVA_CLIENT_SECRET?.trim() ?? "";
  if (
    !CLIENT_ID_PATTERN.test(clientId) ||
    !CLIENT_SECRET_PATTERN.test(clientSecret)
  ) {
    return null;
  }
  const redirectUri = process.env.STRAVA_REDIRECT_URI?.trim() || null;
  return { clientId, clientSecret, redirectUri };
}

export function isStravaConfigured(): boolean {
  return getStravaConfig() !== null;
}

function allowLocalRedirect(): boolean {
  if (process.env.NODE_ENV !== "production") return true;
  const raw = process.env.STRAVA_ALLOW_LOCAL?.trim().toLowerCase();
  return raw === "1" || raw === "true";
}

function firstHeaderValue(value: string | null): string | null {
  if (!value) return null;
  const first = value.split(",")[0]?.trim();
  return first || null;
}

/**
 * The OAuth callback URL sent to Strava. It must match the redirect URI
 * registered with the Strava API application (the callback domain).
 */
export function resolveStravaRedirectUri(
  request: Request,
  config: StravaConfig,
): string | null {
  let candidate: string;
  if (config.redirectUri) {
    candidate = config.redirectUri;
  } else {
    const url = new URL(request.url);
    const forwardedHost =
      firstHeaderValue(request.headers.get("x-forwarded-host")) ??
      firstHeaderValue(request.headers.get("host"));
    const forwardedProto = firstHeaderValue(
      request.headers.get("x-forwarded-proto"),
    );
    let origin = url.origin;
    if (forwardedHost) {
      const proto = (
        forwardedProto ?? url.protocol.replace(":", "")
      ).toLowerCase();
      if (proto === "https" || proto === "http") {
        origin = `${proto}://${forwardedHost}`;
      }
    }
    candidate = `${origin.replace(/\/+$/, "")}${REDIRECT_PATH}`;
  }
  const checked = normalizeOutboundUrl(candidate, {
    allowLocal: allowLocalRedirect(),
    maxLength: 300,
    allowSearch: false,
  });
  if (!checked.ok) return null;
  // Keep the path exact so Strava's registered callback matches.
  if (checked.url.pathname !== REDIRECT_PATH) return null;
  const { hostname, protocol } = checked.url;
  const isLocalHost =
    hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
  // Public hosts always need HTTPS. Plain HTTP is only for local development
  // (or production with STRAVA_ALLOW_LOCAL=1).
  if (protocol !== "https:" && !(isLocalHost && allowLocalRedirect())) {
    return null;
  }
  return checked.url.href;
}

export function buildStravaAuthorizeUrl(input: {
  clientId: string;
  redirectUri: string;
  state: string;
  scopes?: readonly string[];
}): string {
  const url = new URL(STRAVA_OAUTH_AUTHORIZE_URL);
  url.searchParams.set("client_id", input.clientId);
  url.searchParams.set("redirect_uri", input.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("approval_prompt", "auto");
  url.searchParams.set("scope", (input.scopes ?? STRAVA_SCOPES).join(","));
  url.searchParams.set("state", input.state);
  return url.toString();
}

/** True when the granted scope string allows reading and updating activities. */
export function hasStravaWriteScope(scope: string | null): boolean {
  if (!scope) return true;
  const granted = new Set(scope.split(/[,\s]+/).filter(Boolean));
  return (
    granted.has("activity:write") &&
    (granted.has("activity:read_all") || granted.has("activity:read"))
  );
}
