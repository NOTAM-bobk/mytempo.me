import { NextResponse, type NextRequest } from "next/server";
import { getAppUpdateStatus, triggerAppUpdate } from "@/lib/app-updates";
import { jsonError } from "@/lib/http";
import {
  appUpdateCheckLimiter,
  appUpdateRateLimiter,
} from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/same-origin";
import { readSessionFromCookies } from "@/lib/session-server";

function noStoreJson(payload: unknown): NextResponse {
  const response = NextResponse.json(payload);
  response.headers.set("Cache-Control", "no-store");
  return response;
}

function rateLimitResponse(message: string, retryAfterSeconds: number) {
  return jsonError(429, "rate_limited", message, {
    headers: { "Retry-After": String(retryAfterSeconds) },
  });
}

/** Compare the running build with the newest commit on GitHub. */
export async function GET() {
  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(
      401,
      "reauth_required",
      "Sign in to your account to check for updates.",
    );
  }
  const limit = appUpdateCheckLimiter.check(session.sid);
  if (!limit.allowed) {
    return rateLimitResponse(
      "Too many update checks. Wait a minute, then try again.",
      limit.retryAfterSeconds,
    );
  }
  const status = await getAppUpdateStatus();
  return noStoreJson({ ok: true, ...status });
}

/** Start an update: trigger the host deploy hook, when one is configured. */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "This request came from another site.");
  }
  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(
      401,
      "reauth_required",
      "Sign in to your account to update the app.",
    );
  }
  if (session.demo) {
    return jsonError(
      403,
      "demo_read_only",
      "Demo mode is read-only. Create a zone2 account to update the app.",
    );
  }
  const limit = appUpdateRateLimiter.check(session.sid);
  if (!limit.allowed) {
    return rateLimitResponse(
      "Too many update requests. Wait a few minutes, then try again.",
      limit.retryAfterSeconds,
    );
  }
  const result = await triggerAppUpdate();
  if (!result.ok) {
    return jsonError(502, "update_failed", result.message);
  }
  return noStoreJson({
    ok: true,
    triggered: result.triggered,
    ...(result.reason ? { reason: result.reason } : {}),
  });
}
