import { z } from "zod";
import { addDays, type DateKey } from "@/lib/date-keys";
import type { CalendarEventSummary } from "@/lib/intervals/types";
import {
  MAX_GOOGLE_SYNC_EVENTS,
  parseGoogleCalendarEvent,
  parseGoogleTrainingEvent,
  type GoogleEventBody,
  type GoogleTrainingEvent,
} from "./calendar";
import {
  GOOGLE_PRIMARY_CALENDAR_ID,
  normalizeGoogleCalendarId,
} from "./shared";
import {
  parseGoogleTask,
  type GoogleTask,
  type GoogleTaskUpdateInput,
} from "./tasks";

export const GOOGLE_API_BASE = "https://www.googleapis.com";
const DEFAULT_TIMEOUT_MS = 10_000;
const MAX_TASK_LISTS = 5;
const MAX_TASK_LISTS_LISTED = 100;
const MAX_TASK_PAGES_PER_LIST = 4;
const MAX_GOOGLE_ITEMS = 500;
const MAX_OVERLAY_EVENTS = 1_500;
const MAX_CALENDAR_PAGES = 4;

export type GoogleFailureKind =
  | "unauthorized"
  | "forbidden"
  | "insufficient_scope"
  | "not_found"
  | "rate_limited"
  | "api_disabled"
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

export type GoogleCalendarRequestOptions = GoogleRequestOptions & {
  calendarId?: string;
};

function clip(value: string | null | undefined, max: number): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}

function parseRetryAfterMs(value: string | null): number | null {
  if (!value) return null;
  const seconds = Number(value.trim());
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.round(seconds * 1_000);
  }
  return null;
}

/** Read the reason fields from a Google API error body without trusting it. */
async function readGoogleErrorInfo(
  response: Response,
): Promise<{ reasons: string; message: string }> {
  let text = "";
  try {
    text = await response.text();
  } catch {
    return { reasons: "", message: "" };
  }
  if (!text.trim()) return { reasons: "", message: "" };
  try {
    const parsed = JSON.parse(text) as {
      error?: { message?: unknown; status?: unknown; errors?: unknown };
    };
    const error = parsed.error ?? {};
    const status = typeof error.status === "string" ? error.status : "";
    const message =
      typeof error.message === "string" ? error.message.slice(0, 400) : "";
    const reasons = Array.isArray(error.errors)
      ? error.errors
          .map((item) =>
            item &&
            typeof item === "object" &&
            typeof (item as { reason?: unknown }).reason === "string"
              ? (item as { reason: string }).reason
              : "",
          )
          .join(" ")
      : "";
    return { reasons: `${status} ${reasons}`.trim(), message };
  } catch {
    return { reasons: "", message: text.slice(0, 400) };
  }
}

const RATE_LIMIT_PATTERN =
  /rateLimitExceeded|userRateLimitExceeded|quotaExceeded|dailyLimitExceeded|RESOURCE_EXHAUSTED/i;
const API_DISABLED_PATTERN =
  /accessNotConfigured|SERVICE_DISABLED|has not been used in project|is disabled|API is not enabled|not enabled for the project/i;
