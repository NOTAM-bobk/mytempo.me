import { NextResponse } from "next/server";
import { persistConnectionKeys } from "@/lib/account/connections";
import { jsonError } from "@/lib/http";
import { providersFromSession } from "@/lib/providers";
import {
  SESSION_COOKIE_NAME,
  clearSessionCookieOptions,
  createSessionToken,
  sessionCookieOptions,
  sessionCredentials,
  type SessionInput,
  type SessionPayload,
} from "@/lib/session";
import { stravaFailure } from "./errors";
import { refreshStravaToken, StravaRequestError } from "./server";
import type { StravaTokens } from "./types";

export type StravaSession = SessionPayload & {
  stravaAccessToken: string;
  stravaRefreshToken: string;
  stravaExpiresAt: number;
  stravaAthleteId: string;
  stravaConnectedAt: number;
};

export function hasStravaAccount(
  session: SessionPayload | null | undefined,
): session is StravaSession {
  return Boolean(
    session &&
      !session.demo &&
      session.stravaAccessToken &&
      session.stravaRefreshToken &&
      session.stravaExpiresAt &&
      session.stravaAthleteId &&
      session.stravaConnectedAt,
  );
}

/** Refresh the access token shortly before it expires. */
const REFRESH_WINDOW_SECONDS = 300;

export type RefreshedStravaTokens = Pick<
  StravaTokens,
  "accessToken" | "refreshToken" | "expiresAt"
>;

export async function ensureStravaAccessToken(
  session: StravaSession,
  options: { fetchImpl?: typeof fetch } = {},
): Promise<{
  accessToken: string;
  refreshed: RefreshedStravaTokens | null;
}> {
  const now = Math.floor(Date.now() / 1_000);
  if (session.stravaExpiresAt - now > REFRESH_WINDOW_SECONDS) {
    return { accessToken: session.stravaAccessToken, refreshed: null };
  }
  try {
    const next = await refreshStravaToken(session.stravaRefreshToken, options);
    return {
      accessToken: next.accessToken,
      refreshed: {
        accessToken: next.accessToken,
        refreshToken: next.refreshToken,
        expiresAt: next.expiresAt,
      },
    };
  } catch (error) {
    // Only a real 400/401 from the token endpoint means the refresh token is
    // no longer valid. Other failures stay retryable so one Strava server
    // error does not remove the connection.
    const rejected =
      error instanceof StravaRequestError && error.kind === "unauthorized";
    // A temporary failure can still use a token that has not expired yet.
    if (session.stravaExpiresAt > now && !rejected) {
      return { accessToken: session.stravaAccessToken, refreshed: null };
    }
    if (error instanceof StravaRequestError) throw error;
    throw new StravaRequestError("upstream");
  }
}

function withRefreshedTokens(
  credentials: SessionInput,
  refreshed: RefreshedStravaTokens,
): SessionInput {
  return {
    ...credentials,
    stravaAccessToken: refreshed.accessToken,
    stravaRefreshToken: refreshed.refreshToken,
    stravaExpiresAt: refreshed.expiresAt,
  };
}

/** Store rotated Strava tokens in a fresh session cookie on the response. */
export async function setRefreshedStravaSession(
  response: NextResponse,
  session: SessionPayload,
  refreshed: RefreshedStravaTokens,
): Promise<void> {
  const next = withRefreshedTokens(sessionCredentials(session), refreshed);
  try {
    await persistConnectionKeys(session, next);
    const token = await createSessionToken(next);
    response.cookies.set(SESSION_COOKIE_NAME, token, sessionCookieOptions());
  } catch {
    // Keep the current session if it cannot be reissued.
  }
}

/**
 * Remove the Strava connection from the session, keeping other connected
 * providers and any signed-in zone2 account. Clears the cookie when Strava
 * was the only credential and there is no zone2 account.
 */
export async function clearStravaConnection(
  response: NextResponse,
  session: SessionPayload,
): Promise<void> {
  const next = sessionCredentials(session);
  delete next.stravaAccessToken;
  delete next.stravaRefreshToken;
  delete next.stravaExpiresAt;
  delete next.stravaAthleteId;
  delete next.stravaAthleteName;
  delete next.stravaConnectedAt;
  delete next.stravaScope;

  const providers = providersFromSession(next);
  if (!providers.intervals && !providers.garmin && !next.account) {
    response.cookies.set(SESSION_COOKIE_NAME, "", clearSessionCookieOptions());
    return;
  }
  try {
    await persistConnectionKeys(session, next);
    const token = await createSessionToken(next);
    response.cookies.set(SESSION_COOKIE_NAME, token, sessionCookieOptions());
  } catch {
    // Keep the current session if it cannot be reissued.
  }
}

/** Build a JSON error response for a failed Strava call. */
export async function stravaErrorResponse(
  error: unknown,
  session?: SessionPayload | null,
): Promise<NextResponse> {
  const failure = stravaFailure(error);
  const response = jsonError(failure.status, failure.code, failure.message, {
    headers:
      failure.retryAfterSeconds !== undefined
        ? { "Retry-After": String(failure.retryAfterSeconds) }
        : undefined,
  });
  if (failure.clearStrava && session && !session.demo) {
    await clearStravaConnection(response, session);
  }
  return response;
}

export function noStoreJson(payload: unknown): NextResponse {
  const response = NextResponse.json(payload);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Vary", "Cookie");
  return response;
}
