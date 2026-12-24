import { NextResponse, type NextRequest } from "next/server";
import { jsonError } from "@/lib/http";
import { isValidDateKey } from "@/lib/date-keys";
import { proxyRateLimiter } from "@/lib/security/rate-limit";
import { readSessionFromCookies } from "@/lib/session-server";
import { fetchTodoistTasks } from "@/lib/todoist/server";
import { todoistProxyFailure } from "@/lib/todoist/errors";
import { isTaskInRange } from "@/lib/todoist/tasks";

export const dynamic = "force-dynamic";

/** Tasks with a due date in the requested range, for the signed-in session. */
export async function GET(request: NextRequest) {
  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(401, "unauthorized", "Sign in to load Todoist tasks.");
  }
  if (session.demo || !session.todoistApiKey) {
    return jsonError(
      401,
      "reauth_required",
      "Connect Todoist in Settings to show tasks on your calendar.",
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
    const tasks = await fetchTodoistTasks(session.todoistApiKey);
    const response = NextResponse.json({
      tasks: tasks.filter((task) => isTaskInRange(task, oldest, newest)),
    });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    const failure = todoistProxyFailure(error);
    return jsonError(failure.status, failure.code, failure.message, {
      headers:
        failure.retryAfterSeconds !== undefined
          ? { "Retry-After": String(failure.retryAfterSeconds) }
          : undefined,
    });
  }
}
