import {
  addDays,
  type DateKey,
} from "@/lib/date-keys";
import type { CalendarEventSummary } from "@/lib/intervals/types";
import {
  parseGoogleCalendarEvent,
  parseGoogleTrainingEvent,
  type GoogleEventBody,
  type GoogleTrainingEvent,
} from "./calendar";
import { parseGoogleTask, type GoogleTask } from "./tasks";

export const GOOGLE_API_BASE = "https://www.googleapis.com";
const DEFAULT_TIMEOUT_MS = 10_000;
const MAX_TASK_LISTS = 5;
const MAX_TASK_PAGES_PER_LIST = 4;
const MAX_TASK_LIST_ITEMS = 500;
const MAX_CALENDAR_PAGES = 4;

export type GoogleFailureKind =
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "rate_limited"
  | "upstream"
  | "network"
  | "invalid_response";

export class GoogleApiError extends Error {
  readonly kind: GoogleFailureKind;
  readonly status?: number;
  readonly retryAfterMs?: number;

  constructor(kind: GoogleFailureKind, status?: number, retryAfterMs?: number) {
    super(`Google API request failed: ${kind}`);
    this.name = "GoogleApiError";
    this.kind = kind;
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

type FetchLike = typeof fetch;

export type GoogleRequestOptions = {
  signal?: AbortSignal;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
};

function parseRetryAfterMs(value: string | null): number | null {
  if (!value) return null;
  const seconds = Number(value.trim());
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.round(seconds * 1_000);
  }
  return null;
}

async function googleRequest(
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  accessToken: string,
  options: GoogleRequestOptions & { body?: unknown } = {},
): Promise<unknown> {
  if (!path.startsWith("/") || path.startsWith("//")) {
    throw new GoogleApiError("invalid_response");
  }
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) controller.abort();
    else options.signal.addEventListener("abort", onAbort, { once: true });
  }

  let response: Response;
  try {
    response = await fetchImpl(`${GOOGLE_API_BASE}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
        ...(options.body !== undefined
          ? { "Content-Type": "application/json" }
          : {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      cache: "no-store",
      redirect: "manual",
      signal: controller.signal,
    });
  } catch {
    throw new GoogleApiError("network");
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", onAbort);
  }

  if (response.status === 401) {
    throw new GoogleApiError("unauthorized", 401);
  }
  if (response.status === 403) {
    throw new GoogleApiError("forbidden", 403);
  }
  if (response.status === 404 || response.status === 410) {
    throw new GoogleApiError("not_found", response.status);
  }
  if (response.status === 429) {
    throw new GoogleApiError(
      "rate_limited",
      429,
      parseRetryAfterMs(response.headers.get("retry-after")) ?? undefined,
    );
  }
  if (!response.ok) {
    throw new GoogleApiError("upstream", response.status);
  }
  if (response.status === 204) return null;

  let text: string;
  try {
    text = await response.text();
  } catch {
    throw new GoogleApiError("invalid_response", response.status);
  }
  if (!text.trim()) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new GoogleApiError("invalid_response", response.status);
  }
}

/* Tasks ------------------------------------------------------------------ */

type TaskList = { id: string; title: string };

const taskListsSchema = {
  safeParse(payload: unknown): { success: boolean; items: TaskList[] } {
    if (
      !payload ||
      typeof payload !== "object" ||
      !Array.isArray((payload as { items?: unknown }).items)
    ) {
      return { success: true, items: [] };
    }
    const items: TaskList[] = [];
    for (const item of (payload as { items: unknown[] }).items) {
      if (!item || typeof item !== "object") continue;
      const record = item as { id?: unknown; title?: unknown };
      if (typeof record.id !== "string" || !record.id.trim()) continue;
      items.push({
        id: record.id.slice(0, 200),
        title:
          typeof record.title === "string" && record.title.trim()
            ? record.title.trim().slice(0, 200)
            : "My Tasks",
      });
    }
    return { success: true, items };
  },
};

async function listTaskLists(
  accessToken: string,
  options: GoogleRequestOptions = {},
): Promise<TaskList[]> {
  const payload = await googleRequest(
    "GET",
    "/tasks/v1/users/@me/lists?maxResults=20",
    accessToken,
    options,
  );
  return taskListsSchema.safeParse(payload).items;
}

async function resolveDefaultTaskList(
  accessToken: string,
  options: GoogleRequestOptions = {},
): Promise<TaskList> {
  const lists = await listTaskLists(accessToken, options);
  const first = lists[0];
  if (!first) throw new GoogleApiError("not_found", 404);
  return first;
}

/** Active tasks from the athlete's task lists, up to a safe ceiling. */
export async function listGoogleTasks(
  accessToken: string,
  options: GoogleRequestOptions & { maxTasks?: number } = {},
): Promise<GoogleTask[]> {
  const maxTasks = options.maxTasks ?? MAX_TASK_LIST_ITEMS;
  const lists = (await listTaskLists(accessToken, options)).slice(
    0,
    MAX_TASK_LISTS,
  );
  const tasks: GoogleTask[] = [];

  for (const list of lists) {
    let pageToken: string | null = null;
    for (
      let page = 0;
      page < MAX_TASK_PAGES_PER_LIST && tasks.length < maxTasks;
      page += 1
    ) {
      const params = new URLSearchParams({
        maxResults: "100",
        showCompleted: "false",
        showHidden: "false",
      });
      if (pageToken) params.set("pageToken", pageToken);
      const payload = await googleRequest(
        "GET",
        `/tasks/v1/lists/${encodeURIComponent(list.id)}/tasks?${params.toString()}`,
        accessToken,
        options,
      );
      if (!payload || typeof payload !== "object") break;
      const record = payload as { items?: unknown; nextPageToken?: unknown };
      if (Array.isArray(record.items)) {
        for (const item of record.items) {
          const task = parseGoogleTask(item, list.id);
          if (task && !task.completed) tasks.push(task);
          if (tasks.length >= maxTasks) break;
        }
      }
      pageToken =
        typeof record.nextPageToken === "string" &&
        record.nextPageToken.trim()
          ? record.nextPageToken
          : null;
      if (!pageToken) break;
    }
  }
  return tasks;
}

/** Add a task with a due date to the athlete's default Google Tasks list. */
export async function createGoogleTask(
  accessToken: string,
  input: { title: string; dueDate: DateKey; notes?: string },
  options: GoogleRequestOptions = {},
): Promise<GoogleTask> {
  const list = await resolveDefaultTaskList(accessToken, options);
  const body: Record<string, unknown> = {
    title: input.title,
    due: `${input.dueDate}T00:00:00.000Z`,
  };
  const notes = input.notes?.trim();
  if (notes) body.notes = notes;
  const payload = await googleRequest(
    "POST",
    `/tasks/v1/lists/${encodeURIComponent(list.id)}/tasks`,
    accessToken,
    { ...options, body },
  );
  const task = parseGoogleTask(payload, list.id);
  if (!task) throw new GoogleApiError("invalid_response", 200);
  return task;
}

/* Calendar --------------------------------------------------------------- */

/**
 * Read the athlete's primary Google Calendar events for a date range. Events
 * that zone2.fyi copied there from planned training are filtered out.
 */
export async function listGoogleCalendarEvents(
  accessToken: string,
  range: { from: DateKey; to: DateKey },
  options: GoogleRequestOptions = {},
): Promise<CalendarEventSummary[]> {
  // Pad by one day so events near local midnight still arrive for time zones
  // on either side of UTC.
  const timeMin = `${addDays(range.from, -1)}T00:00:00Z`;
  const timeMax = `${addDays(range.to, 2)}T00:00:00Z`;
  const events: CalendarEventSummary[] = [];
  let pageToken: string | null = null;

  for (let page = 0; page < MAX_CALENDAR_PAGES; page += 1) {
    const params = new URLSearchParams({
      timeMin,
      timeMax,
      singleEvents: "true",
      orderBy: "startTime",
      maxResults: "250",
    });
    if (pageToken) params.set("pageToken", pageToken);
    const payload = await googleRequest(
      "GET",
      `/calendar/v3/calendars/primary/events?${params.toString()}`,
      accessToken,
      options,
    );
    if (!payload || typeof payload !== "object") break;
    const record = payload as { items?: unknown; nextPageToken?: unknown };
    if (Array.isArray(record.items)) {
      for (const item of record.items) {
        const event = parseGoogleCalendarEvent(item);
        if (event) events.push(event);
        if (events.length >= MAX_TASK_LIST_ITEMS) break;
      }
    }
    pageToken =
      typeof record.nextPageToken === "string" &&
      record.nextPageToken.trim()
        ? record.nextPageToken
        : null;
    if (!pageToken || events.length >= MAX_TASK_LIST_ITEMS) break;
  }
  return events;
}

/** Google Calendar events that zone2.fyi copied from planned training. */
export async function listTrainingGoogleEvents(
  accessToken: string,
  range: { from: DateKey; to: DateKey },
  options: GoogleRequestOptions = {},
): Promise<GoogleTrainingEvent[]> {
  // Same one-day padding as the read path, so a sync sees every existing
  // training copy near the edges of the range.
  const timeMin = `${addDays(range.from, -1)}T00:00:00Z`;
  const timeMax = `${addDays(range.to, 2)}T00:00:00Z`;
  const events: GoogleTrainingEvent[] = [];
  let pageToken: string | null = null;

  for (let page = 0; page < MAX_CALENDAR_PAGES; page += 1) {
    const params = new URLSearchParams({
      timeMin,
      timeMax,
      privateExtendedProperty: "zone2Source=training",
      showDeleted: "false",
      maxResults: "250",
    });
    if (pageToken) params.set("pageToken", pageToken);
    const payload = await googleRequest(
      "GET",
      `/calendar/v3/calendars/primary/events?${params.toString()}`,
      accessToken,
      options,
    );
    if (!payload || typeof payload !== "object") break;
    const record = payload as { items?: unknown; nextPageToken?: unknown };
    if (Array.isArray(record.items)) {
      for (const item of record.items) {
        const event = parseGoogleTrainingEvent(item);
        if (event) events.push(event);
        if (events.length >= MAX_TASK_LIST_ITEMS) break;
      }
    }
    pageToken =
      typeof record.nextPageToken === "string" &&
      record.nextPageToken.trim()
        ? record.nextPageToken
        : null;
    if (!pageToken || events.length >= MAX_TASK_LIST_ITEMS) break;
  }
  return events;
}

function responseEventId(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const id = (payload as { id?: unknown }).id;
  return typeof id === "string" && id.trim() ? id.slice(0, 1_024) : null;
}

export async function createTrainingGoogleEvent(
  accessToken: string,
  body: GoogleEventBody,
  options: GoogleRequestOptions = {},
): Promise<string> {
  const payload = await googleRequest(
    "POST",
    "/calendar/v3/calendars/primary/events?sendUpdates=none",
    accessToken,
    { ...options, body },
  );
  const id = responseEventId(payload);
  if (!id) throw new GoogleApiError("invalid_response", 200);
  return id;
}

export async function updateTrainingGoogleEvent(
  accessToken: string,
  eventId: string,
  body: GoogleEventBody,
  options: GoogleRequestOptions = {},
): Promise<void> {
  await googleRequest(
    "PATCH",
    `/calendar/v3/calendars/primary/events/${encodeURIComponent(
      eventId,
    )}?sendUpdates=none`,
    accessToken,
    { ...options, body },
  );
}

export async function deleteTrainingGoogleEvent(
  accessToken: string,
  eventId: string,
  options: GoogleRequestOptions = {},
): Promise<void> {
  try {
    await googleRequest(
      "DELETE",
      `/calendar/v3/calendars/primary/events/${encodeURIComponent(
        eventId,
      )}?sendUpdates=none`,
      accessToken,
      options,
    );
  } catch (error) {
    // Already deleted in Google Calendar: nothing left to remove.
    if (error instanceof GoogleApiError && error.kind === "not_found") return;
    throw error;
  }
}
