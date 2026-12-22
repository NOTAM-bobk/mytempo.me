import { NextResponse, type NextRequest } from "next/server";
import { generatePublicId } from "@/lib/account/public-id";
import {
  accountErrorResponse,
  noStoreJson,
  readJsonBody,
  rateLimitResponse,
  toAccountInfo,
} from "@/lib/account/route-helpers";
import { accountSignupSchema } from "@/lib/account/rules";
import {
  AccountStoreError,
  createAccount,
  createAccountData,
  findAccountByEmail,
  type StoredAccount,
} from "@/lib/account/supabase";
import { hashPassword } from "@/lib/account/password";
import { defaultAccountData } from "@/lib/account/server-data";
import { jsonError } from "@/lib/http";
import { signupRateLimiter, getClientIp } from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/same-origin";
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  sessionCookieOptions,
} from "@/lib/session";

const MAX_BODY_BYTES = 4_096;

function emailTakenResponse(): NextResponse {
  return jsonError(
    409,
    "email_taken",
    "An account with this email already exists. Sign in instead.",
    { field: "email" },
  );
}

/** Create an email/password account and start an account-only session. */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "This request came from another site.");
  }
  const parsedBody = await readJsonBody(request, MAX_BODY_BYTES);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = accountSignupSchema.safeParse(parsedBody.body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = typeof issue?.path[0] === "string" ? issue.path[0] : undefined;
    return jsonError(
      400,
      "validation_error",
      issue?.message ?? "Check your email and password and try again.",
      field ? { field } : undefined,
    );
  }

  const limit = signupRateLimiter.check(`signup:${getClientIp(request)}`);
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSeconds);

  try {
    const existing = await findAccountByEmail(parsed.data.email);
    if (existing) return emailTakenResponse();

    const passwordHash = await hashPassword(parsed.data.password);
    let account: StoredAccount | null = null;
    for (let attempt = 0; attempt < 5 && !account; attempt += 1) {
      try {
        account = await createAccount({
          email: parsed.data.email,
          passwordHash,
          publicId: generatePublicId(),
        });
      } catch (error) {
        if (error instanceof AccountStoreError && error.code === "conflict") {
          // A unique conflict can be the email or a rare public ID collision.
          const duplicate = await findAccountByEmail(parsed.data.email).catch(
            () => null,
          );
          if (duplicate) return emailTakenResponse();
          continue;
        }
        throw error;
      }
    }
    if (!account) {
      return jsonError(
        503,
        "public_id_unavailable",
        "Could not create a unique public ID. Try again.",
      );
    }

    // New accounts start with clean backend defaults. If this insert fails,
    // the app sync provider seeds the row on first load.
    try {
      await createAccountData(account.id, defaultAccountData());
    } catch {
      // Sign-up still succeeds; synced data is created on first save.
    }

    const accountInfo = toAccountInfo(account);
    const token = await createSessionToken({ account: accountInfo });
    const response = noStoreJson({
      ok: true,
      home: "/settings?welcome=1",
      account: {
        publicId: accountInfo.publicId,
        email: accountInfo.email,
        displayName: accountInfo.displayName,
        namePublic: accountInfo.namePublic,
      },
    });
    response.cookies.set(SESSION_COOKIE_NAME, token, sessionCookieOptions());
    return response;
  } catch (error) {
    return accountErrorResponse(error);
  }
}
