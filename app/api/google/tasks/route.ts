import { NextResponse, type NextRequest } from "next/server";
import { readJsonBody } from "@/lib/account/route-helpers";
import { isValidDateKey } from "@/lib/date-keys";
import { googleProxyFailure } from "@/lib/google/errors";
import {
  createGoogleTask,
  deleteGoogleTask,
  listGoogleTasks,
  updateGoogleTask,
} from "@/lib/google/server";
import {
  ensureGoogleAccessToken,
  getGoogleTaskListId,
  setRefreshedGoogleSession,
} from "@/lib/google/session";
import {
  googleTaskCreateSchema,
  googleTaskDeleteQuerySchema,
  googleTaskUpdateSchema,
  isGoogleTaskInRange,
} from "@/lib/google/tasks";
import { jsonError } from "@/lib/http";
import {
  googleWriteRateLimiter,
  proxyRateLimiter,
} from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/same-origin";
import { readSessionFromCookies } from "@/lib/session-server";

export const dynamic = "force-dynamic";

function failureResponse(error: unknown): NextResponse {
  const failure = googleProxyFailure(error);
  return jsonError(failure.status, failure.code, failure.message, {
    headers:
      failure.retryAfterSeconds !== undefined
        ? { "Retry-After": String(failure.retryAfterSeconds) }
        : undefined,
  });
}

function validationError(
  parsed: { error: { issues: { message?: string; path: PropertyKey[] }[] } },
  fallback: string,
): NextResponse {
  const issue = parsed.error.issues[0];
  const field = typeof issue?.path[0] === "string" ? issue.path[0] : undefined;
  return jsonError(
    400,
    "validation_error",
    issue?.message ?? fallback,
    field ? { field } : undefined,
  );
}

