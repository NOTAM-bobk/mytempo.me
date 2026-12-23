import { type NextRequest } from "next/server";
import { z } from "zod";
import {
  accountErrorResponse,
  noStoreJson,
  rateLimitResponse,
  readAccountSession,
  readJsonBody,
} from "@/lib/account/route-helpers";
import {
  deleteAccountAvatar,
  getAccountAvatar,
  saveAccountAvatar,
} from "@/lib/account/supabase";
import { jsonError } from "@/lib/http";
import {
  isValidAvatarDataUrl,
  parseStoredAvatar,
  PROFILE_AVATAR_MAX_DATA_URL_LENGTH,
} from "@/lib/profile-avatar";
import { accountProfileLimiter } from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/same-origin";

/** Room for the JSON wrapper around one maximum-size avatar data URL. */
const MAX_BODY_BYTES = PROFILE_AVATAR_MAX_DATA_URL_LENGTH + 1_024;

const ACCOUNT_REQUIRED_MESSAGE =
  "Sign in to your zone2 account to continue.";

const avatarBodySchema = z.object({ avatar: z.unknown() }).strict();

/** Read the signed-in account's saved profile icon, or null when none is set. */
export async function GET() {
  const session = await readAccountSession();
  if (!session) {
    return jsonError(401, "account_required", ACCOUNT_REQUIRED_MESSAGE);
  }
  const limit = accountProfileLimiter.check(session.account.id);
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSeconds);
  try {
    const avatar = parseStoredAvatar(await getAccountAvatar(session.account.id));
    return noStoreJson({ ok: true, avatar });
  } catch (error) {
    return accountErrorResponse(error);
  }
}

/** Save the signed-in account's profile icon (a small image data URL). */
export async function PUT(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "This request came from another site.");
  }
  const session = await readAccountSession();
  if (!session) {
    return jsonError(401, "account_required", ACCOUNT_REQUIRED_MESSAGE);
  }
  const limit = accountProfileLimiter.check(session.account.id);
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSeconds);

  const parsedBody = await readJsonBody(request, MAX_BODY_BYTES);
  if (!parsedBody.ok) return parsedBody.response;
  const parsed = avatarBodySchema.safeParse(parsedBody.body);
  if (!parsed.success || !isValidAvatarDataUrl(parsed.data.avatar)) {
    return jsonError(
      400,
      "validation_error",
      "Choose a PNG, JPG, or WebP image and try again.",
      { field: "avatar" },
    );
  }

  try {
    await saveAccountAvatar(session.account.id, parsed.data.avatar);
    return noStoreJson({ ok: true });
  } catch (error) {
    return accountErrorResponse(error);
  }
}

/** Remove the signed-in account's saved profile icon. */
export async function DELETE(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "This request came from another site.");
  }
  const session = await readAccountSession();
  if (!session) {
    return jsonError(401, "account_required", ACCOUNT_REQUIRED_MESSAGE);
  }
  const limit = accountProfileLimiter.check(session.account.id);
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSeconds);

  try {
    await deleteAccountAvatar(session.account.id);
    return noStoreJson({ ok: true });
  } catch (error) {
    return accountErrorResponse(error);
  }
}
