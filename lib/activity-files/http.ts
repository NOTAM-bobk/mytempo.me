import { NextResponse } from "next/server";
import {
  ActivityStoreError,
  isActivityStoreConfigured,
} from "@/lib/activity-files/db";
import { ActivityFileParseError } from "@/lib/activity-files/normalize";
import {
  ActivityStorageError,
  isActivityStorageConfigured,
} from "@/lib/activity-files/object-storage";
import type { ActivityFileLibraryReason } from "@/lib/activity-files/types";
import { jsonError } from "@/lib/http";
import { activityFileLimiter } from "@/lib/security/rate-limit";
import type { SessionPayload } from "@/lib/session";

/**
 * Shared 30-per-minute limit for upload, delete, stream, and download
 * requests. Returns a ready 429 reply, or null when the request may continue.
 */
export function activityFileRateLimitResponse(
  session: SessionPayload,
): NextResponse | null {
  const limit = activityFileLimiter.check(session.sid);
  if (limit.allowed) return null;
  return jsonError(
    429,
    "rate_limited",
    "Too many file actions. Wait a minute, then try again.",
    { headers: { "Retry-After": String(limit.retryAfterSeconds) } },
  );
}

/** JSON reply that is never cached and varies by session cookie. */
export function noStoreJson(payload: unknown, status = 200): NextResponse {
  const response = NextResponse.json(payload, { status });
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Vary", "Cookie");
  return response;
}

export type LibraryAvailability =
  | {
      available: true;
      accountId: string;
    }
  | {
      available: false;
      reason: ActivityFileLibraryReason;
      message: string;
    };

/**
 * Decide whether the signed-in visitor can use the activity file library.
 * Demo sessions, provider-only sessions, and deployments without Supabase
 * storage each get a clear reason instead of a generic error.
 */
export function libraryAvailability(session: SessionPayload): LibraryAvailability {
  if (session.demo) {
    return {
      available: false,
      reason: "demo",
      message:
        "Demo mode is read-only. Sign in to a zone2 account to upload and keep activity files.",
    };
  }
  if (!session.account) {
    return {
      available: false,
      reason: "account_required",
      message: "Sign in to a zone2 account to save activity files.",
    };
  }
  if (!isActivityStoreConfigured() || !isActivityStorageConfigured()) {
    return {
      available: false,
      reason: "storage_not_configured",
      message:
        "Activity file storage is not set up on this deployment. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, then redeploy.",
    };
  }
  return { available: true, accountId: session.account.id };
}

/** Error reply for a library that is not available to this session. */
export function availabilityErrorResponse(
  availability: Extract<LibraryAvailability, { available: false }>,
): NextResponse {
  switch (availability.reason) {
    case "demo":
      return jsonError(403, "demo_read_only", availability.message);
    case "account_required":
      return jsonError(403, "account_required", availability.message);
    case "storage_not_configured":
      return jsonError(503, "storage_not_configured", availability.message);
    case "storage_not_ready":
      return jsonError(503, "activity_store_not_ready", availability.message);
  }
}

/** Map service errors to short, safe JSON error replies. */
export function activityFileErrorResponse(error: unknown): NextResponse {
  if (error instanceof ActivityFileParseError) {
    return jsonError(400, "parse_error", error.message, { field: "file" });
  }
  if (error instanceof ActivityStoreError) {
    const status =
      error.status >= 400 && error.status <= 599 ? error.status : 502;
    return jsonError(status, error.code, error.message);
  }
  if (error instanceof ActivityStorageError) {
    const status =
      error.status >= 400 && error.status <= 599 ? error.status : 502;
    return jsonError(status, error.code, error.message);
  }
  return jsonError(
    500,
    "internal_error",
    "Something went wrong with activity file storage. Try again.",
  );
}
