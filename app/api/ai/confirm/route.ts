import { NextResponse, type NextRequest } from "next/server";
import {
  confirmActionsRequestSchema,
  executeConfirmedWorkoutActions,
} from "@/lib/ai/confirm";
import { jsonError } from "@/lib/http";
import { workoutWriteRateLimiter } from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/same-origin";
import { readSessionFromCookies } from "@/lib/session-server";

export const maxDuration = 60;

const MAX_BODY_LENGTH = 16_384;

async function readJsonBody(
  request: NextRequest,
): Promise<{ ok: true; body: unknown } | { ok: false; response: NextResponse }> {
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
  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return {
      ok: false,
      response: jsonError(400, "validation_error", "Could not read the request."),
    };
  }
  if (raw.length > MAX_BODY_LENGTH) {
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

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "This request came from another site.");
  }

  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(401, "reauth_required", "Connect an account to continue.");
  }
  if (!session.garminMcpUrl) {
    return jsonError(
      409,
      "garmin_mcp_not_connected",
      "Connect Garmin MCP in Settings to change workouts.",
    );
  }

  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = confirmActionsRequestSchema.safeParse(parsedBody.body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return jsonError(
      400,
      "validation_error",
      issue?.message ?? "Check the workout change and try again.",
    );
  }

  const limit = workoutWriteRateLimiter.check(session.sid);
  if (!limit.allowed) {
    return jsonError(
      429,
      "rate_limited",
      "Too many workout changes. Wait a minute, then try again.",
      { headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const actions = await executeConfirmedWorkoutActions(
    session,
    parsed.data.actions,
    { signal: request.signal },
  );
  const response = NextResponse.json({ ok: true, actions });
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Vary", "Cookie");
  return response;
}
