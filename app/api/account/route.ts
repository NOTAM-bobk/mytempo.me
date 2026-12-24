import { NextResponse, type NextRequest } from "next/server";
import { APIError } from "better-auth/api";
import { z } from "zod";
import { deleteStoredConnectionKeys } from "@/lib/account/connections";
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
  deleteStoredAccount,
  ensureStoredAccount,
  updateAccountProfile,
} from "@/lib/account/supabase";
import { deleteAccountActivityObjects } from "@/lib/activity-files/object-storage";
import { forgetStoredAutomation } from "@/lib/automation-server";
import { deleteMyTempoAccountData } from "@/lib/messages/supabase";
import { getAuth } from "@/lib/auth";
import { MANAGED_PASSWORD_PLACEHOLDER } from "@/lib/auth/provision";
import { jsonError } from "@/lib/http";
import { accountProfileLimiter } from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/same-origin";
import {
  SESSION_COOKIE_NAME,
  clearSessionCookieOptions,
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


const deleteBodySchema = z
  .object({ confirm: z.literal("DELETE") })
  .strict();

/**
 * Delete the signed-in account and its saved data.
 *
 * Removes the Better Auth user (sessions and linked sign-in methods cascade),
 * the app profile with synced data and added calendar events, saved
 * connection keys, stored automation copies, and the person's Zone2 Group
 * memberships, sent messages, and groups they created. The caller must type
 * DELETE to confirm. Nothing here touches data at intervals.icu, Garmin, or
 * Strava.
 */
export async function DELETE(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "This request came from another site.");
  }
  const session = await readAccountSession();
  if (!session) {
    return jsonError(
      401,
      "account_required",
      "Sign in to your zone2 account to delete it.",
    );
  }
  const limit = accountProfileLimiter.check(session.account.id);
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSeconds);

  const parsedBody = await readJsonBody(request, MAX_BODY_BYTES);
  if (!parsedBody.ok) return parsedBody.response;
  const parsed = deleteBodySchema.safeParse(parsedBody.body);
  if (!parsed.success) {
    return jsonError(
      400,
      "validation_error",
      'Type DELETE to confirm account deletion.',
      { field: "confirm" },
    );
  }

  const account = session.account;
  try {
    const result = await getAuth().api.deleteUser({
      body: {},
      headers: new Headers(request.headers),
      returnHeaders: true,
    });
    const response = NextResponse.json({ ok: true });
    response.headers.set("Cache-Control", "no-store");
    // Set the app cookie first: Next's cookies.set replaces the set-cookie
    // header, which would drop the auth cookie deletions appended below.
    response.cookies.set(SESSION_COOKIE_NAME, "", clearSessionCookieOptions());
    for (const cookie of result.headers.getSetCookie()) {
      response.headers.append("set-cookie", cookie);
    }

    // The auth user and its connection keys are gone. Clean up app rows that
    // are not tied to the auth table by a foreign key. These are best effort:
    // the account is already deleted.
    await Promise.all([
      deleteStoredAccount(account.id).catch(() => undefined),
      deleteAccountActivityObjects(account.id).catch(() => undefined),
      deleteStoredConnectionKeys(account.id).catch(() => undefined),
      deleteMyTempoAccountData(account.publicId).catch(() => undefined),
      forgetStoredAutomation({
        stravaAthleteId: session.stravaAthleteId,
        intervalsAthleteId: session.athleteId,
      }).catch(() => undefined),
    ]);
    return response;
  } catch (error) {
    if (error instanceof APIError) {
      return jsonError(
        error.statusCode,
        "account_delete_failed",
        error.body?.message ?? "Could not delete your account. Try again.",
      );
    }
    return accountErrorResponse(error);
  }
}
