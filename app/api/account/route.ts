import { type NextRequest } from "next/server";
import { APIError } from "better-auth/api";
import {
  accountErrorResponse,
  noStoreJson,
  rateLimitResponse,
  readAccountSession,
  readJsonBody,
  toAccountInfo,
} from "@/lib/account/route-helpers";
import { accountProfileSchema } from "@/lib/account/rules";
import {
  AccountStoreError,
  ensureStoredAccount,
  updateAccountProfile,
} from "@/lib/account/supabase";
import { getAuth } from "@/lib/auth";
import { MANAGED_PASSWORD_PLACEHOLDER } from "@/lib/auth/provision";
import { jsonError } from "@/lib/http";
import { accountProfileLimiter } from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/same-origin";
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  sessionCookieOptions,
  sessionCredentials,
} from "@/lib/session";

const MAX_BODY_BYTES = 4_096;

/**
 * Current account profile for the signed-in session. Profile fields travel in
 * the signed Better Auth session cookie cache, so this costs no Supabase read.
 */
export async function GET() {
  const session = await readAccountSession();
  if (!session) {
    return jsonError(401, "account_required", "Sign in to your zone2 account to continue.");
  }
  return noStoreJson({ ok: true, account: session.account });
}

/** Update public display name and whether people can find the account by name. */
export async function PATCH(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "This request came from another site.");
  }
  const session = await readAccountSession();
  if (!session) {
    return jsonError(401, "account_required", "Sign in to your zone2 account to continue.");
  }
  const limit = accountProfileLimiter.check(session.account.id);
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSeconds);

  const parsedBody = await readJsonBody(request, MAX_BODY_BYTES);
  if (!parsedBody.ok) return parsedBody.response;
  const parsed = accountProfileSchema.safeParse(parsedBody.body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = typeof issue?.path[0] === "string" ? issue.path[0] : undefined;
    return jsonError(
      400,
      "validation_error",
      issue?.message ?? "Check your profile details and try again.",
      field ? { field } : undefined,
    );
  }

  try {
    // Better Auth owns the account profile (and refreshes the cached session
    // cookie), then the app row used for FKs, group chat, and name search is
    // updated in the same request.
    try {
      await getAuth().api.updateUser({
        body: parsed.data,
        headers: new Headers(request.headers),
      });
    } catch (error) {
      if (error instanceof APIError) {
        return jsonError(
          error.statusCode,
          "account_update_failed",
          error.body?.message ?? "Could not update your account. Try again.",
        );
      }
      throw error;
    }

    let updated;
    try {
      updated = await updateAccountProfile(session.account.id, parsed.data);
    } catch (error) {
      // If sign-up provisioning was interrupted the app profile row can be
      // missing. Recreate it once, then retry the update.
      if (
        !(error instanceof AccountStoreError) ||
        error.code !== "account_store_error"
      ) {
        throw error;
      }
      await ensureStoredAccount({
        id: session.account.id,
        email: session.account.email,
        passwordHash: MANAGED_PASSWORD_PLACEHOLDER,
        publicId: session.account.publicId,
        displayName: session.account.displayName,
        namePublic: session.account.namePublic,
      });
      updated = await updateAccountProfile(session.account.id, parsed.data);
    }
    const accountInfo = toAccountInfo(updated);
    const nextCredentials = sessionCredentials(session);
    nextCredentials.account = accountInfo;
    const token = await createSessionToken(nextCredentials);
    const response = noStoreJson({ ok: true, account: accountInfo });
    response.headers.set("Cache-Control", "no-store");
    response.cookies.set(SESSION_COOKIE_NAME, token, sessionCookieOptions());
    return response;
  } catch (error) {
    return accountErrorResponse(error);
  }
}
