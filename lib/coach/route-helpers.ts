import { NextResponse, type NextRequest } from "next/server";
import type { ZodError } from "zod";
import { jsonError } from "@/lib/http";
import {
  readAccountSession,
  type AccountSession,
} from "@/lib/account/route-helpers";
import { CoachStoreError } from "@/lib/coach/supabase";
import { coachWriteLimiter } from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/same-origin";

export type CoachAuth =
  | { ok: true; session: AccountSession }
  | { ok: false; response: NextResponse };

/**
 * Shared guard for coaching routes. Reads need a signed-in zone2 account.
 * Writes also require same-origin and are rate-limited per account.
 * Returns 401 before any storage call, so demo and provider-only sessions
 * never reach coaching data.
 */
export async function authorizeCoachRequest(
  request: NextRequest | null,
  options: { write?: boolean } = {},
): Promise<CoachAuth> {
  if (options.write === true) {
    if (!request || !isSameOriginRequest(request)) {
      return {
        ok: false,
        response: jsonError(
          403,
          "forbidden",
          "This request came from another site.",
        ),
      };
    }
  }
  const session = await readAccountSession();
  if (!session) {
    return {
      ok: false,
      response: jsonError(
        401,
        "account_required",
        "Sign in to your zone2 account to manage coaching.",
      ),
    };
  }
  if (options.write === true) {
    const limit = coachWriteLimiter.check(session.account.id);
    if (!limit.allowed) {
      return {
        ok: false,
        response: jsonError(
          429,
          "rate_limited",
          "Too many requests. Wait a minute, then try again.",
          { headers: { "Retry-After": String(limit.retryAfterSeconds) } },
        ),
      };
    }
  }
  return { ok: true, session };
}

export function coachErrorResponse(error: unknown): NextResponse {
  if (error instanceof CoachStoreError) {
    return jsonError(
      error.status,
      error.code,
      error.message,
      error.field ? { field: error.field } : undefined,
    );
  }
  return jsonError(
    500,
    "internal_error",
    "Something went wrong on the server. Try again.",
  );
}

export function coachValidationFailure(error: ZodError): NextResponse {
  const issue = error.issues[0];
  const field =
    typeof issue?.path[0] === "string" ? issue.path[0] : undefined;
  return jsonError(
    400,
    "validation_error",
    issue?.message ?? "Check the details and try again.",
    field ? { field } : undefined,
  );
}

export const COACH_NOT_CONFIGURED_MESSAGE =
  "Coaching needs shared storage on this deployment. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, then run the coaching database migration.";
