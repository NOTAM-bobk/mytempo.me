import { normalizeOutboundUrl } from "@/lib/security/outbound-url";
import { normalizeGarminMcpUrl } from "./client";

/**
 * Minimal MCP OAuth 2.1 client for hosted Garmin MCP servers:
 * protected resource metadata (RFC 9728) → authorization server metadata
 * (RFC 8414) → dynamic client registration (RFC 7591) → authorization code
 * with PKCE S256 → token exchange. Every URL comes from the network, so each
 * one passes the outbound URL guard before it is used.
 */

export type GarminMcpOAuthErrorKind =
  | "discovery"
  | "registration"
  | "token"
  | "config";

export class GarminMcpOAuthError extends Error {
  readonly kind: GarminMcpOAuthErrorKind;

  constructor(kind: GarminMcpOAuthErrorKind, message?: string) {
    super(message ?? `Garmin MCP OAuth failed: ${kind}`);
    this.name = "GarminMcpOAuthError";
    this.kind = kind;
  }
}

export type GarminMcpOAuthServer = {
  issuer: string;
  authorizationEndpoint: string;
  tokenEndpoint: string;
  registrationEndpoint: string | null;
  resource: string | null;
  scopes: string[];
  tokenAuthMethods: string[];
};

export type GarminMcpOAuthClient = {
  clientId: string;
  clientSecret?: string;
  tokenAuthMethod: "none" | "client_secret_post";
};

export type GarminMcpOAuthFetchOptions = {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
};

const MAX_METADATA_BYTES = 64 * 1024;
const DEFAULT_TIMEOUT_MS = 12_000;

function allowLocalOAuth(): boolean {
  const raw = process.env.GARMIN_MCP_ALLOW_LOCAL?.trim().toLowerCase();
  return raw === "1" || raw === "true";
}

/** Validate an OAuth endpoint URL before fetching or redirecting to it. */
export function normalizeOAuthUrl(
  raw: string,
  options: { allowLocal?: boolean; maxLength?: number; allowSearch?: boolean } = {},
): string {
  const result = normalizeOutboundUrl(raw, {
    allowLocal: options.allowLocal ?? allowLocalOAuth(),
    maxLength: options.maxLength ?? 400,
    allowSearch: options.allowSearch ?? true,
  });
  if (!result.ok) {
    throw new GarminMcpOAuthError("discovery", "OAuth URL is not allowed.");
  }
  return result.url.href;
}

