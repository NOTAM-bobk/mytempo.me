import { cookies } from "next/headers";
import {
  SESSION_COOKIE_NAME,
  SessionConfigError,
  getSessionSecret,
  readSessionToken,
  type SessionPayload,
} from "@/lib/session";

/**
 * Read and decrypt the session cookie for server components and layouts.
 * Returns null when there is no cookie, the cookie is invalid or expired, or
 * SESSION_SECRET is not set.
 */
export async function readSessionFromCookies(): Promise<SessionPayload | null> {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  try {
    return await readSessionToken(token, getSessionSecret());
  } catch (error) {
    if (error instanceof SessionConfigError) return null;
    throw error;
  }
}
