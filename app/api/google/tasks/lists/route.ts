import { NextResponse, type NextRequest } from "next/server";
import { noStoreJson, readJsonBody } from "@/lib/account/route-helpers";
import { googleProxyFailure } from "@/lib/google/errors";
import { listGoogleTaskLists } from "@/lib/google/server";
import {
  applyRefreshedGoogleTokens,
  ensureGoogleAccessToken,
  getGoogleTaskListId,
  persistGoogleSession,
  setRefreshedGoogleSession,
} from "@/lib/google/session";
import { googleTaskListSelectSchema } from "@/lib/google/tasks";
import { jsonError } from "@/lib/http";
import {
  googleWriteRateLimiter,
  proxyRateLimiter,
} from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/same-origin";
import { sessionCredentials } from "@/lib/session";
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

/** The athlete's Google task lists and the current choice. */
export async function GET(request: NextRequest) {
  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(401, "unauthorized", "Sign in to load Google task lists.");
  }
  if (session.demo || !session.googleTasksAccessToken) {
    return jsonError(
      401,
      "reauth_required",
      "Connect Google Tasks in Settings to choose a task list.",
    );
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
    const lists = await listGoogleTaskLists(accessToken, {
      signal: request.signal,
    });
    const stored = getGoogleTaskListId(session);
    const storedExists = stored
      ? lists.some((list) => list.id === stored)
      : false;
    const selectedId = storedExists ? stored : (lists[0]?.id ?? null);
    const response = noStoreJson({
      ok: true,
      lists,
      selectedId,
      selectedMissing: stored !== null && !storedExists,
    });
    if (refreshed) {
      await setRefreshedGoogleSession(response, session, "tasks", refreshed);
    }
    return response;
  } catch (error) {
    return failureResponse(error);
  }
}

/** Choose which Google task list supplies tasks and receives new ones. */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "This request came from another site.");
  }
  const parsedBody = await readJsonBody(request, 4_096);
  if (!parsedBody.ok) return parsedBody.response;
  const parsed = googleTaskListSelectSchema.safeParse(parsedBody.body);
  if (!parsed.success) {
    return jsonError(400, "validation_error", "Choose a task list.", {
      field: "listId",
    });
  }

  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(401, "unauthorized", "Sign in to choose a task list.");
  }
  if (session.demo) {
    return jsonError(
      403,
      "demo_read_only",
      "Demo mode is read-only. Connect your account to choose a task list.",
    );
  }
  if (!session.googleTasksAccessToken) {
    return jsonError(
      401,
      "reauth_required",
      "Connect Google Tasks in Settings to choose a task list.",
    );
  }

  const limit = googleWriteRateLimiter.check(`googleTaskList:${session.sid}`);
  if (!limit.allowed) {
    return jsonError(
      429,
      "rate_limited",
      "Too many task list changes. Wait a minute, then try again.",
      { headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  try {
    const { accessToken, refreshed } = await ensureGoogleAccessToken(
      session,
      "tasks",
    );
    const lists = await listGoogleTaskLists(accessToken, {
      signal: request.signal,
    });
    const chosen = lists.find((list) => list.id === parsed.data.listId);
    if (!chosen) {
      return jsonError(
        404,
        "not_found",
        "Google did not find this task list. Reload the list and try again.",
      );
    }
    let next = sessionCredentials(session);
    if (refreshed) next = applyRefreshedGoogleTokens(next, "tasks", refreshed);
    next.googleTaskListId = chosen.id;
    const response = noStoreJson({
      ok: true,
      list: chosen,
      selectedId: chosen.id,
    });
    try {
      await persistGoogleSession(response, session, next);
    } catch {
      return jsonError(
        500,
        "internal_error",
        "Could not save the task list choice. Try again.",
      );
    }
    return response;
  } catch (error) {
    return failureResponse(error);
  }
}
