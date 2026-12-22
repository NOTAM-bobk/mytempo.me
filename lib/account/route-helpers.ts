import { NextResponse, type NextRequest } from "next/server";
import type { AccountInfo } from "@/lib/account/rules";
import {
  AccountStoreError,
  type StoredAccount,
} from "@/lib/account/supabase";
import { jsonError } from "@/lib/http";
import type { SessionPayload } from "@/lib/session";
import { readSessionFromCookies } from "@/lib/session-server";

export type AccountSession = SessionPayload & { account: AccountInfo };

/** A signed-in zone2 account from Better Auth, never a demo or provider-only session. */
export async function readAccountSession(): Promise<AccountSession | null> {
  const session = await readSessionFromCookies();
  if (!session || session.demo === true || !session.account) return null;
  return session as AccountSession;
}

export function toAccountInfo(account: StoredAccount): AccountInfo {
  return {
    id: account.id,
    email: account.email,
    publicId: account.publicId,
    displayName: account.displayName,
    namePublic: account.namePublic,
  };
}

export function accountErrorResponse(error: unknown): NextResponse {
  if (error instanceof AccountStoreError) {
    return jsonError(error.status, error.code, error.message, {
      headers:
        error.code === "rate_limited" ? { "Retry-After": "60" } : undefined,
    });
  }
  return jsonError(
    500,
    "internal_error",
    "Something went wrong on the server. Try again.",
  );
}

export function noStoreJson(payload: unknown): NextResponse {
  const response = NextResponse.json(payload);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Vary", "Cookie");
  return response;
}

export type JsonBodyResult =
  | { ok: true; body: unknown }
  | { ok: false; response: NextResponse };

/** Read a small JSON body with content-type and byte limits. */
export async function readJsonBody(
  request: NextRequest,
  maxBytes = 4_096,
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
      response: jsonError(400, "validation_error", "Could not read the request."),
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
      response: jsonError(400, "validation_error", "Send a valid JSON body."),
    };
  }
}

export function rateLimitResponse(retryAfterSeconds: number): NextResponse {
  return jsonError(
    429,
    "rate_limited",
    "Too many requests. Wait a few minutes, then try again.",
    { headers: { "Retry-After": String(retryAfterSeconds) } },
  );
}
