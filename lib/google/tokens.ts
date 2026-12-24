import { z } from "zod";
import { getGoogleConnectionConfig } from "./config";

export const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
export const GOOGLE_REVOKE_URL = "https://oauth2.googleapis.com/revoke";

export type GoogleTokenFailureKind =
  | "unauthorized"
  | "rate_limited"
  | "upstream"
  | "network"
  | "invalid_response"
  | "config";

export class GoogleTokenError extends Error {
  readonly kind: GoogleTokenFailureKind;
  readonly status?: number;

  constructor(kind: GoogleTokenFailureKind, status?: number) {
    super(`Google token request failed: ${kind}`);
    this.name = "GoogleTokenError";
    this.kind = kind;
    this.status = status;
  }
}

export type GoogleTokenSet = {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: number;
  scope: string | null;
};

const DEFAULT_EXPIRES_IN_SECONDS = 3_600;

const tokenResponseSchema = z.object({
  access_token: z.string().min(1).max(4_096),
  refresh_token: z.string().min(1).max(4_096).optional().nullable(),
  expires_in: z.number().int().positive().max(86_400).optional().nullable(),
  scope: z.string().max(2_000).optional().nullable(),
  token_type: z.string().max(40).optional().nullable(),
});

type FetchLike = typeof fetch;

export type GoogleTokenRequestOptions = {
  signal?: AbortSignal;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
};

async function requestTokens(
  params: Record<string, string>,
  options: GoogleTokenRequestOptions = {},
): Promise<GoogleTokenSet> {
  const config = getGoogleConnectionConfig();
  if (!config) throw new GoogleTokenError("config");

  const body = new URLSearchParams({
    ...params,
    client_id: config.clientId,
    client_secret: config.clientSecret,
  });
  const fetchImpl = options.fetchImpl ?? fetch;
  let response: Response;
  try {
    response = await fetchImpl(GOOGLE_TOKEN_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body,
      cache: "no-store",
      redirect: "manual",
      signal: options.signal ?? AbortSignal.timeout(options.timeoutMs ?? 10_000),
    });
  } catch {
    throw new GoogleTokenError("network");
  }

  if (response.status === 400 || response.status === 401) {
    throw new GoogleTokenError("unauthorized", response.status);
  }
  if (response.status === 429) {
    throw new GoogleTokenError("rate_limited", 429);
  }
  if (!response.ok) {
    throw new GoogleTokenError("upstream", response.status);
  }

  let payload: unknown;
  try {
    payload = (await response.json()) as unknown;
  } catch {
    throw new GoogleTokenError("invalid_response", response.status);
  }
  const parsed = tokenResponseSchema.safeParse(payload);
  if (!parsed.success) {
    throw new GoogleTokenError("invalid_response", response.status);
  }
  const expiresIn =
    parsed.data.expires_in ?? DEFAULT_EXPIRES_IN_SECONDS;
  return {
    accessToken: parsed.data.access_token,
    refreshToken: parsed.data.refresh_token ?? null,
    expiresAt: Math.floor(Date.now() / 1_000) + expiresIn,
    scope: parsed.data.scope ?? null,
  };
}

export function exchangeGoogleCode(
  code: string,
  redirectUri: string,
  options: GoogleTokenRequestOptions = {},
): Promise<GoogleTokenSet> {
  return requestTokens(
    {
      code,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    },
    options,
  );
}

export function refreshGoogleToken(
  refreshToken: string,
  options: GoogleTokenRequestOptions = {},
): Promise<GoogleTokenSet> {
  return requestTokens(
    { refresh_token: refreshToken, grant_type: "refresh_token" },
    options,
  );
}

/**
 * Best-effort grant revocation when a Google connection is removed. Resolves
 * true when Google accepted the revoke call; never throws.
 */
export async function revokeGoogleToken(
  token: string,
  options: { fetchImpl?: FetchLike; timeoutMs?: number } = {},
): Promise<boolean> {
  if (!token) return false;
  const fetchImpl = options.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl(GOOGLE_REVOKE_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: new URLSearchParams({ token }),
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(options.timeoutMs ?? 3_000),
    });
    return response.ok;
  } catch {
    return false;
  }
}
