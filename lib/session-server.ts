import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { accountInfoFromAuthUser } from "@/lib/auth/provision";
import { providersFromSession, sessionHomePath } from "@/lib/providers";
import {
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  readSessionToken,
  type SessionPayload,
} from "@/lib/session";

/**
 * Read the Better Auth session once per request. A valid signed session data
 * cookie answers from the cookie cache without touching Supabase, which keeps
 * free-tier usage low. Only signed-in account sessions reach this; demos stop
 * earlier.
 */
export const readAuthSession = cache(async () => {
  try {
    return await getAuth().api.getSession({ headers: await headers() });
  } catch {
    return null;
  }
});

const SESSION_ID_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;

function toAccountSession(
  authSession: NonNullable<Awaited<ReturnType<typeof readAuthSession>>>,
): SessionPayload | null {
  const account = accountInfoFromAuthUser(authSession.user);
  if (!account) return null;

  const now = Date.now();
  const createdMs = new Date(authSession.session.createdAt).getTime();
  const expiresMs = new Date(authSession.session.expiresAt).getTime();
  const exp = Math.max(
    Math.floor((Number.isFinite(expiresMs) ? expiresMs : now + SESSION_TTL_SECONDS * 1000) / 1000),
    Math.floor(now / 1000) + 60,
  );
  const iat = Math.min(
    Math.floor((Number.isFinite(createdMs) ? createdMs : now) / 1000),
    exp - 1,
  );
  const rawId = String(authSession.session.id ?? "");
  const sid = SESSION_ID_PATTERN.test(rawId)
    ? rawId
    : rawId.replace(/[^A-Za-z0-9_-]/g, "").padEnd(16, "0").slice(0, 64);

  return { v: 1, sid, iat, exp, account };
}

/**
 * Resolve the signed-in session for server components, layouts, and routes.
 *
 * - Better Auth owns account sign-in. Its user provides the account profile
 *   and its session id becomes the app session id.
 * - The app's own encrypted cookie keeps wearable/provider credentials (and
 *   demo mode). Provider credentials survive email/password or Gmail sign-in.
 * - Older cookies that carried an account without a Better Auth session no
 *   longer grant account access; those people sign in again once.
 */
export async function readSessionFromCookies(): Promise<SessionPayload | null> {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const appSession = token ? await readSessionToken(token) : null;

  // Demo sessions never combine with an account session.
  if (appSession?.demo === true) return appSession;

  const authSession = await readAuthSession();
  const accountSession = authSession ? toAccountSession(authSession) : null;

  if (appSession) {
    // Older cookies could carry an account profile. Account details now come
    // only from Better Auth, so drop any leftover account from the app cookie.
    const rest: SessionPayload = { ...appSession, account: undefined };
    if (accountSession) {
      return { ...rest, account: accountSession.account };
    }
    const hasProviders = Boolean(
      (rest.apiKey && rest.athleteId) ||
        rest.garminApiKey ||
        rest.garminMcpUrl ||
        rest.aiApiKey ||
        (rest.stravaAccessToken &&
          rest.stravaRefreshToken &&
          rest.stravaAthleteId),
    );
    return hasProviders ? rest : null;
  }

  return accountSession;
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
 * The intervals.icu session for pages that show a connect prompt instead of
 * redirecting when intervals.icu is missing. Returns null when not connected.
 */
export async function readIntervalsSession(): Promise<IntervalsSession | null> {
  const session = await requireSession();
  if (session.demo) {
    return { ...session, apiKey: "demo-mode", athleteId: "i0" };
  }
  if (!session.apiKey || !session.athleteId) return null;
  return session as IntervalsSession;
}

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
