import { getGoogleAuthConfig } from "@/lib/auth/google-config";
import { normalizeOutboundUrl } from "@/lib/security/outbound-url";

export type GoogleConnectionKind = "tasks" | "calendar";

export type GoogleConnectionConfig = {
  clientId: string;
  clientSecret: string;
  redirectUri: string | null;
};

export const GOOGLE_AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth";
export const GOOGLE_OAUTH_CALLBACK_PATH = "/api/google/oauth/callback";

/** Read-only calendar list scope used to offer a calendar picker. */
export const GOOGLE_CALENDAR_LIST_SCOPE =
  "https://www.googleapis.com/auth/calendar.calendarlist.readonly";

/** Each connection asks only for the scope it needs. */
export const GOOGLE_CONNECTION_SCOPES: Record<
  GoogleConnectionKind,
  readonly string[]
> = {
  tasks: ["https://www.googleapis.com/auth/tasks"],
  calendar: [
    "https://www.googleapis.com/auth/calendar.events",
    GOOGLE_CALENDAR_LIST_SCOPE,
  ],
};

export function isGoogleConnectionKind(
  value: unknown,
): value is GoogleConnectionKind {
  return value === "tasks" || value === "calendar";
}

/**
 * Google connection sign-in reuses the Google Cloud OAuth client configured
 * for Gmail sign-in (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET). Add
 * https://zone2.fyi/api/google/oauth/callback (and the local callback) as an
 * authorized redirect URI in that client.
 */
export function getGoogleConnectionConfig(): GoogleConnectionConfig | null {
  const auth = getGoogleAuthConfig();
  if (!auth) return null;
  const redirectUri = process.env.GOOGLE_OAUTH_REDIRECT_URI?.trim() || null;
  return { ...auth, redirectUri };
}

export function isGoogleConnectionsConfigured(): boolean {
  return getGoogleConnectionConfig() !== null;
}

function allowLocalRedirect(): boolean {
  if (process.env.NODE_ENV !== "production") return true;
  const raw = process.env.GOOGLE_ALLOW_LOCAL?.trim().toLowerCase();
  return raw === "1" || raw === "true";
}

function firstHeaderValue(value: string | null): string | null {
  if (!value) return null;
  const first = value.split(",")[0]?.trim();
  return first || null;
}

/** The OAuth callback URL sent to Google. It must match the registered URI. */
export function resolveGoogleRedirectUri(
  request: Request,
  config: GoogleConnectionConfig,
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
    candidate = `${origin.replace(/\/+$/, "")}${GOOGLE_OAUTH_CALLBACK_PATH}`;
  }

  const checked = normalizeOutboundUrl(candidate, {
    allowLocal: allowLocalRedirect(),
    maxLength: 300,
    allowSearch: false,
  });
  if (!checked.ok) return null;
  if (checked.url.pathname !== GOOGLE_OAUTH_CALLBACK_PATH) return null;
  const { hostname, protocol } = checked.url;
  const isLocalHost =
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "[::1]";
  if (protocol !== "https:" && !(isLocalHost && allowLocalRedirect())) {
    return null;
  }
  return checked.url.href;
}

export function buildGoogleAuthorizeUrl(input: {
  clientId: string;
  redirectUri: string;
  state: string;
  kind: GoogleConnectionKind;
}): string {
  const url = new URL(GOOGLE_AUTHORIZE_URL);
  url.searchParams.set("client_id", input.clientId);
  url.searchParams.set("redirect_uri", input.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", GOOGLE_CONNECTION_SCOPES[input.kind].join(" "));
  // Offline access plus consent returns a refresh token so the connection
  // keeps working after the one-hour access token expires.
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("state", input.state);
  return url.toString();
}

/** True when the granted scope string includes what the connection needs. */
export function hasGoogleScope(
  scope: string | null | undefined,
  kind: GoogleConnectionKind,
): boolean {
  if (!scope) return false;
  const granted = new Set(scope.split(/\s+/).filter(Boolean));
  return GOOGLE_CONNECTION_SCOPES[kind].every((item) => granted.has(item));
}
