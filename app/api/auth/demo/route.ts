import { NextResponse, type NextRequest } from "next/server";
import { isValidDateKey } from "@/lib/date-keys";
import { jsonError } from "@/lib/http";
import { providersFromSession } from "@/lib/providers";
import { demoSessionLimiter, getClientIp } from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/same-origin";
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  sessionCookieOptions,
} from "@/lib/session";

/**
 * Start a read-only demo session with sample data. No credentials are stored
 * and every proxy write is refused for demo sessions.
 */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return jsonError(
      403,
      "forbidden",
      "This request came from another site.",
    );
  }

  const limit = demoSessionLimiter.check(getClientIp(request));
  if (!limit.allowed) {
    return jsonError(
      429,
      "rate_limited",
      "Too many demo starts. Wait a few minutes, then try again.",
      { headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  // The browser sends its local date so demo data lines up with the viewer's
  // today. An empty or invalid body falls back to the server date.
  let demoDate: string | undefined;
  try {
    const body = (await request.json()) as { today?: unknown } | null;
    if (
      body &&
      typeof body === "object" &&
      typeof body.today === "string" &&
      isValidDateKey(body.today)
    ) {
      demoDate = body.today;
    }
  } catch {
    // No body or not JSON: use the server date.
  }

  try {
    const token = await createSessionToken({
      demo: true,
      ...(demoDate ? { demoDate } : {}),
    });
    const response = NextResponse.json({
      ok: true,
      home: "/calendar",
      providers: providersFromSession({ demo: true }),
    });
    response.headers.set("Cache-Control", "no-store");
    response.cookies.set(SESSION_COOKIE_NAME, token, sessionCookieOptions());
    return response;
  } catch {
    return jsonError(
      500,
      "internal_error",
      "Could not start the demo. Try again.",
    );
  }
}