async function fetchJsonLimited(
  url: string,
  init: RequestInit,
  options: GarminMcpOAuthFetchOptions,
): Promise<{ status: number; body: unknown }> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(),
    options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
  );
  try {
    let response: Response;
    try {
      response = await fetchImpl(url, {
        ...init,
        cache: "no-store",
        redirect: "manual",
        signal: controller.signal,
      });
    } catch {
      throw new GarminMcpOAuthError("discovery", "Could not reach the server.");
    }
    const text = await response.text().catch(() => "");
    if (text.length > MAX_METADATA_BYTES) {
      await response.body?.cancel().catch(() => {});
      throw new GarminMcpOAuthError("discovery", "Server reply is too large.");
    }
    let body: unknown = null;
    if (text.trim()) {
      try {
        body = JSON.parse(text) as unknown;
      } catch {
        body = null;
      }
    }
    if (
      response.type === "opaqueredirect" ||
      (response.status >= 300 && response.status < 400)
    ) {
      return { status: 0, body: null };
    }
    return { status: response.status, body };
  } finally {
    clearTimeout(timer);
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function stringField(record: Record<string, unknown>, key: string): string | null {
  const value = record[key];
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function stringListField(
  record: Record<string, unknown>,
  key: string,
): string[] {
  const value = record[key];
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean);
}

function wellKnownSuffix(pathname: string): string {
  return pathname === "/" ? "" : pathname.replace(/\/+$/, "");
}

/** Find the protected resource metadata and the authorization server. */
export async function discoverGarminMcpOAuth(
  rawMcpUrl: string,
  options: GarminMcpOAuthFetchOptions = {},
): Promise<GarminMcpOAuthServer> {
  const mcpUrl = normalizeGarminMcpUrl(rawMcpUrl);
  const resourceUrl = new URL(mcpUrl);
  const prmCandidates = [
    `${resourceUrl.origin}/.well-known/oauth-protected-resource${wellKnownSuffix(
      resourceUrl.pathname,
    )}`,
    `${resourceUrl.origin}/.well-known/oauth-protected-resource`,
  ];

  let prm: Record<string, unknown> | null = null;
  for (const candidate of prmCandidates) {
    let url: string;
    try {
      url = normalizeOAuthUrl(candidate, { allowSearch: false });
    } catch {
      continue;
    }
    const reply = await fetchJsonLimited(
      url,
      { method: "GET", headers: { Accept: "application/json" } },
      options,
    );
    if (reply.status !== 200) continue;
    const record = asRecord(reply.body);
    if (!record) continue;
    if (stringListField(record, "authorization_servers").length > 0) {
      prm = record;
      break;
    }
  }
  if (!prm) {
    throw new GarminMcpOAuthError(
      "discovery",
      "The server did not publish sign-in details.",
    );
  }

  const issuerCandidates = stringListField(prm, "authorization_servers");
  const resource =
    typeof prm.resource === "string" && prm.resource.trim()
      ? prm.resource.trim()
      : mcpUrl;

  for (const issuerRaw of issuerCandidates) {
    let issuerUrl: URL;
    try {
      issuerUrl = new URL(normalizeOAuthUrl(issuerRaw, { allowSearch: false }));
    } catch {
      continue;
    }
    const issuer = issuerUrl.href.replace(/\/+$/, "");
    const suffix = wellKnownSuffix(issuerUrl.pathname);
    const metadataCandidates = [
      `${issuerUrl.origin}/.well-known/oauth-authorization-server${suffix}`,
      `${issuerUrl.origin}/.well-known/oauth-authorization-server`,
      `${issuerUrl.origin}/.well-known/openid-configuration${suffix}`,
      `${issuerUrl.origin}/.well-known/openid-configuration`,
    ];
    const tried = new Set<string>();
    for (const candidate of metadataCandidates) {
      let url: string;
      try {
        url = normalizeOAuthUrl(candidate, { allowSearch: false });
      } catch {
        continue;
      }
      if (tried.has(url)) continue;
      tried.add(url);
      const reply = await fetchJsonLimited(
        url,
        { method: "GET", headers: { Accept: "application/json" } },
        options,
      );
      if (reply.status !== 200) continue;
      const record = asRecord(reply.body);
      if (!record) continue;
      const authorizationEndpoint = stringField(record, "authorization_endpoint");
      const tokenEndpoint = stringField(record, "token_endpoint");
      if (!authorizationEndpoint || !tokenEndpoint) continue;

      const responseTypes = stringListField(record, "response_types_supported");
      if (responseTypes.length > 0 && !responseTypes.includes("code")) continue;
      const challengeMethods = stringListField(
        record,
        "code_challenge_methods_supported",
      );
      if (challengeMethods.length > 0 && !challengeMethods.includes("S256")) {
        continue;
      }

      let safeAuthorization: string;
      let safeToken: string;
      let safeRegistration: string | null = null;
      try {
        safeAuthorization = normalizeOAuthUrl(authorizationEndpoint, {
          allowSearch: false,
        });
        safeToken = normalizeOAuthUrl(tokenEndpoint, { allowSearch: false });
        const registrationEndpoint = stringField(
          record,
          "registration_endpoint",
        );
        if (registrationEndpoint) {
          safeRegistration = normalizeOAuthUrl(registrationEndpoint, {
            allowSearch: false,
          });
        }
      } catch {
        continue;
      }

      return {
        issuer,
        authorizationEndpoint: safeAuthorization,
        tokenEndpoint: safeToken,
        registrationEndpoint: safeRegistration,
        resource,
        scopes: stringListField(record, "scopes_supported"),
        tokenAuthMethods: stringListField(
          record,
          "token_endpoint_auth_methods_supported",
        ),
      };
    }
  }

  throw new GarminMcpOAuthError(
    "discovery",
    "The sign-in server details could not be read.",
  );
}

function pickTokenAuthMethod(
  supported: readonly string[],
): "none" | "client_secret_post" {
  if (supported.length === 0) return "client_secret_post";
  if (supported.includes("client_secret_post")) return "client_secret_post";
  if (supported.includes("none")) return "none";
  throw new GarminMcpOAuthError(
    "registration",
    "The server uses a client auth method mytempo.me does not support.",
  );
}

/** Register a public client for the callback URL with the authorization server. */
export async function registerGarminMcpOAuthClient(
  server: GarminMcpOAuthServer,
  redirectUri: string,
  options: GarminMcpOAuthFetchOptions = {},
): Promise<GarminMcpOAuthClient> {
  if (!server.registrationEndpoint) {
    throw new GarminMcpOAuthError(
      "registration",
      "The server does not allow automatic client registration.",
    );
  }
  const tokenAuthMethod = pickTokenAuthMethod(server.tokenAuthMethods);
  const payload: Record<string, unknown> = {
    client_name: "mytempo.me",
    redirect_uris: [redirectUri],
    grant_types: ["authorization_code"],
    response_types: ["code"],
    token_endpoint_auth_method: tokenAuthMethod,
  };
  if (server.scopes.length > 0) payload.scope = server.scopes.join(" ");

  const reply = await fetchJsonLimited(
    server.registrationEndpoint,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
    },
    options,
  );
  if (reply.status !== 200 && reply.status !== 201) {
    throw new GarminMcpOAuthError("registration", "Client registration failed.");
  }
  const record = asRecord(reply.body);
  const clientId = record ? stringField(record, "client_id") : null;
  if (!record || !clientId || clientId.length > 300) {
    throw new GarminMcpOAuthError("registration", "Client registration reply is incomplete.");
  }
  const clientSecret = stringField(record, "client_secret") ?? undefined;
  if (tokenAuthMethod === "client_secret_post") {
    if (!clientSecret || clientSecret.length > 600) {
      throw new GarminMcpOAuthError(
        "registration",
        "Client registration did not return a client secret.",
      );
    }
  }
  return {
    clientId,
    ...(clientSecret ? { clientSecret } : {}),
    tokenAuthMethod,
  };
}

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export async function createPkcePair(): Promise<{
  verifier: string;
  challenge: string;
  state: string;
}> {
  const verifier = base64Url(crypto.getRandomValues(new Uint8Array(48)));
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier),
  );
  return {
    verifier,
    challenge: base64Url(new Uint8Array(digest)),
    state: base64Url(crypto.getRandomValues(new Uint8Array(24))),
  };
}