/** Google Tasks with a due date in the requested range. */
export async function GET(request: NextRequest) {
  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(401, "unauthorized", "Sign in to load Google Tasks.");
  }
  if (session.demo || !session.googleTasksAccessToken) {
    return jsonError(
      401,
      "reauth_required",
      "Connect Google Tasks in Settings to show tasks on your calendar.",
    );
  }

  const params = request.nextUrl.searchParams;
  const oldest = params.get("oldest") ?? "";
  const newest = params.get("newest") ?? "";
  if (!isValidDateKey(oldest) || !isValidDateKey(newest) || oldest > newest) {
    return jsonError(400, "invalid_query", "Provide a valid date range.");
  }

  const limit = proxyRateLimiter.check(session.sid);
  if (!limit.allowed) {
    return jsonError(
      429,
      "rate_limited",
      "Too many requests. Wait a minute, then try again.",
      { headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  try {
    const { accessToken, refreshed } = await ensureGoogleAccessToken(
      session,
      "tasks",
    );
    const tasks = await listGoogleTasks(accessToken, {
      signal: request.signal,
      taskListId: getGoogleTaskListId(session) ?? undefined,
    });
    const response = NextResponse.json({
      tasks: tasks.filter((task) => isGoogleTaskInRange(task, oldest, newest)),
    });
    response.headers.set("Cache-Control", "no-store");
    if (refreshed) {
      await setRefreshedGoogleSession(response, session, "tasks", refreshed);
    }
    return response;
  } catch (error) {
    return failureResponse(error);
  }
}

/** Add a task to the chosen Google Tasks list (or the first list). */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "This request came from another site.");
  }
  const parsedBody = await readJsonBody(request, 8_192);
  if (!parsedBody.ok) return parsedBody.response;
  const parsed = googleTaskCreateSchema.safeParse(parsedBody.body);
  if (!parsed.success) {
    return validationError(parsed, "Check the task details and try again.");
  }

  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(401, "unauthorized", "Sign in to add a Google Task.");
  }
  if (session.demo) {
    return jsonError(
      403,
      "demo_read_only",
      "Demo mode is read-only. Connect your account to add Google Tasks.",
    );
  }
  if (!session.googleTasksAccessToken) {
    return jsonError(
      401,
      "reauth_required",
      "Connect Google Tasks in Settings to add tasks.",
    );
  }

  const limit = googleWriteRateLimiter.check(`googleTasks:${session.sid}`);
  if (!limit.allowed) {
    return jsonError(
      429,
      "rate_limited",
      "Too many task changes. Wait a minute, then try again.",
      { headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  try {
    const { accessToken, refreshed } = await ensureGoogleAccessToken(
      session,
      "tasks",
    );
    const task = await createGoogleTask(accessToken, parsed.data, {
      signal: request.signal,
      taskListId: getGoogleTaskListId(session) ?? undefined,
    });
    const response = NextResponse.json({ task });
    response.headers.set("Cache-Control", "no-store");
    if (refreshed) {
      await setRefreshedGoogleSession(response, session, "tasks", refreshed);
    }
    return response;
  } catch (error) {
    return failureResponse(error);
  }
}

/** Rename, reschedule, update notes for, or complete one Google Task. */
export async function PATCH(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "This request came from another site.");
  }
  const parsedBody = await readJsonBody(request, 8_192);
  if (!parsedBody.ok) return parsedBody.response;
  const parsed = googleTaskUpdateSchema.safeParse(parsedBody.body);
  if (!parsed.success) {
    return validationError(parsed, "Check the task details and try again.");
  }

  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(401, "unauthorized", "Sign in to edit a Google Task.");
  }
  if (session.demo) {
    return jsonError(
      403,
      "demo_read_only",
      "Demo mode is read-only. Connect your account to edit Google Tasks.",
    );
  }
  if (!session.googleTasksAccessToken) {
    return jsonError(
      401,
      "reauth_required",
      "Connect Google Tasks in Settings to edit tasks.",
    );
  }

  const limit = googleWriteRateLimiter.check(`googleTasks:${session.sid}`);
  if (!limit.allowed) {
    return jsonError(
      429,
      "rate_limited",
      "Too many task changes. Wait a minute, then try again.",
      { headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  try {
    const { accessToken, refreshed } = await ensureGoogleAccessToken(
      session,
      "tasks",
    );
    const task = await updateGoogleTask(accessToken, parsed.data, {
      signal: request.signal,
    });
    const response = NextResponse.json({ task });
    response.headers.set("Cache-Control", "no-store");
    if (refreshed) {
      await setRefreshedGoogleSession(response, session, "tasks", refreshed);
    }
    return response;
  } catch (error) {
    return failureResponse(error);
  }
}

/** Delete one Google Task. */
export async function DELETE(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "This request came from another site.");
  }
  const params = request.nextUrl.searchParams;
  const parsed = googleTaskDeleteQuerySchema.safeParse({
    taskId: params.get("taskId") ?? "",
    listId: params.get("listId") ?? "",
  });
  if (!parsed.success) {
    return jsonError(400, "validation_error", "Choose a task to delete.");
  }

  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(401, "unauthorized", "Sign in to delete a Google Task.");
  }
  if (session.demo) {
    return jsonError(
      403,
      "demo_read_only",
      "Demo mode is read-only. Connect your account to delete Google Tasks.",
    );
  }
  if (!session.googleTasksAccessToken) {
    return jsonError(
      401,
      "reauth_required",
      "Connect Google Tasks in Settings to delete tasks.",
    );
  }

  const limit = googleWriteRateLimiter.check(`googleTasks:${session.sid}`);
  if (!limit.allowed) {
    return jsonError(
      429,
      "rate_limited",
      "Too many task changes. Wait a minute, then try again.",
      { headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  try {
    const { accessToken, refreshed } = await ensureGoogleAccessToken(
      session,
      "tasks",
    );
    await deleteGoogleTask(accessToken, parsed.data, {
      signal: request.signal,
    });
    const response = NextResponse.json({ ok: true });
    response.headers.set("Cache-Control", "no-store");
    if (refreshed) {
      await setRefreshedGoogleSession(response, session, "tasks", refreshed);
    }
    return response;
  } catch (error) {
    return failureResponse(error);
  }
}
