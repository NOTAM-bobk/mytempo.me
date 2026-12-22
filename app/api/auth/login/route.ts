import { type NextRequest } from "next/server";
import { verifyDummyPassword, verifyPassword } from "@/lib/account/password";
import {
  accountErrorResponse,
  noStoreJson,
  readJsonBody,
  rateLimitResponse,
  toAccountInfo,
} from "@/lib/account/route-helpers";
import { accountLoginSchema } from "@/lib/account/rules";
import { findAccountByEmail } from "@/lib/account/supabase";
import { jsonError } from "@/lib/http";
import { sessionHomePath, providersFromSession } from "@/lib/providers";
import { getClientIp, loginRateLimiter } from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/same-origin";
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  sessionCookieOptions,
} from "@/lib/session";

const MAX_BODY_BYTES = 4_096;

function invalidCredentials() {
  return jsonError(401, "invalid_credentials", "Email or password is wrong.");
}

/** Sign in with email and password. One generic error hides which part failed. */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "This request came from another site.");
  }
  const parsedBody = await readJsonBody(request, MAX_BODY_BYTES);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = accountLoginSchema.safeParse(parsedBody.body);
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

  const limit = loginRateLimiter.check(`login:${getClientIp(request)}`);
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSeconds);

  try {
    const account = await findAccountByEmail(parsed.data.email);
    if (!account) {
      await verifyDummyPassword(parsed.data.password);
      return invalidCredentials();
    }
    const ok = await verifyPassword(
      parsed.data.password,
      account.passwordHash,
    );
    if (!ok) return invalidCredentials();

    const accountInfo = toAccountInfo(account);
    const token = await createSessionToken({ account: accountInfo });
    const response = noStoreJson({
      ok: true,
      home: sessionHomePath(providersFromSession(null), true),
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
