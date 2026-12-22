import { type NextRequest } from "next/server";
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
  findAccountById,
  updateAccountProfile,
} from "@/lib/account/supabase";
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

/** Current account profile for the signed-in session. */
export async function GET() {
  const session = await readAccountSession();
  if (!session) {
    return jsonError(401, "account_required", "Sign in to your zone2 account to continue.");
  }
  try {
    const stored = await findAccountById(session.account.id);
    const account = stored ? toAccountInfo(stored) : session.account;
    return noStoreJson({ ok: true, account });
  } catch (error) {
    return accountErrorResponse(error);
  }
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
    const updated = await updateAccountProfile(session.account.id, parsed.data);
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
