import { NextResponse, type NextRequest } from "next/server";
import { getAuth } from "@/lib/auth";
import { jsonError } from "@/lib/http";
import { isSameOriginRequest } from "@/lib/security/same-origin";
import {
  SESSION_COOKIE_NAME,
  clearSessionCookieOptions,
} from "@/lib/session";
import { readAuthSession } from "@/lib/session-server";

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return jsonError(
      403,
      "forbidden",
      "This request came from another site.",
    );
  }

  const response = NextResponse.json({ ok: true });
  response.headers.set("Cache-Control", "no-store");
  // Clear the provider/demo cookie first: Next's cookies.set replaces the
  // set-cookie header, which would drop the auth cookie deletions appended
  // below.
  response.cookies.set(SESSION_COOKIE_NAME, "", clearSessionCookieOptions());

  // Sign out of Better Auth (deletes the session row and its cookies) and
  // pass the cookie deletions through.
  const authSession = await readAuthSession();
  if (authSession) {
    try {
      const { headers: authHeaders } = await getAuth().api.signOut({
        headers: new Headers(request.headers),
        returnHeaders: true,
      });
      for (const cookie of authHeaders.getSetCookie()) {
        response.headers.append("set-cookie", cookie);
      }
    } catch {
      // Clearing the local cookies below still signs this browser out.
    }
  }

  return response;
}
