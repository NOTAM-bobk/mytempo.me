import { NextResponse, type NextRequest } from "next/server";
import { resolveAiConfig } from "@/lib/ai/config";
import { aiChatFailure } from "@/lib/ai/errors";
import { aiPlanRequestSchema, runAiPlan } from "@/lib/ai/plan";
import { buildDemoAiPlan } from "@/lib/demo/ai";
import { demoTodayKey } from "@/lib/demo/data";
import { jsonError } from "@/lib/http";
import { aiRateLimiter } from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/same-origin";
import { readSessionFromCookies } from "@/lib/session-server";
import type { UnitSystem } from "@/lib/units";
import type { DateKey } from "@/lib/date-keys";

export const maxDuration = 60;

const MAX_BODY_LENGTH = 16_384;

function noStoreJson(payload: unknown): NextResponse {
  const response = NextResponse.json(payload);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Vary", "Cookie");
  return response;
}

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

/** Build a personalized training plan from a prompt with AI (or the demo stand-in). */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "This request came from another site.");
  }

  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(401, "reauth_required", "Connect an account to continue.");
  }

  if (!session.demo) {
    let configured = false;
    try {
      configured = Boolean(resolveAiConfig(session));
    } catch (error) {
      const failure = aiChatFailure(error);
      return jsonError(failure.status, failure.code, failure.message);
    }
    if (!configured) {
      return jsonError(
        409,
        "ai_not_configured",
        "Add an AI key in Settings to plan with AI.",
      );
    }
  }

  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = aiPlanRequestSchema.safeParse(parsedBody.body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field =
      typeof issue?.path[0] === "string" ? issue.path[0] : undefined;
    return jsonError(
      400,
      "validation_error",
      issue?.message ?? "Check your prompt and try again.",
      field ? { field } : undefined,
    );
  }

  const limit = aiRateLimiter.check(session.sid);
  if (!limit.allowed) {
    return jsonError(
      429,
      "rate_limited",
      "Too many AI plan requests. Wait a minute, then try again.",
      { headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const today: DateKey =
    parsed.data.today ??
    (session.demoDate as DateKey | undefined) ??
    (session.demo ? demoTodayKey() : new Date().toISOString().slice(0, 10));
  const units: UnitSystem = parsed.data.units ?? "metric";
  const weekStartsOn = parsed.data.weekStartsOn ?? 1;

  if (session.demo) {
    const plan = buildDemoAiPlan({
      prompt: parsed.data.prompt,
      today,
      units,
      weekStartsOn,
      raceDate: parsed.data.raceDate ?? null,
      daysPerWeek: parsed.data.daysPerWeek ?? null,
      goal: parsed.data.goal ?? null,
    });
    return noStoreJson({ plan, demo: true });
  }

  try {
    const plan = await runAiPlan({
      prompt: parsed.data.prompt,
      today,
      units,
      weekStartsOn,
      raceDate: parsed.data.raceDate ?? null,
      daysPerWeek: parsed.data.daysPerWeek ?? null,
      goal: parsed.data.goal ?? null,
      session,
      signal: request.signal,
    });
    return noStoreJson({ plan, demo: false });
  } catch (error) {
    const failure = aiChatFailure(error);
    return jsonError(failure.status, failure.code, failure.message, {
      headers:
        failure.retryAfterSeconds !== undefined
          ? { "Retry-After": String(failure.retryAfterSeconds) }
          : undefined,
    });
  }
}
