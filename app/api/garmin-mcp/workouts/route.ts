import { NextResponse, type NextRequest } from "next/server";
import {
  callGarminMcpTool,
  listGarminMcpTools,
  type GarminMcpConfig,
} from "@/lib/garmin-mcp/client";
import {
  garminMcpFailure,
  garminMcpReadOnlyFailure,
} from "@/lib/garmin-mcp/errors";
import {
  buildCreateWorkoutToolArgs,
  buildScheduleWorkoutToolArgs,
  extractWorkoutId,
  workoutPlanSchema,
  type GarminWorkoutPlan,
} from "@/lib/garmin-mcp/workout-spec";
import {
  findCreateWorkoutTool,
  findScheduleWorkoutTool,
} from "@/lib/garmin-mcp/tools";
import { jsonError } from "@/lib/http";
import { workoutWriteRateLimiter } from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/same-origin";
import { readSessionFromCookies } from "@/lib/session-server";

export const maxDuration = 60;

const MAX_BODY_LENGTH = 16_384;

function cleanToolText(text: string, fallback: string): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  return cleaned ? cleaned.slice(0, 300) : fallback;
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
  if (
    Number.isFinite(declaredLength) &&
    declaredLength > MAX_BODY_LENGTH
  ) {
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

function noStoreJson(payload: unknown): NextResponse {
  const response = NextResponse.json(payload);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Vary", "Cookie");
  return response;
}

async function createWorkout(
  config: GarminMcpConfig,
  plan: GarminWorkoutPlan,
  signal: AbortSignal,
): Promise<NextResponse> {
  const listed = await listGarminMcpTools(config, {
    signal,
    timeoutMs: 20_000,
  });
  const createTool = findCreateWorkoutTool(listed.tools);
  if (!createTool) {
    const failure = garminMcpReadOnlyFailure();
    return jsonError(failure.status, failure.code, failure.message);
  }

  const { args, scheduleIncluded } = buildCreateWorkoutToolArgs(
    plan,
    createTool,
  );
  const created = await callGarminMcpTool(config, createTool.name, args, {
    signal,
    timeoutMs: 30_000,
  });
  if (created.isError) {
    return jsonError(
      422,
      "garmin_mcp_tool_error",
      cleanToolText(
        created.text,
        "Garmin MCP could not create this workout. Check the details and try again.",
      ),
    );
  }

  const workoutId = extractWorkoutId(created);
  let scheduled = scheduleIncluded;
  let scheduleWarning: string | null = null;

  if (plan.scheduleDate && !scheduled) {
    const scheduleTool = findScheduleWorkoutTool(listed.tools);
    const scheduleArgs =
      scheduleTool && workoutId
        ? buildScheduleWorkoutToolArgs(workoutId, plan.scheduleDate, scheduleTool)
        : null;
    if (scheduleTool && workoutId && scheduleArgs) {
      const scheduledResult = await callGarminMcpTool(
        config,
        scheduleTool.name,
        scheduleArgs,
        { signal, timeoutMs: 30_000 },
      );
      if (scheduledResult.isError) {
        scheduleWarning = cleanToolText(
          scheduledResult.text,
          "Garmin MCP could not schedule this workout.",
        );
      } else {
        scheduled = true;
      }
    } else if (plan.scheduleDate) {
      scheduleWarning =
        "The server did not return a workout id or a schedule tool.";
    }
  }

  const quoted = `"${plan.name}"`;
  let message: string;
  if (scheduled && plan.scheduleDate) {
    message = `Created ${quoted} in Garmin Connect and scheduled it for ${plan.scheduleDate}.`;
  } else if (plan.scheduleDate) {
    message = `Created ${quoted} in Garmin Connect, but it could not be scheduled automatically. ${
      scheduleWarning ?? "Schedule it in Garmin Connect."
    }`.trim();
  } else {
    message = `Created ${quoted} in your Garmin workout library.`;
  }

  return noStoreJson({
    ok: true,
    message,
    name: plan.name,
    workoutId,
    scheduled,
  });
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
      "Connect Garmin MCP in Settings to create workouts.",
    );
  }

  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = workoutPlanSchema.safeParse(parsedBody.body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field =
      typeof issue?.path[0] === "string" ? issue.path[0] : undefined;
    return jsonError(
      400,
      "validation_error",
      issue?.message ?? "Check the workout details and try again.",
      field ? { field } : undefined,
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

  const config: GarminMcpConfig = {
    url: session.garminMcpUrl,
    token: session.garminMcpToken,
  };

  try {
    return await createWorkout(
      config,
      parsed.data as GarminWorkoutPlan,
      request.signal,
    );
  } catch (error) {
    const failure = garminMcpFailure(error);
    return jsonError(failure.status, failure.code, failure.message, {
      headers:
        failure.retryAfterSeconds !== undefined
          ? { "Retry-After": String(failure.retryAfterSeconds) }
          : undefined,
    });
  }
}
