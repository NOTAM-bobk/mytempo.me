import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { providersFromSession, sessionHomePath } from "@/lib/providers";
import {
  SESSION_COOKIE_NAME,
  readSessionToken,
  type SessionPayload,
} from "@/lib/session";

/**
 * Read and decrypt the session cookie for server components and layouts.
 * Returns null when there is no cookie, or the cookie is invalid or expired.
 */
export async function readSessionFromCookies(): Promise<SessionPayload | null> {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  return readSessionToken(token);
}

export async function requireSession(): Promise<SessionPayload> {
  const session = await readSessionFromCookies();
  if (!session) redirect("/");
  return session;
}

export type IntervalsSession = SessionPayload & {
  apiKey: string;
  athleteId: string;
};

/**
 * Pages that read intervals.icu redirect to the home page for the connected
 * accounts when intervals.icu is missing (Recovery for Garmin, Automation for
 * Strava-only sessions, or the landing page).
 */
export async function requireIntervalsSession(): Promise<IntervalsSession> {
  const session = await requireSession();
  if (session.demo) {
    // Demo pages read sample data through the proxy, never real credentials.
    return { ...session, apiKey: "demo-mode", athleteId: "i0" };
  }
  if (!session.apiKey || !session.athleteId) {
    redirect(
      sessionHomePath(providersFromSession(session), Boolean(session.account)),
    );
  }
  return session as IntervalsSession;
}
