import { NextResponse, type NextRequest } from "next/server";
import { garminConnectFailure } from "@/lib/garmin/errors";
import { validateGarminConnection } from "@/lib/garmin/server";
import { jsonError } from "@/lib/http";
import { connectFailure } from "@/lib/intervals/errors";
import { validateAthleteConnection } from "@/lib/intervals/server";
import { providersFromSession } from "@/lib/providers";
import { connectRateLimiter } from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/same-origin";
import { readSessionFromCookies } from "@/lib/session-server";
import {
  SESSION_COOKIE_NAME,
  clearSessionCookieOptions,
  createSessionToken,
  sessionCookieOptions,
  sessionCredentials,
  type SessionInput,
} from "@/lib/session";
import {
  addConnectionSchema,
  removeConnectionSchema,
} from "@/lib/validation";

const MAX_BODY_LENGTH = 4_096;

type BodyResult =
  | { ok: true; body: unknown }
  | { ok: false; response: NextResponse };

async function readJsonBody(request: NextRequest): Promise<BodyResult> {
  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.startsWith("application/json")) {
    return {
      ok: false,
      response: jsonError(415, "validation_error", "Send this request as JSON."),
    };
  }
  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_LENGTH) {
    return {
      ok: false,
      response: jsonError(413, "validation_error", "The request is too large."),
    };
  }
  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return {
      ok: false,
      response: jsonError(400, "validation_error", "Could not read the request."),
    };
  }
  if (rawBody.length > MAX_BODY_LENGTH) {
    return {
      ok: false,
      response: jsonError(413, "validation_error", "The request is too large."),
    };
  }
  try {
    return { ok: true, body: JSON.parse(rawBody) as unknown };
  } catch {
    return {
      ok: false,
      response: jsonError(400, "validation_error", "Send a valid JSON body."),
    };
  }
}

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "This request came from another site.");
  }
  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = addConnectionSchema.safeParse(parsedBody.body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = typeof issue?.path[0] === "string" ? issue.path[0] : undefined;
    return jsonError(
      400,
      "validation_error",
      issue?.message ?? "Check the form and try again.",
      field ? { field } : undefined,
    );
  }

  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(401, "reauth_required", "Connect an account to continue.");
  }

  const limit = connectRateLimiter.check(`add:${session.sid}`);
  if (!limit.allowed) {
    return jsonError(
      429,
      "rate_limited",
      "Too many connection attempts. Wait a few minutes, then try again.",
      { headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const nextCredentials: SessionInput = sessionCredentials(session);
  if (parsed.data.provider === "intervals") {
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
    nextCredentials.apiKey = parsed.data.apiKey;
    nextCredentials.athleteId = parsed.data.athleteId;
  } else {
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
    nextCredentials.garminApiKey = parsed.data.garminApiKey;
  }

  const providers = providersFromSession(nextCredentials);
  try {
    const token = await createSessionToken(nextCredentials);
    const response = NextResponse.json({ ok: true, providers });
    response.headers.set("Cache-Control", "no-store");
    response.cookies.set(SESSION_COOKIE_NAME, token, sessionCookieOptions());
    return response;
  } catch (error) {
    const failure = connectFailure(error);
    return jsonError(failure.status, failure.code, failure.message);
  }
}

export async function DELETE(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "This request came from another site.");
  }
  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = removeConnectionSchema.safeParse(parsedBody.body);
  if (!parsed.success) {
    return jsonError(400, "validation_error", "Choose an account to remove.");
  }

  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(401, "reauth_required", "Connect an account to continue.");
  }

  const nextCredentials: SessionInput = sessionCredentials(session);
  if (parsed.data.provider === "intervals") {
    delete nextCredentials.apiKey;
    delete nextCredentials.athleteId;
  } else {
    delete nextCredentials.garminApiKey;
  }
  const providers = providersFromSession(nextCredentials);

  if (!providers.intervals && !providers.garmin) {
    const response = NextResponse.json({ ok: true, providers });
    response.headers.set("Cache-Control", "no-store");
    response.cookies.set(SESSION_COOKIE_NAME, "", clearSessionCookieOptions());
    return response;
  }

  try {
    const token = await createSessionToken(nextCredentials);
    const response = NextResponse.json({ ok: true, providers });
    response.headers.set("Cache-Control", "no-store");
    response.cookies.set(SESSION_COOKIE_NAME, token, sessionCookieOptions());
    return response;
  } catch (error) {
    const failure = connectFailure(error);
    return jsonError(failure.status, failure.code, failure.message);
  }
}
