import { parseTodoistTasks, type TodoistTask } from "./tasks";

export const DEFAULT_TODOIST_API_BASE = "https://api.todoist.com";
const TODOIST_API_VERSION = "/api/v1";
const DEFAULT_TIMEOUT_MS = 10_000;
/** Todoist returns at most 200 tasks per page. Keep a ceiling per request. */
const MAX_TASK_PAGES = 5;

export type TodoistFailureKind =
  | "unauthorized"
  | "forbidden"
  | "rate_limited"
  | "upstream"
  | "network"
  | "invalid_response";

export class TodoistRequestError extends Error {
  readonly kind: TodoistFailureKind;
  readonly status?: number;
  readonly retryAfterMs?: number;

  constructor(kind: TodoistFailureKind, status?: number, retryAfterMs?: number) {
    super(`Todoist request failed: ${kind}`);
    this.name = "TodoistRequestError";
    this.kind = kind;
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

type FetchLike = typeof fetch;

type RequestOptions = {
  signal?: AbortSignal;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
};

function apiBase(): string {
  const configured = process.env.TODOIST_API_BASE_URL?.trim();
  return (configured || DEFAULT_TODOIST_API_BASE).replace(/\/+$/, "");
}

function parseRetryAfterMs(value: string | null): number | null {
  if (!value) return null;
  const seconds = Number(value.trim());
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.round(seconds * 1_000);
  }
  return null;
}

async function todoistGet(
  path: string,
  token: string,
  options: RequestOptions = {},
): Promise<unknown> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const signal = options.signal ?? AbortSignal.timeout(timeoutMs);
  let response: Response;
  try {
    response = await fetchImpl(`${apiBase()}${TODOIST_API_VERSION}${path}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
      cache: "no-store",
      signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new TodoistRequestError("network");
    }
    throw new TodoistRequestError("network");
  }

  if (response.status === 401) {
    throw new TodoistRequestError("unauthorized", 401);
  }
  if (response.status === 403) {
    throw new TodoistRequestError("forbidden", 403);
  }
  if (response.status === 429) {
    throw new TodoistRequestError(
      "rate_limited",
      429,
      parseRetryAfterMs(response.headers.get("retry-after")) ?? undefined,
    );
  }
  if (!response.ok) {
    throw new TodoistRequestError("upstream", response.status);
  }

  let payload: unknown;
  try {
    payload = (await response.json()) as unknown;
  } catch {
    throw new TodoistRequestError("invalid_response", response.status);
  }
  return payload;
}

/** Check that a personal API token works before saving it. */
export async function validateTodoistConnection(
  token: string,
  options: RequestOptions = {},
): Promise<void> {
  await todoistGet("/tasks?limit=1", token, options);
}

/** Active tasks with a due date, newest first page by page. */
export async function fetchTodoistTasks(
  token: string,
  options: RequestOptions & { maxPages?: number } = {},
): Promise<TodoistTask[]> {
  const maxPages = options.maxPages ?? MAX_TASK_PAGES;
  const tasks: TodoistTask[] = [];
  let cursor: string | null = null;

  for (let page = 0; page < maxPages; page += 1) {
    const query = cursor
      ? `?limit=200&cursor=${encodeURIComponent(cursor)}`
      : "?limit=200";
    const payload = await todoistGet(`/tasks${query}`, token, options);
    const parsed = parseTodoistTasks(payload);
    tasks.push(...parsed.tasks);
    cursor = parsed.nextCursor;
    if (!cursor) break;
  }

  return tasks;
}
