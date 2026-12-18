import { cookies } from "next/headers";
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
