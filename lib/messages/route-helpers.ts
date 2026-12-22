import { NextResponse, type NextRequest } from "next/server";
import type { ZodError } from "zod";
import { jsonError } from "@/lib/http";
import { proxyFailure } from "@/lib/intervals/errors";
import { IntervalsRequestError } from "@/lib/intervals/server";
import { AccountStoreError } from "@/lib/account/supabase";
import { CoachStoreError } from "@/lib/coach/supabase";
import {
  MytempoForbiddenError,
  MytempoStoreError,
} from "@/lib/messages/supabase";
import {
  messageWriteLimiter,
  proxyRateLimiter,
} from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/same-origin";
import {
  SESSION_COOKIE_NAME,
  clearSessionCookieOptions,
  readSessionToken,
  type SessionPayload,
} from "@/lib/session";

export type MessageSession = SessionPayload & {
  apiKey: string;
  athleteId: string;
};

export type MessageAuth =
  | { ok: true; session: MessageSession; demo: boolean }
  | { ok: false; response: NextResponse };

const MAX_JSON_BODY_BYTES = 12_000;

function rateLimitResponse(retryAfterSeconds: number): NextResponse {
  return jsonError(
    429,
    "rate_limited",
    "Too many requests. Wait a few seconds, then try again.",
    { headers: { "Retry-After": String(retryAfterSeconds) } },
  );
}

/**
 * Shared auth guard for messaging routes. Reads and writes require a valid
 * session with intervals.icu connected, because the athlete ID is the chat
 * identity. Writes require same-origin and are refused in demo mode.
 */
export async function authorizeMessageRequest(
  request: NextRequest,
  options: { write?: boolean; allowAccountOnly?: boolean } = {},
): Promise<MessageAuth> {
  const write = options.write === true;

  if (write && !isSameOriginRequest(request)) {
    return {
      ok: false,
      response: jsonError(
        403,
        "forbidden",
        "This request came from another site.",
      ),
    };
  }

  let session: SessionPayload | null;
  try {
    session = await readSessionToken(
      request.cookies.get(SESSION_COOKIE_NAME)?.value,
    );
  } catch (error) {
    const failure = proxyFailure(error);
    return {
      ok: false,
      response: jsonError(failure.status, failure.code, failure.message),
    };
  }

  if (!session) {
    return {
      ok: false,
      response: jsonError(
        401,
        "reauth_required",
        "Connect your account to continue.",
      ),
    };
  }

  const readLimit = proxyRateLimiter.check(session.sid);
  if (!readLimit.allowed) {
    return { ok: false, response: rateLimitResponse(readLimit.retryAfterSeconds) };
  }

  if (session.demo) {
    if (write) {
      return {
        ok: false,
        response: jsonError(
          403,
          "demo_read_only",
          "Demo mode is read-only. Connect your account to send messages.",
        ),
      };
    }
    return {
      ok: true,
      session: { ...session, apiKey: "demo-mode", athleteId: "i0" },
      demo: true,
    };
  }

  // Zone2 Group uses the signed-in account's public ID, so it works before a
  // wearable is connected. intervals.icu chat still needs intervals.icu.
  if (options.allowAccountOnly && session.account) {
    if (write) {
      const writeLimit = messageWriteLimiter.check(session.sid);
      if (!writeLimit.allowed) {
        return {
          ok: false,
          response: rateLimitResponse(writeLimit.retryAfterSeconds),
        };
      }
    }
    return {
      ok: true,
      session: {
        ...session,
        apiKey: session.apiKey ?? "account-mode",
        athleteId: session.athleteId ?? session.account.publicId,
      },
      demo: false,
    };
  }

  if (!session.apiKey || !session.athleteId) {
    return {
      ok: false,
      response: jsonError(
        409,
        "intervals_not_connected",
        "Connect intervals.icu to use messaging.",
      ),
    };
  }

  if (write) {
    const writeLimit = messageWriteLimiter.check(session.sid);
    if (!writeLimit.allowed) {
      return {
        ok: false,
        response: rateLimitResponse(writeLimit.retryAfterSeconds),
      };
    }
  }

  return {
    ok: true,
    session: session as MessageSession,
    demo: false,
  };
}

export type JsonBodyResult =
  | { ok: true; body: unknown }
  | { ok: false; response: NextResponse };

export async function readJsonBody(
  request: NextRequest,
  maxBytes = MAX_JSON_BODY_BYTES,
): Promise<JsonBodyResult> {
  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.startsWith("application/json")) {
    return {
      ok: false,
      response: jsonError(415, "validation_error", "Send this request as JSON."),
    };
  }

  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    return {
      ok: false,
      response: jsonError(413, "validation_error", "The request is too large."),
    };
  }

  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return {
      ok: false,
      response: jsonError(
        400,
        "validation_error",
        "Could not read the request.",
      ),
    };
  }
  if (raw.length > maxBytes) {
    return {
      ok: false,
      response: jsonError(413, "validation_error", "The request is too large."),
    };
  }

  try {
    return { ok: true, body: JSON.parse(raw) as unknown };
  } catch {
    return {
      ok: false,
      response: jsonError(
        400,
        "validation_error",
        "Send a valid JSON body.",
      ),
    };
  }
}

export function validationFailure(error: ZodError): NextResponse {
  const issue = error.issues[0];
  const field =
    typeof issue?.path[0] === "string" ? issue.path[0] : undefined;
  return jsonError(
    400,
    "validation_error",
    issue?.message ?? "Check the message details and try again.",
    field ? { field } : undefined,
  );
}

export function noStoreJson(payload: unknown): NextResponse {
  const response = NextResponse.json(payload);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Vary", "Cookie");
  return response;
}

/** Map intervals.icu failures to the same safe envelope as other routes. */
export function upstreamErrorResponse(error: unknown): NextResponse {
  const failure = proxyFailure(error);
  const response = jsonError(failure.status, failure.code, failure.message, {
    headers:
      failure.code === "rate_limited" ? { "Retry-After": "60" } : undefined,
  });
  if (failure.clearSession) {
    response.cookies.set(SESSION_COOKIE_NAME, "", clearSessionCookieOptions());
  }
  return response;
}

/** Map errors from any messaging provider or storage layer. */
export function messageErrorResponse(error: unknown): NextResponse {
  if (error instanceof MytempoStoreError) {
    return jsonError(error.status, error.code, error.message);
  }
  if (error instanceof CoachStoreError) {
    return jsonError(error.status, error.code, error.message);
  }
  if (error instanceof AccountStoreError) {
    return jsonError(error.status, error.code, error.message);
  }
  if (error instanceof MytempoForbiddenError) {
    return jsonError(403, "forbidden", error.message);
  }
  if (error instanceof IntervalsRequestError) {
    return upstreamErrorResponse(error);
  }
  return jsonError(
    500,
    "internal_error",
    "Something went wrong on the server. Try again.",
  );
}
