import { NextResponse, type NextRequest } from "next/server";
import { jsonError } from "@/lib/http";
import { isSameOriginRequest } from "@/lib/security/same-origin";
import {
  SESSION_COOKIE_NAME,
  clearSessionCookieOptions,
} from "@/lib/session";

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
  response.cookies.set(SESSION_COOKIE_NAME, "", clearSessionCookieOptions());
  return response;
}
