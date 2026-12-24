import type { NextResponse } from "next/server";
import {
  persistConnectionKeys,
  type ConnectionKeys,
} from "@/lib/account/connections";
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  sessionCookieOptions,
  sessionCredentials,
  type SessionInput,
  type SessionPayload,
} from "@/lib/session";
import type { GoogleConnectionKind } from "./config";
import {
  GOOGLE_PRIMARY_CALENDAR_ID,
  normalizeGoogleCalendarId,
  normalizeGoogleTaskListId,
  normalizeGoogleTimeZone,
} from "./shared";
import { GoogleTokenError, refreshGoogleToken } from "./tokens";

export type GoogleConnectionTokens = {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  connectedAt: number;
};

export type RefreshedGoogleTokens = {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
};

/** Saved Google tokens for one connection kind, or null when not connected. */
export function getGoogleConnection(
  session: SessionPayload | null | undefined,
  kind: GoogleConnectionKind,
): GoogleConnectionTokens | null {
  if (!session || session.demo) return null;
  if (kind === "tasks") {
    if (
      !session.googleTasksAccessToken ||
      !session.googleTasksRefreshToken ||
      !session.googleTasksExpiresAt ||
      !session.googleTasksConnectedAt
    ) {
      return null;
    }
    return {
      accessToken: session.googleTasksAccessToken,
      refreshToken: session.googleTasksRefreshToken,
      expiresAt: session.googleTasksExpiresAt,
      connectedAt: session.googleTasksConnectedAt,
    };
  }
  if (
    !session.googleCalendarAccessToken ||
    !session.googleCalendarRefreshToken ||
    !session.googleCalendarExpiresAt ||
    !session.googleCalendarConnectedAt
  ) {
    return null;
  }
  return {
    accessToken: session.googleCalendarAccessToken,
    refreshToken: session.googleCalendarRefreshToken,
    expiresAt: session.googleCalendarExpiresAt,
    connectedAt: session.googleCalendarConnectedAt,
  };
}

/** Build connection tokens from saved account keys (used by background sync). */
export function googleConnectionFromKeys(
  keys: ConnectionKeys | null | undefined,
  kind: GoogleConnectionKind,
): GoogleConnectionTokens | null {
  if (!keys) return null;
  if (kind === "tasks") {
    if (
      !keys.googleTasksAccessToken ||
      !keys.googleTasksRefreshToken ||
      !keys.googleTasksExpiresAt ||
      !keys.googleTasksConnectedAt
    ) {
      return null;
    }
    return {
      accessToken: keys.googleTasksAccessToken,
      refreshToken: keys.googleTasksRefreshToken,
      expiresAt: keys.googleTasksExpiresAt,
      connectedAt: keys.googleTasksConnectedAt,
    };
  }
  if (
    !keys.googleCalendarAccessToken ||
    !keys.googleCalendarRefreshToken ||
    !keys.googleCalendarExpiresAt ||
    !keys.googleCalendarConnectedAt
  ) {
    return null;
  }
  return {
    accessToken: keys.googleCalendarAccessToken,
    refreshToken: keys.googleCalendarRefreshToken,
    expiresAt: keys.googleCalendarExpiresAt,
    connectedAt: keys.googleCalendarConnectedAt,
  };
}

/** Refresh the access token shortly before it expires. */
const REFRESH_WINDOW_SECONDS = 300;

export async function ensureGoogleTokens(
  connection: GoogleConnectionTokens | null,
  options: { fetchImpl?: typeof fetch } = {},
): Promise<{ accessToken: string; refreshed: RefreshedGoogleTokens | null }> {
  if (!connection) throw new GoogleTokenError("unauthorized", 401);

  const now = Math.floor(Date.now() / 1_000);
  if (connection.expiresAt - now > REFRESH_WINDOW_SECONDS) {
    return { accessToken: connection.accessToken, refreshed: null };
  }
  try {
    const next = await refreshGoogleToken(connection.refreshToken, options);
    return {
      accessToken: next.accessToken,
      refreshed: {
        accessToken: next.accessToken,
        refreshToken: next.refreshToken ?? connection.refreshToken,
        expiresAt: next.expiresAt,
      },
    };
  } catch (error) {
    // Only an explicit rejection means the refresh token is no longer valid.
    // Temporary failures can still use a token that has not expired yet.
    const rejected =
      error instanceof GoogleTokenError && error.kind === "unauthorized";
    if (connection.expiresAt > now && !rejected) {
      return { accessToken: connection.accessToken, refreshed: null };
    }
    if (error instanceof GoogleTokenError) throw error;
    throw new GoogleTokenError("upstream");
  }
}

export async function ensureGoogleAccessToken(
  session: SessionPayload,
  kind: GoogleConnectionKind,
  options: { fetchImpl?: typeof fetch } = {},
): Promise<{ accessToken: string; refreshed: RefreshedGoogleTokens | null }> {
  return ensureGoogleTokens(getGoogleConnection(session, kind), options);
}

export function applyRefreshedGoogleTokens(
  credentials: SessionInput,
  kind: GoogleConnectionKind,
  refreshed: RefreshedGoogleTokens,
): SessionInput {
  if (kind === "tasks") {
    return {
      ...credentials,
      googleTasksAccessToken: refreshed.accessToken,
      googleTasksRefreshToken: refreshed.refreshToken,
      googleTasksExpiresAt: refreshed.expiresAt,
    };
  }
  return {
    ...credentials,
    googleCalendarAccessToken: refreshed.accessToken,
    googleCalendarRefreshToken: refreshed.refreshToken,
    googleCalendarExpiresAt: refreshed.expiresAt,
  };
}

/**
 * Persist connection keys and issue a fresh session cookie for the next
 * credentials. Throws when the cookie cannot be issued.
 */
export async function persistGoogleSession(
  response: NextResponse,
  session: SessionPayload,
  next: SessionInput,
): Promise<void> {
  await persistConnectionKeys(session, next);
  const token = await createSessionToken(next);
  response.cookies.set(SESSION_COOKIE_NAME, token, sessionCookieOptions());
}

/** Store a refreshed Google access token in a fresh session cookie. */
export async function setRefreshedGoogleSession(
  response: NextResponse,
  session: SessionPayload,
  kind: GoogleConnectionKind,
  refreshed: RefreshedGoogleTokens,
): Promise<void> {
  const next = applyRefreshedGoogleTokens(
    sessionCredentials(session),
    kind,
    refreshed,
  );
  try {
    await persistGoogleSession(response, session, next);
  } catch {
    // Keep the current session if it cannot be reissued.
  }
}

/** Selected Google calendar ID, or "primary" when none was chosen. */
export function getGoogleCalendarId(
  session: SessionPayload | null | undefined,
): string {
  return (
    normalizeGoogleCalendarId(session?.googleCalendarId) ??
    GOOGLE_PRIMARY_CALENDAR_ID
  );
}

/** Selected Google task list ID, or null when the default list is used. */
export function getGoogleTaskListId(
  session: SessionPayload | null | undefined,
): string | null {
  return normalizeGoogleTaskListId(session?.googleTaskListId);
}

/** Stored IANA time zone for sync, or null when not set. */
export function getGoogleTimeZone(
  session: SessionPayload | null | undefined,
): string | null {
  return normalizeGoogleTimeZone(session?.googleTimeZone);
}

export function googleNoticeParam(kind: GoogleConnectionKind): string {
  return kind === "tasks" ? "googleTasks" : "googleCalendar";
}