export function buildGarminMcpAuthorizeUrl(input: {
  server: GarminMcpOAuthServer;
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
}): string {
  // Authorization endpoints commonly carry a query already; URL handles it.
  const url = new URL(
    normalizeOAuthUrl(input.server.authorizationEndpoint, {
      allowSearch: true,
    }),
  );
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", input.clientId);
  url.searchParams.set("redirect_uri", input.redirectUri);
  url.searchParams.set("state", input.state);
  url.searchParams.set("code_challenge", input.codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  if (input.server.resource) url.searchParams.set("resource", input.server.resource);
  if (input.server.scopes.length > 0) {
    url.searchParams.set("scope", input.server.scopes.join(" "));
  }
  return url.toString();
}

/** Exchange the authorization code for an access token. */
export async function exchangeGarminMcpOAuthCode(
  input: {
    tokenEndpoint: string;
    clientId: string;
    clientSecret?: string;
    code: string;
    redirectUri: string;
    codeVerifier: string;
    resource?: string;
  },
  options: GarminMcpOAuthFetchOptions = {},
): Promise<{ accessToken: string }> {
  const tokenEndpoint = normalizeOAuthUrl(input.tokenEndpoint, {
    allowSearch: false,
  });
  const form = new URLSearchParams({
    grant_type: "authorization_code",
    code: input.code,
    redirect_uri: input.redirectUri,
    client_id: input.clientId,
    code_verifier: input.codeVerifier,
  });
  if (input.clientSecret) form.set("client_secret", input.clientSecret);
  if (input.resource) form.set("resource", input.resource);

  const reply = await fetchJsonLimited(
    tokenEndpoint,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: form.toString(),
    },
    options,
  );
  if (reply.status !== 200) {
    throw new GarminMcpOAuthError("token", "Token exchange failed.");
  }
  const record = asRecord(reply.body);
  const accessToken = record ? stringField(record, "access_token") : null;
  if (!accessToken) {
    throw new GarminMcpOAuthError("token", "Token reply is incomplete.");
  }
  if (!/^[\x21-\x7E]{8,2048}$/.test(accessToken)) {
    throw new GarminMcpOAuthError("token", "Access token format is not supported.");
  }
  return { accessToken };
}