const INSUFFICIENT_SCOPE_PATTERN =
  /insufficientPermissions|insufficient_scope|ACCESS_TOKEN_SCOPE_INSUFFICIENT|insufficient authentication scopes/i;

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
  if (response.status === 429) {
    throw new GoogleApiError(
      "rate_limited",
      429,
      parseRetryAfterMs(response.headers.get("retry-after")) ?? undefined,
    );
  }
  if (response.status === 403) {
    const info = await readGoogleErrorInfo(response);
    const detail = `${info.reasons} ${info.message}`;
    if (RATE_LIMIT_PATTERN.test(detail)) {
      throw new GoogleApiError(
        "rate_limited",
        403,
        parseRetryAfterMs(response.headers.get("retry-after")) ?? 60_000,
      );
    }
    if (API_DISABLED_PATTERN.test(detail)) {
      throw new GoogleApiError("api_disabled", 403);
    }
    if (INSUFFICIENT_SCOPE_PATTERN.test(detail)) {
      throw new GoogleApiError("insufficient_scope", 403);
    }
    throw new GoogleApiError("forbidden", 403);
  }
  if (response.status === 404 || response.status === 410) {
    throw new GoogleApiError("not_found", response.status);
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

export type GoogleTaskList = { id: string; title: string };

const taskListsPayloadSchema = z.object({
  items: z.array(z.unknown()).optional().nullable(),
});
const taskListItemSchema = z.object({
  id: z.string().min(1).max(1_024),
  title: z.string().max(2_000).optional().nullable(),
});

function parseTaskLists(payload: unknown): GoogleTaskList[] {
  const parsed = taskListsPayloadSchema.safeParse(payload);
  if (!parsed.success || !Array.isArray(parsed.data.items)) return [];
  const lists: GoogleTaskList[] = [];
  for (const item of parsed.data.items) {
    const one = taskListItemSchema.safeParse(item);
    if (!one.success) continue;
    lists.push({
      id: one.data.id,
      title: clip(one.data.title, 160) ?? "Google Tasks",
    });
  }
  return lists;
}

async function listTaskLists(
  accessToken: string,
  options: GoogleRequestOptions = {},
): Promise<GoogleTaskList[]> {
  const payload = await googleRequest(
    "GET",
    `/tasks/v1/users/@me/lists?maxResults=${MAX_TASK_LISTS_LISTED}`,
    accessToken,
    options,
  );
  return parseTaskLists(payload);
}

/** The athlete's Google task lists, for the Settings picker. */
export async function listGoogleTaskLists(
  accessToken: string,
  options: GoogleRequestOptions = {},
): Promise<GoogleTaskList[]> {
  return listTaskLists(accessToken, options);
}

async function resolveTaskList(
  accessToken: string,
  taskListId: string | undefined,
  options: GoogleRequestOptions,
): Promise<GoogleTaskList> {
  const lists = await listTaskLists(accessToken, options);
  if (taskListId) {
    const chosen = lists.find((list) => list.id === taskListId);
    if (chosen) return chosen;
    // The chosen list was deleted in Google Tasks. Use the first list so
    // tasks keep working until the person picks another list.
  }
  const first = lists[0];
  if (!first) throw new GoogleApiError("not_found", 404);
  return first;
}

/**
 * Active tasks from the chosen list (or the first few lists when none is
 * chosen), up to a safe ceiling.
 */
export async function listGoogleTasks(
  accessToken: string,
  options: GoogleRequestOptions & { taskListId?: string; maxTasks?: number } = {},
): Promise<GoogleTask[]> {
  const { taskListId, maxTasks = MAX_GOOGLE_ITEMS, ...requestOptions } = options;
  const lists = taskListId
    ? [await resolveTaskList(accessToken, taskListId, requestOptions)]
    : (await listTaskLists(accessToken, requestOptions)).slice(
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
        requestOptions,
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

/** Add a task with a due date to the chosen Google Tasks list (or the first). */
export async function createGoogleTask(
  accessToken: string,
  input: { title: string; dueDate: DateKey; notes?: string },
  options: GoogleRequestOptions & { taskListId?: string } = {},
): Promise<GoogleTask> {
  const { taskListId, ...requestOptions } = options;
  const list = await resolveTaskList(accessToken, taskListId, requestOptions);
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
    { ...requestOptions, body },
  );
  const task = parseGoogleTask(payload, list.id);
  if (!task) throw new GoogleApiError("invalid_response", 200);
  return task;
}

/** Rename, reschedule, update notes for, or complete one Google Task. */
export async function updateGoogleTask(
  accessToken: string,
  input: GoogleTaskUpdateInput,
  options: GoogleRequestOptions = {},
): Promise<GoogleTask> {
  const body: Record<string, unknown> = {};
  if (input.completed === true) {
    body.status = "completed";
    body.completed = new Date().toISOString();
  } else {
    if (input.title !== undefined) body.title = input.title;
    if (input.dueDate !== undefined) body.due = `${input.dueDate}T00:00:00.000Z`;
    if (input.notes !== undefined) body.notes = input.notes;
  }
  const payload = await googleRequest(
    "PATCH",
    `/tasks/v1/lists/${encodeURIComponent(input.listId)}/tasks/${encodeURIComponent(input.taskId)}`,
    accessToken,
    { ...options, body },
  );
  const task = parseGoogleTask(payload, input.listId);
  if (!task) throw new GoogleApiError("invalid_response", 200);
  return task;
}

/** Delete one Google Task. A task already deleted in Google is ignored. */
export async function deleteGoogleTask(
  accessToken: string,
  input: { taskId: string; listId: string },
  options: GoogleRequestOptions = {},
): Promise<void> {
  try {
    await googleRequest(
      "DELETE",
      `/tasks/v1/lists/${encodeURIComponent(input.listId)}/tasks/${encodeURIComponent(input.taskId)}`,
      accessToken,
      options,
    );
  } catch (error) {
    if (error instanceof GoogleApiError && error.kind === "not_found") return;
    throw error;
  }
}

/* Calendars -------------------------------------------------------------- */

export type GoogleCalendarSummary = {
  id: string;
  name: string;
  primary: boolean;
  accessRole: string | null;
};

const calendarListPayloadSchema = z.object({
  items: z.array(z.unknown()).optional().nullable(),
});
const calendarListItemSchema = z.object({
  id: z.string().min(1).max(1_024),
  summary: z.string().max(2_000).optional().nullable(),
  summaryOverride: z.string().max(2_000).optional().nullable(),
  primary: z.boolean().optional(),
  accessRole: z.string().max(40).optional().nullable(),
  deleted: z.boolean().optional(),
});

/** Calendars the athlete can read, for the Settings picker. */
export async function listGoogleCalendars(
  accessToken: string,
  options: GoogleRequestOptions = {},
): Promise<GoogleCalendarSummary[]> {
  const payload = await googleRequest(
    "GET",
    "/calendar/v3/users/me/calendarList?minAccessRole=reader&maxResults=250",
    accessToken,
    options,
  );
  const parsed = calendarListPayloadSchema.safeParse(payload);
  if (!parsed.success || !Array.isArray(parsed.data.items)) return [];
  const calendars: GoogleCalendarSummary[] = [];
  const seen = new Set<string>();
  for (const item of parsed.data.items) {
    const one = calendarListItemSchema.safeParse(item);
    if (!one.success || one.data.deleted === true) continue;
    if (seen.has(one.data.id)) continue;
    if (one.data.accessRole === "freeBusyReader") continue;
    seen.add(one.data.id);
    calendars.push({
      id: one.data.id,
      name:
        clip(one.data.summaryOverride || one.data.summary, 160) ??
        "Google Calendar",
      primary: one.data.primary === true,
      accessRole: one.data.accessRole ?? null,
    });
  }
  calendars.sort((a, b) => {
    if (a.primary !== b.primary) return a.primary ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  return calendars;
}

function calendarEventsPath(calendarId: string | undefined, suffix: string): string {
  const id = normalizeGoogleCalendarId(calendarId ?? GOOGLE_PRIMARY_CALENDAR_ID);
  if (!id) throw new GoogleApiError("not_found", 404);
  return `/calendar/v3/calendars/${encodeURIComponent(id)}/${suffix}`;
}

/** Read up to four pages of calendar events with one parser. */
async function listCalendarPages<T>(
  accessToken: string,
  calendarId: string | undefined,
  baseParams: Record<string, string>,
  parseItem: (raw: unknown) => T | null,
  options: GoogleRequestOptions,
): Promise<T[]> {
  const items: T[] = [];
  let pageToken: string | null = null;
  for (let page = 0; page < MAX_CALENDAR_PAGES; page += 1) {
    const params = new URLSearchParams({ ...baseParams, maxResults: "250" });
    if (pageToken) params.set("pageToken", pageToken);
    const payload = await googleRequest(
      "GET",
      `${calendarEventsPath(calendarId, "events")}?${params.toString()}`,
      accessToken,
      options,
    );
    if (!payload || typeof payload !== "object") break;
    const record = payload as { items?: unknown; nextPageToken?: unknown };
    if (Array.isArray(record.items)) {
      for (const item of record.items) {
        const parsed = parseItem(item);
        if (parsed !== null) items.push(parsed);
        if (items.length >= MAX_GOOGLE_ITEMS) break;
      }
    }
    pageToken =
      typeof record.nextPageToken === "string" &&
      record.nextPageToken.trim()
        ? record.nextPageToken
        : null;
    if (!pageToken || items.length >= MAX_GOOGLE_ITEMS) break;
  }
  return items;
}

/**
 * Read Google Calendar events for a date range from the chosen calendar (or
 * the primary calendar). Events that zone2.fyi copied there from planned
 * training are filtered out. Timed events are shown in `options.timeZone`
 * when provided.
 */
export async function listGoogleCalendarEvents(
  accessToken: string,
  range: { from: DateKey; to: DateKey },
  options: GoogleCalendarRequestOptions & { timeZone?: string | null } = {},
): Promise<CalendarEventSummary[]> {
  const { calendarId, timeZone, ...requestOptions } = options;
  // Pad by one day so events near local midnight still arrive for time zones
  // on either side of UTC.
  return listCalendarPages(
    accessToken,
    calendarId,
    {
      timeMin: `${addDays(range.from, -1)}T00:00:00Z`,
      timeMax: `${addDays(range.to, 2)}T00:00:00Z`,
      singleEvents: "true",
      orderBy: "startTime",
    },
    (raw) => parseGoogleCalendarEvent(raw, { timeZone }),
    requestOptions,
  );
}

/**
 * Read Google Calendar events for one or more overlay calendars. When more
 * than one calendar is read, event IDs include the calendar ID so equal
 * Google event IDs in two calendars do not collide. A calendar that was
 * deleted or is no longer readable is skipped while the others still load.
 */
export async function listGoogleCalendarEventsForCalendars(
  accessToken: string,
  range: { from: DateKey; to: DateKey },
  calendarIds: readonly string[],
  options: GoogleRequestOptions & { timeZone?: string | null } = {},
): Promise<CalendarEventSummary[]> {
  const ids = [...new Set(calendarIds)];
  if (ids.length === 0) {
    return listGoogleCalendarEvents(accessToken, range, options);
  }
  if (ids.length === 1) {
    return listGoogleCalendarEvents(accessToken, range, {
      ...options,
      calendarId: ids[0],
    });
  }
  const { timeZone, ...requestOptions } = options;
  const events: CalendarEventSummary[] = [];
  const seen = new Set<string>();
  let loaded = 0;
  let firstError: unknown = null;
  for (const calendarId of ids) {
    if (events.length >= MAX_OVERLAY_EVENTS) break;
    try {
      const list = await listGoogleCalendarEvents(accessToken, range, {
        ...requestOptions,
        calendarId,
        timeZone,
      });
      loaded += 1;
      for (const event of list) {
        const rawId = event.id.startsWith("google-calendar:")
          ? event.id.slice("google-calendar:".length)
          : event.id;
        const id = `google-calendar:${calendarId}:${rawId}`;
        if (seen.has(id)) continue;
        seen.add(id);
        events.push({ ...event, id });
        if (events.length >= MAX_OVERLAY_EVENTS) break;
      }
    } catch (error) {
      if (
        error instanceof GoogleApiError &&
        (error.kind === "not_found" || error.kind === "forbidden")
      ) {
        firstError ??= error;
        continue;
      }
      throw error;
    }
  }
  if (loaded === 0 && firstError) throw firstError;
  return events;
}

/** Google Calendar events that zone2.fyi copied from planned training. */
export async function listTrainingGoogleEvents(
  accessToken: string,
  range: { from: DateKey; to: DateKey },
  options: GoogleCalendarRequestOptions = {},
): Promise<GoogleTrainingEvent[]> {
  const { calendarId, ...requestOptions } = options;
  // Pad two days on each side to cover every UTC offset for the source
  // window, which is one local day wider on both sides.
  return listCalendarPages(
    accessToken,
    calendarId,
    {
      timeMin: `${addDays(range.from, -2)}T00:00:00Z`,
      timeMax: `${addDays(range.to, 3)}T00:00:00Z`,
      privateExtendedProperty: "zone2Source=training",
      showDeleted: "false",
    },
    parseGoogleTrainingEvent,
    requestOptions,
  );
}

function responseEventId(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const id = (payload as { id?: unknown }).id;
  return typeof id === "string" && id.trim() ? id.slice(0, 1_024) : null;
}

export async function createTrainingGoogleEvent(
  accessToken: string,
  body: GoogleEventBody,
  options: GoogleCalendarRequestOptions = {},
): Promise<string> {
  const { calendarId, ...requestOptions } = options;
  const payload = await googleRequest(
    "POST",
    `${calendarEventsPath(calendarId, "events")}?sendUpdates=none`,
    accessToken,
    { ...requestOptions, body },
  );
  const id = responseEventId(payload);
  if (!id) throw new GoogleApiError("invalid_response", 200);
  return id;
}

export async function updateTrainingGoogleEvent(
  accessToken: string,
  eventId: string,
  body: GoogleEventBody,
  options: GoogleCalendarRequestOptions = {},
): Promise<void> {
  const { calendarId, ...requestOptions } = options;
  await googleRequest(
    "PATCH",
    `${calendarEventsPath(calendarId, `events/${encodeURIComponent(eventId)}`)}?sendUpdates=none`,
    accessToken,
    { ...requestOptions, body },
  );
}

export async function deleteTrainingGoogleEvent(
  accessToken: string,
  eventId: string,
  options: GoogleCalendarRequestOptions = {},
): Promise<void> {
  const { calendarId, ...requestOptions } = options;
  try {
    await googleRequest(
      "DELETE",
      `${calendarEventsPath(calendarId, `events/${encodeURIComponent(eventId)}`)}?sendUpdates=none`,
      accessToken,
      requestOptions,
    );
  } catch (error) {
    // Already deleted in Google Calendar: nothing left to remove.
    if (error instanceof GoogleApiError && error.kind === "not_found") return;
    throw error;
  }
}

export type GoogleTrainingCleanupResult = {
  deleted: number;
  failed: boolean;
  remaining: number;
};

/**
 * Remove planned training copies that this zone2 account added to a Google
 * calendar within a date range. Best effort: stops on the first failure.
 */
export async function deleteOwnerTrainingCopies(
  accessToken: string,
  input: {
    calendarId?: string;
    owner: string;
    range: { from: DateKey; to: DateKey };
    maxDeletes?: number;
  },
  options: GoogleRequestOptions = {},
): Promise<GoogleTrainingCleanupResult> {
  const maxDeletes = Math.min(
    Math.max(input.maxDeletes ?? MAX_GOOGLE_SYNC_EVENTS, 1),
    MAX_GOOGLE_SYNC_EVENTS,
  );
  const copies = (
    await listTrainingGoogleEvents(accessToken, input.range, {
      ...options,
      calendarId: input.calendarId,
    })
  ).filter((copy) => copy.owner === input.owner);
  let deleted = 0;
  let failed = false;
  for (const copy of copies) {
    if (deleted >= maxDeletes) break;
    try {
      await deleteTrainingGoogleEvent(accessToken, copy.id, {
        ...options,
        calendarId: input.calendarId,
      });
      deleted += 1;
    } catch {
      failed = true;
      break;
    }
  }
  return {
    deleted,
    failed,
    remaining: Math.max(0, copies.length - deleted),
  };
}
