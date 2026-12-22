import { NextResponse, type NextRequest } from "next/server";
import { persistConnectionKeys } from "@/lib/account/connections";
import { garminConnectFailure } from "@/lib/garmin/errors";
import { validateGarminConnection } from "@/lib/garmin/server";
import { jsonError } from "@/lib/http";
import { connectFailure } from "@/lib/intervals/errors";
import { validateAthleteConnection } from "@/lib/intervals/server";
import { providersFromSession } from "@/lib/providers";
import { connectRateLimiter, getClientIp } from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/same-origin";
import { readAccountSession } from "@/lib/account/route-helpers";
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  sessionCookieOptions,
  sessionCredentials,
} from "@/lib/session";
import { connectRequestSchema } from "@/lib/validation";

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return jsonError(
      403,
      "forbidden",
      "This request came from another site.",
    );
  }

  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.startsWith("application/json")) {
    return jsonError(
      415,
      "validation_error",
      "Send this request as JSON.",
    );
  }

  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > 4_096) {
    return jsonError(413, "validation_error", "The request is too large.");
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return jsonError(400, "validation_error", "Could not read the request.");
  }
  if (rawBody.length > 4_096) {
    return jsonError(413, "validation_error", "The request is too large.");
  }

  let body: unknown;
  try {
    body = JSON.parse(rawBody) as unknown;
  } catch {
    return jsonError(400, "validation_error", "Send a valid JSON body.");
  }

  const parsed = connectRequestSchema.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue?.path[0];
    if (
      issue &&
      (field === "apiKey" || field === "athleteId" || field === "garminApiKey")
    ) {
      return jsonError(400, "validation_error", issue.message, { field });
    }
    return jsonError(400, "validation_error", "Check the form and try again.");
  }

  const session = await readAccountSession();
  if (!session) {
    return jsonError(
      401,
      "account_required",
      "Create a zone2 account before connecting a wearable.",
    );
  }

  const limit = connectRateLimiter.check(`connect:${getClientIp(request)}`);
  if (!limit.allowed) {
    return jsonError(
      429,
      "rate_limited",
      "Too many connection attempts. Wait a few minutes, then try again.",
      { headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  if (parsed.data.apiKey && parsed.data.athleteId) {
    try {
      await validateAthleteConnection(
        parsed.data.apiKey,
        parsed.data.athleteId,
      );
    } catch (error) {
      const failure = connectFailure(error);
      return jsonError(failure.status, failure.code, failure.message, {
        field: failure.field,
        headers:
          failure.code === "rate_limited" ? { "Retry-After": "60" } : undefined,
      });
    }
  }

  if (parsed.data.garminApiKey) {
    try {
      await validateGarminConnection(parsed.data.garminApiKey);
    } catch (error) {
      const failure = garminConnectFailure(error);
      return jsonError(failure.status, failure.code, failure.message, {
        field: failure.field,
        headers:
          failure.code === "rate_limited" ? { "Retry-After": "60" } : undefined,
      });
    }
  }

  try {
    const next = { ...sessionCredentials(session), ...parsed.data };
    const keyStorage = await persistConnectionKeys(session, next);
    const token = await createSessionToken(next);
    const response = NextResponse.json({
      ok: true,
      providers: providersFromSession(next),
      keyStorage,
    });
    response.headers.set("Cache-Control", "no-store");
    response.cookies.set(SESSION_COOKIE_NAME, token, sessionCookieOptions());
    return response;
  } catch (error) {
    const failure = connectFailure(error);
    return jsonError(failure.status, failure.code, failure.message);
  }
}
