import { describe, expect, it } from "vitest";
import {
  buildGoogleAuthorizeUrl,
  GOOGLE_OAUTH_CALLBACK_PATH,
  hasGoogleScope,
  resolveGoogleRedirectUri,
} from "@/lib/google/config";
import {
  GOOGLE_TRAINING_SOURCE,
  dateKeyInTimeZone,
  googleCopyDigest,
  googleDesiredDigest,
  googleEventMatches,
  googleOwnerKey,
  googlePlanKey,
  googleTrainingCopyStartDay,
  parseGoogleCalendarEvent,
  parseGoogleTrainingEvent,
  selectPlannedTrainingEvents,
  siteEventToGoogleBody,
  withGoogleEventDigest,
} from "@/lib/google/calendar";
import { googleProxyFailure } from "@/lib/google/errors";
import {
  createGoogleTask,
  deleteGoogleTask,
  listGoogleCalendars,
  listGoogleTasks,
  listGoogleTaskLists,
  updateGoogleTask,
} from "@/lib/google/server";
import {
  emptyGoogleSyncState,
  formatGoogleSyncResult,
  parseGoogleSyncState,
  pruneGoogleSyncState,
  publicGoogleSyncStatus,
  withGoogleSyncError,
  withGoogleSyncSuccess,
} from "@/lib/google/sync-state";
import {
  createGoogleOAuthState,
  createGoogleOAuthStateToken,
  readGoogleOAuthStateToken,
} from "@/lib/google/oauth-state";
import {
  googleTaskCreateSchema,
  googleTaskUpdateSchema,
  isGoogleTaskInRange,
  parseGoogleTask,
  parseGoogleTaskEventId,
  toGoogleTaskCalendarEvent,
  toGoogleTaskEventId,
} from "@/lib/google/tasks";
import type { CalendarEventSummary } from "@/lib/intervals/types";

function plannedEvent(
  overrides: Partial<CalendarEventSummary> = {},
): CalendarEventSummary {
  return {
    id: "plan-1",
    startDateLocal: "2026-12-24",
    endDateLocal: null,
    category: "WORKOUT",
    type: "Run",
    name: "Easy zone 2",
    description: "Keep it relaxed.",
    plannedTimeSeconds: 3_600,
    plannedDistanceMeters: 10_000,
    plannedLoad: 45,
    canEdit: true,
    ...overrides,
  };
}

describe("Google Tasks mapping", () => {
  it("parses a task and maps its due date to a read-only calendar entry", () => {
    const task = parseGoogleTask(
      {
        id: "task-1",
        title: "  Buy gels  ",
        notes: "Two packs",
        due: "2026-12-24T00:00:00.000Z",
        status: "needsAction",
      },
      "list-1",
    );
    expect(task).toEqual({
      id: "task-1",
      listId: "list-1",
      title: "Buy gels",
      notes: "Two packs",
      dueDate: "2026-12-24",
      completed: false,
    });
    expect(task && isGoogleTaskInRange(task, "2026-12-24", "2026-12-24")).toBe(
      true,
    );
    expect(task && isGoogleTaskInRange(task, "2026-12-25", "2026-12-31")).toBe(
      false,
    );
    expect(task && toGoogleTaskCalendarEvent(task)).toMatchObject({
      id: "google-task:list-1:task-1",
      startDateLocal: "2026-12-24",
      category: "GOOGLE_TASK",
      name: "Buy gels",
      description: "Two packs",
      canEdit: false,
    });
    expect(
      task && parseGoogleTaskEventId(toGoogleTaskEventId(task)),
    ).toEqual({ taskId: "task-1", listId: "list-1" });
    expect(
      parseGoogleTaskEventId(
        toGoogleTaskEventId({ id: "task:with:colons", listId: "list/1" }),
      ),
    ).toEqual({ taskId: "task:with:colons", listId: "list/1" });
    expect(parseGoogleTaskEventId("google-task:only-one")).toBeNull();
    expect(parseGoogleTaskEventId("plan-1")).toBeNull();
  });

  it("handles missing dates, completed, deleted, and hidden tasks", () => {
    const undated = parseGoogleTask({ id: "t2", title: "" }, "l");
    expect(undated?.dueDate).toBeNull();
    expect(undated?.title).toBe("Google Task");
    expect(undated && toGoogleTaskCalendarEvent(undated)).toBeNull();
    expect(
      parseGoogleTask({ id: "t3", status: "completed" }, "l")?.completed,
    ).toBe(true);
    expect(parseGoogleTask({ id: "t4", deleted: true }, "l")).toBeNull();
    expect(parseGoogleTask({ id: "t5", hidden: true }, "l")).toBeNull();
    expect(parseGoogleTask({ id: "t6", due: "not-a-date" }, "l")?.dueDate).toBeNull();
    expect(parseGoogleTask({ title: "no id" }, "l")).toBeNull();
  });

  it("validates task creation input", () => {
    expect(
      googleTaskCreateSchema.safeParse({
        title: "  Stretch  ",
        dueDate: "2026-12-24",
        notes: "10 min",
      }).success,
    ).toBe(true);
    expect(
      googleTaskCreateSchema.safeParse({ title: "", dueDate: "2026-12-24" })
        .success,
    ).toBe(false);
    expect(
      googleTaskCreateSchema.safeParse({ title: "Stretch", dueDate: "2026-02-30" })
        .success,
    ).toBe(false);
    expect(
      googleTaskCreateSchema.safeParse({
        title: "Stretch",
        dueDate: "2026-12-24",
        extra: true,
      }).success,
    ).toBe(false);
  });

  it("validates task edits and completion input", () => {
    expect(
      googleTaskUpdateSchema.safeParse({
        taskId: "task-1",
        listId: "list-1",
        title: "Buy bars",
        dueDate: "2026-12-25",
        notes: "",
      }).success,
    ).toBe(true);
    expect(
      googleTaskUpdateSchema.safeParse({
        taskId: "task-1",
        listId: "list-1",
        completed: true,
      }).success,
    ).toBe(true);
    expect(
      googleTaskUpdateSchema.safeParse({ taskId: "task-1", listId: "list-1" })
        .success,
    ).toBe(false);
    expect(
      googleTaskUpdateSchema.safeParse({
        taskId: "task-1",
        listId: "list-1",
        completed: true,
        title: "Both",
      }).success,
    ).toBe(false);
    expect(
      googleTaskUpdateSchema.safeParse({
        taskId: "task-1",
        listId: "list-1",
        title: "x".repeat(161),
      }).success,
    ).toBe(false);
  });
});

describe("Google Calendar mapping", () => {
  it("maps external all-day and timed events as read-only entries", () => {
    const allDay = parseGoogleCalendarEvent({
      id: "ev-1",
      summary: "Dentist",
      start: { date: "2026-12-24" },
      end: { date: "2026-12-25" },
    });
    expect(allDay).toMatchObject({
      id: "google-calendar:ev-1",
      startDateLocal: "2026-12-24",
      endDateLocal: "2026-12-25",
      category: "GOOGLE_CALENDAR",
      name: "Dentist",
      canEdit: false,
    });

    const timed = parseGoogleCalendarEvent({
      id: "ev-2",
      summary: "Call",
      start: { dateTime: "2026-12-24T09:30:00+01:00" },
      end: { dateTime: "" },
    });
    expect(timed).toMatchObject({
      startDateLocal: "2026-12-24T09:30:00",
      endDateLocal: null,
      name: "Call",
    });
  });

  it("shows timed Google events in the viewer time zone", () => {
    const raw = {
      id: "ev-tz",
      summary: "Call",
      start: { dateTime: "2026-12-24T09:30:00+01:00" },
      end: { dateTime: "2026-12-24T10:30:00+01:00" },
    };
    expect(parseGoogleCalendarEvent(raw, { timeZone: "Europe/Berlin" })).toMatchObject({
      startDateLocal: "2026-12-24T09:30:00",
      endDateLocal: "2026-12-24T10:30:00",
    });
    expect(parseGoogleCalendarEvent(raw, { timeZone: "America/New_York" })).toMatchObject({
      startDateLocal: "2026-12-24T03:30:00",
      endDateLocal: "2026-12-24T04:30:00",
    });
    expect(
      parseGoogleCalendarEvent(
        {
          ...raw,
          start: { dateTime: "2026-12-24T23:30:00Z" },
          end: { dateTime: "2026-12-25T00:30:00Z" },
        },
        { timeZone: "Asia/Tokyo" },
      ),
    ).toMatchObject({
      startDateLocal: "2026-12-25T08:30:00",
      endDateLocal: "2026-12-25T09:30:00",
    });
    expect(parseGoogleCalendarEvent(raw, { timeZone: "Not/AZone" })).toMatchObject({
      startDateLocal: "2026-12-24T09:30:00",
    });
    // All-day events keep their date in every time zone.
    expect(
      parseGoogleCalendarEvent(
        {
          id: "ev-day",
          summary: "Race",
          start: { date: "2026-12-24" },
          end: { date: "2026-12-25" },
        },
        { timeZone: "America/New_York" },
      ),
    ).toMatchObject({
      startDateLocal: "2026-12-24",
      endDateLocal: "2026-12-25",
    });
  });

  it("derives the local date in a time zone", () => {
    const now = Date.UTC(2026, 11, 24, 23, 30);
    expect(dateKeyInTimeZone(now, "Asia/Tokyo")).toBe("2026-12-25");
    expect(dateKeyInTimeZone(now, "UTC")).toBe("2026-12-24");
    expect(dateKeyInTimeZone(now, "Not/AZone")).toBe("2026-12-24");
    expect(dateKeyInTimeZone(now, "America/Los_Angeles")).toBe("2026-12-24");
  });

  it("skips training copies, cancelled events, and broken data", () => {
    const base = {
      id: "ev-3",
      summary: "Easy zone 2",
      start: { date: "2026-12-24" },
      end: { date: "2026-12-25" },
    };
    expect(
      parseGoogleCalendarEvent({
        ...base,
        extendedProperties: { private: { zone2Source: GOOGLE_TRAINING_SOURCE } },
      }),
    ).toBeNull();
    expect(
      parseGoogleCalendarEvent({
        ...base,
        extendedProperties: { private: { zone2EventId: "plan-1" } },
      }),
    ).toBeNull();
    expect(parseGoogleCalendarEvent({ ...base, status: "cancelled" })).toBeNull();
    expect(parseGoogleCalendarEvent({ ...base, start: undefined })).toBeNull();
    expect(parseGoogleCalendarEvent({ summary: "no id" })).toBeNull();
  });

  it("builds Google events for planned training and matches round trips", () => {
    const allDay = siteEventToGoogleBody(
      plannedEvent({ endDateLocal: null }),
      undefined,
      "owner-tag",
    );
    expect(allDay).toMatchObject({
      summary: "Easy zone 2",
      start: { date: "2026-12-24" },
      end: { date: "2026-12-25" },
      extendedProperties: {
        private: {
          zone2Source: "training",
          zone2EventId: "plan-1",
          zone2Owner: "owner-tag",
        },
      },
    });
    expect(allDay?.description).toContain("Planned with zone2.fyi");
    expect(allDay?.description).toContain("Sport: Run");
    expect(allDay?.description).toContain("Duration: 60 min");
    expect(allDay?.description).toContain("Distance: 10 km");
    expect(allDay?.description).toContain("Planned load: 45");

    const parsedAllDay = parseGoogleTrainingEvent({ id: "g-1", ...allDay });
    expect(parsedAllDay).not.toBeNull();
    expect(parsedAllDay?.owner).toBe("owner-tag");
    expect(allDay && parsedAllDay && googleEventMatches(parsedAllDay, allDay)).toBe(
      true,
    );
    expect(parsedAllDay && googleTrainingCopyStartDay(parsedAllDay)).toBe(
      "2026-12-24",
    );

    // App end dates are exclusive: Dec 18 + endDateLocal Dec 21 covers Dec
    // 18, 19, and 20, and maps to a Google end date of Dec 21.
    const race = siteEventToGoogleBody(
      plannedEvent({
        id: "race-1",
        category: "RACE_A",
        startDateLocal: "2026-12-18",
        endDateLocal: "2026-12-21T00:00:00",
        plannedTimeSeconds: null,
      }),
    );
    expect(race).toMatchObject({
      start: { date: "2026-12-18" },
      end: { date: "2026-12-21" },
    });

    const timed = siteEventToGoogleBody(
      plannedEvent({
        startDateLocal: "2026-12-24T06:30",
        plannedTimeSeconds: 5_400,
      }),
      "Europe/Berlin",
    );
    expect(timed).toMatchObject({
      start: { dateTime: "2026-12-24T06:30:00", timeZone: "Europe/Berlin" },
      end: { dateTime: "2026-12-24T08:00:00", timeZone: "Europe/Berlin" },
    });
    const parsedTimed = parseGoogleTrainingEvent({ id: "g-2", ...timed });
    expect(parsedTimed).not.toBeNull();
    expect(timed && parsedTimed && googleEventMatches(parsedTimed, timed)).toBe(true);
    expect(
      timed &&
        parsedTimed &&
        googleEventMatches(parsedTimed, {
          ...timed,
          summary: "Changed",
        }),
    ).toBe(false);

    const utcFallback = siteEventToGoogleBody(
      plannedEvent({
        startDateLocal: "2026-12-24T07:00",
        plannedTimeSeconds: null,
      }),
    );
    expect(utcFallback).toMatchObject({
      start: { dateTime: "2026-12-24T07:00:00Z" },
      end: { dateTime: "2026-12-24T08:00:00Z" },
    });

    const timedMultiDay = siteEventToGoogleBody(
      plannedEvent({
        startDateLocal: "2026-12-18T08:00",
        endDateLocal: "2026-12-21T00:00:00",
        plannedTimeSeconds: null,
      }),
    );
    expect(timedMultiDay).toMatchObject({
      start: { dateTime: "2026-12-18T08:00:00Z" },
      end: { dateTime: "2026-12-21T00:00:00Z" },
    });

    expect(siteEventToGoogleBody(plannedEvent({ startDateLocal: "bad" }))).toBeNull();
  });

  it("derives stable per-account owner keys and plan keys", async () => {
    const first = await googleOwnerKey("account-a");
    const again = await googleOwnerKey("account-a");
    const other = await googleOwnerKey("account-b");
    expect(first).toBe(again);
    expect(first).not.toBe(other);
    expect(first).toMatch(/^[0-9a-f]{24}$/);
    const planKey = await googlePlanKey("plan-1");
    expect(planKey).toBe(await googlePlanKey("plan-1"));
    expect(planKey).not.toBe(await googlePlanKey("plan-2"));
    expect(planKey).toMatch(/^[0-9a-f]{24}$/);
  });

  it("fingerprints training copies so edits in Google can be detected", async () => {
    const body = siteEventToGoogleBody(
      plannedEvent(),
      "Europe/Berlin",
      "owner-tag",
    );
    expect(body).not.toBeNull();
    if (!body) return;
    const digest = await googleDesiredDigest(body);
    expect(digest).toMatch(/^[0-9a-f]{24}$/);
    expect(await googleDesiredDigest({ ...body, summary: "Changed" })).not.toBe(
      digest,
    );
    expect(
      await googleDesiredDigest({
        ...body,
        extendedProperties: {
          private: { ...body.extendedProperties.private, zone2Digest: digest },
        },
      }),
    ).toBe(digest);

    const withDigest = withGoogleEventDigest(body, digest);
    expect(withDigest.extendedProperties.private.zone2Digest).toBe(digest);
    const parsed = parseGoogleTrainingEvent({ id: "g-1", ...withDigest });
    expect(parsed?.digest).toBe(digest);
    expect(parsed && (await googleCopyDigest(parsed))).toBe(digest);

    const edited = parseGoogleTrainingEvent({
      id: "g-1",
      ...withDigest,
      summary: "My own title",
    });
    expect(edited?.digest).toBe(digest);
    expect(edited && (await googleCopyDigest(edited))).not.toBe(digest);
    expect(parseGoogleTrainingEvent({ id: "g-legacy", ...body })?.digest).toBeNull();
  });

  it("selects only planned workouts and races for sync", () => {
    const selected = selectPlannedTrainingEvents([
      plannedEvent({ id: "a", category: "WORKOUT" }),
      plannedEvent({ id: "b", category: "RACE_A" }),
      plannedEvent({ id: "c", category: "NOTE" }),
      plannedEvent({ id: "d", category: "ACTIVITY" }),
    ]);
    expect(selected.map((event) => event.id)).toEqual(["a", "b"]);
  });
});

describe("Google OAuth helpers", () => {
  it("round-trips encrypted OAuth state and rejects tampering or expiry", async () => {
    const now = 1_800_000_000_000;
    const state = createGoogleOAuthState();
    expect(state).toMatch(/^[A-Za-z0-9_-]{16,}$/);
    const token = await createGoogleOAuthStateToken(
      { state, kind: "calendar", returnTo: "/settings" },
      now,
    );
    const read = await readGoogleOAuthStateToken(token, now + 5_000);
    expect(read).toMatchObject({ state, kind: "calendar", returnTo: "/settings" });
    expect(
      await readGoogleOAuthStateToken(token, now + 601_000),
    ).toBeNull();
    expect(await readGoogleOAuthStateToken(`${token}x`, now)).toBeNull();
    expect(await readGoogleOAuthStateToken("v1.bad.bad", now)).toBeNull();
  });

  it("builds separate authorize URLs with the right scope", () => {
    const tasksUrl = new URL(
      buildGoogleAuthorizeUrl({
        clientId: "cid",
        redirectUri: "https://zone2.fyi/api/google/oauth/callback",
        state: "state-1234567890abcdef",
        kind: "tasks",
      }),
    );
    expect(tasksUrl.searchParams.get("scope")).toBe(
      "https://www.googleapis.com/auth/tasks",
    );
    expect(tasksUrl.searchParams.get("access_type")).toBe("offline");
    expect(tasksUrl.searchParams.get("prompt")).toBe("consent");
    const calendarUrl = new URL(
      buildGoogleAuthorizeUrl({
        clientId: "cid",
        redirectUri: "https://zone2.fyi/api/google/oauth/callback",
        state: "state-1234567890abcdef",
        kind: "calendar",
      }),
    );
    expect(calendarUrl.searchParams.get("scope")).toBe(
      "https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.calendarlist.readonly",
    );
    expect(hasGoogleScope("https://www.googleapis.com/auth/tasks", "tasks")).toBe(
      true,
    );
    expect(
      hasGoogleScope("https://www.googleapis.com/auth/tasks", "calendar"),
    ).toBe(false);
    expect(
      hasGoogleScope("https://www.googleapis.com/auth/calendar.events", "calendar"),
    ).toBe(false);
    expect(
      hasGoogleScope(
        "https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.calendarlist.readonly",
        "calendar",
      ),
    ).toBe(true);
    expect(hasGoogleScope(null, "tasks")).toBe(false);
  });

  it("resolves callback URLs only at the Google callback path", () => {
    const config = { clientId: "id", clientSecret: "secret-12345678", redirectUri: null };
    const resolved = resolveGoogleRedirectUri(
      new Request("https://zone2.fyi/api/google/oauth/start"),
      config,
    );
    expect(resolved).toBe(`https://zone2.fyi${GOOGLE_OAUTH_CALLBACK_PATH}`);
    expect(
      resolveGoogleRedirectUri(new Request("https://zone2.fyi/api/google/oauth/start"), {
        ...config,
        redirectUri: "https://zone2.fyi/api/wrong/callback",
      }),
    ).toBeNull();
    expect(
      resolveGoogleRedirectUri(new Request("https://zone2.fyi/api/google/oauth/start"), {
        ...config,
        redirectUri: "http://example.com/api/google/oauth/callback",
      }),
    ).toBeNull();
    expect(
      resolveGoogleRedirectUri(new Request("https://zone2.fyi/api/google/oauth/start"), {
        ...config,
        redirectUri: "http://localhost:3000/api/google/oauth/callback",
      }),
    ).toBe("http://localhost:3000/api/google/oauth/callback");
  });
});

describe("Google API client", () => {
  function jsonResponse(
    status: number,
    body: unknown,
    headers: Record<string, string> = {},
  ): Response {
    return new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json", ...headers },
    });
  }

  it("lists task lists, paginates tasks, and skips completed items", async () => {
    const urls: string[] = [];
    const fetchImpl = (async (input: RequestInfo | URL) => {
      const url = String(input);
      urls.push(url);
      if (url.includes("/users/@me/lists")) {
        return jsonResponse(200, { items: [{ id: "list-1" }] });
      }
      if (url.includes("pageToken=p2")) {
        return jsonResponse(200, {
          items: [
            {
              id: "t2",
              title: "Second",
              due: "2026-12-25T00:00:00.000Z",
              status: "needsAction",
            },
          ],
        });
      }
      return jsonResponse(200, {
        items: [
          {
            id: "t1",
            title: "First",
            due: "2026-12-24T00:00:00.000Z",
            status: "needsAction",
          },
          { id: "t3", title: "Done", status: "completed" },
        ],
        nextPageToken: "p2",
      });
    }) as typeof fetch;
    const tasks = await listGoogleTasks("token", { fetchImpl });
    expect(tasks.map((task) => task.id)).toEqual(["t1", "t2"]);
    expect(tasks[0]?.dueDate).toBe("2026-12-24");
    expect(urls.some((url) => url.includes("pageToken=p2"))).toBe(true);
  });

  it("classifies Google 403 errors by reason", async () => {
    const call = (body: unknown, status = 403, headers?: Record<string, string>) =>
      listGoogleTasks("token", {
        fetchImpl: (async () => jsonResponse(status, body, headers)) as typeof fetch,
      });

    await expect(
      call({
        error: {
          status: "RESOURCE_EXHAUSTED",
          errors: [{ reason: "rateLimitExceeded" }],
          message: "Rate Limit Exceeded",
        },
      }),
    ).rejects.toMatchObject({ kind: "rate_limited" });

    const missingScope = await call({
      error: {
        status: "PERMISSION_DENIED",
        errors: [{ reason: "insufficientPermissions" }],
        message: "Request had insufficient authentication scopes.",
      },
    }).catch((error: unknown) => error);
    expect(missingScope).toMatchObject({ kind: "insufficient_scope" });
    expect(googleProxyFailure(missingScope)).toMatchObject({
      status: 401,
      code: "reauth_required",
    });
    expect(
      googleProxyFailure(
        await call({
          error: {
            status: "RESOURCE_EXHAUSTED",
            errors: [{ reason: "rateLimitExceeded" }],
          },
        }).catch((error: unknown) => error),
      ),
    ).toMatchObject({ status: 429, code: "rate_limited" });

    const disabled = await call({
      error: {
        status: "PERMISSION_DENIED",
        errors: [{ reason: "accessNotConfigured" }],
        message:
          "Google Tasks API has not been used in project 123 before or it is disabled.",
      },
    }).catch((error: unknown) => error);
    expect(disabled).toMatchObject({ kind: "api_disabled" });
    expect(googleProxyFailure(disabled)).toMatchObject({
      status: 503,
      code: "api_disabled",
    });

    const forbidden = await call({ error: { message: "Forbidden" } }).catch(
      (error: unknown) => error,
    );
    expect(forbidden).toMatchObject({ kind: "forbidden" });
    expect(googleProxyFailure(forbidden)).toMatchObject({
      status: 401,
      code: "reauth_required",
    });
  });

  it("uses the chosen task list for reads, creates, edits, and deletes", async () => {
    const requests: { method: string; url: string; body: Record<string, unknown> | null }[] = [];
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      const body =
        typeof init?.body === "string"
          ? (JSON.parse(init.body) as Record<string, unknown>)
          : null;
      requests.push({ method, url, body });
      if (url.includes("/users/@me/lists")) {
        return jsonResponse(200, {
          items: [
            { id: "list-1", title: "Work" },
            { id: "list-2", title: "Personal" },
          ],
        });
      }
      if (method === "GET") {
        return jsonResponse(200, {
          items: [
            {
              id: "t1",
              title: "Chosen",
              due: "2026-12-24T00:00:00.000Z",
              status: "needsAction",
            },
          ],
        });
      }
      if (method === "DELETE") return new Response(null, { status: 204 });
      return jsonResponse(200, {
        id: "task-9",
        title: body?.title ?? "Chosen",
        due: body?.due ?? "2026-12-24T00:00:00.000Z",
        notes: body?.notes ?? null,
        status: body?.status ?? "needsAction",
      });
    }) as typeof fetch;

    const lists = await listGoogleTaskLists("token", { fetchImpl });
    expect(lists).toEqual([
      { id: "list-1", title: "Work" },
      { id: "list-2", title: "Personal" },
    ]);

    const tasks = await listGoogleTasks("token", {
      fetchImpl,
      taskListId: "list-2",
    });
    expect(tasks.map((task) => task.id)).toEqual(["t1"]);
    expect(tasks[0]?.listId).toBe("list-2");
    expect(
      requests.some((request) => request.url.includes("/lists/list-1/tasks")),
    ).toBe(false);
    expect(
      requests.some((request) => request.url.includes("/lists/list-2/tasks")),
    ).toBe(true);

    const created = await createGoogleTask(
      "token",
      { title: "Buy gels", dueDate: "2026-12-24", notes: "Two packs" },
      { fetchImpl, taskListId: "list-2" },
    );
    expect(created.listId).toBe("list-2");
    expect(
      requests.some(
        (request) =>
          request.method === "POST" &&
          request.url.endsWith("/lists/list-2/tasks"),
      ),
    ).toBe(true);

    const updated = await updateGoogleTask(
      "token",
      {
        taskId: "task-9",
        listId: "list-2",
        title: "Buy bars",
        dueDate: "2026-12-25",
        notes: "",
      },
      { fetchImpl },
    );
    expect(updated.title).toBe("Buy bars");
    const patch = requests.find((request) => request.method === "PATCH");
    expect(patch?.url).toContain("/tasks/v1/lists/list-2/tasks/task-9");
    expect(patch?.body).toEqual({
      title: "Buy bars",
      due: "2026-12-25T00:00:00.000Z",
      notes: "",
    });

    const completed = await updateGoogleTask(
      "token",
      { taskId: "task-9", listId: "list-2", completed: true },
      { fetchImpl },
    );
    expect(completed.completed).toBe(true);
    expect(requests.filter((request) => request.method === "PATCH").at(-1)?.body)
      .toMatchObject({ status: "completed" });

    await deleteGoogleTask(
      "token",
      { taskId: "task-9", listId: "list-2" },
      { fetchImpl },
    );
    expect(
      requests.some(
        (request) =>
          request.method === "DELETE" &&
          request.url.includes("/tasks/v1/lists/list-2/tasks/task-9"),
      ),
    ).toBe(true);

    // A chosen list that was deleted in Google falls back to the first list.
    const fallbackTasks = await listGoogleTasks("token", {
      fetchImpl,
      taskListId: "list-gone",
    });
    expect(fallbackTasks.map((task) => task.id)).toEqual(["t1"]);
    expect(fallbackTasks[0]?.listId).toBe("list-1");
  });

  it("lists readable calendars with the primary calendar first", async () => {
    const calendars = await listGoogleCalendars("token", {
      fetchImpl: (async () =>
        jsonResponse(200, {
          items: [
            { id: "team@example.com", summary: "Team", accessRole: "writer" },
            {
              id: "me@example.com",
              summary: "Me",
              primary: true,
              accessRole: "owner",
            },
            {
              id: "busy@example.com",
              summary: "Busy",
              accessRole: "freeBusyReader",
            },
            { id: "gone@example.com", summary: "Gone", deleted: true },
          ],
        })) as typeof fetch,
    });
    expect(calendars).toEqual([
      {
        id: "me@example.com",
        name: "Me",
        primary: true,
        accessRole: "owner",
      },
      {
        id: "team@example.com",
        name: "Team",
        primary: false,
        accessRole: "writer",
      },
    ]);
  });

  it("keeps Retry-After on 429 responses and maps 401 to reauth", async () => {
    const limited = listGoogleTasks("token", {
      fetchImpl: (async () =>
        new Response("", {
          status: 429,
          headers: { "Retry-After": "7" },
        })) as typeof fetch,
    }).catch((error: unknown) => error);
    const limitedError = await limited;
    expect(limitedError).toMatchObject({ kind: "rate_limited", retryAfterMs: 7_000 });
    expect(googleProxyFailure(limitedError)).toMatchObject({
      status: 429,
      code: "rate_limited",
      retryAfterSeconds: 7,
    });

    const unauthorized = await listGoogleTasks("token", {
      fetchImpl: (async () => new Response("", { status: 401 })) as typeof fetch,
    }).catch((error: unknown) => error);
    expect(googleProxyFailure(unauthorized)).toMatchObject({
      status: 401,
      code: "reauth_required",
    });
  });
});

describe("Google sync state", () => {
  it("parses, prunes, and updates sync history safely", () => {
    const base = emptyGoogleSyncState();
    expect(parseGoogleSyncState(null)).toEqual(base);
    expect(parseGoogleSyncState({ pushed: { bad: 1 } })).toEqual(base);
    const keyA = "a".repeat(24);
    const keyB = "b".repeat(24);
    const saved = parseGoogleSyncState({
      lastSyncedAt: "2026-12-24T10:00:00.000Z",
      lastAttemptAt: "2026-12-24T10:00:00.000Z",
      lastTrigger: "background",
      lastRange: { from: "2026-12-23", to: "2027-01-23" },
      lastResult: {
        pushed: 2,
        updated: 1,
        removed: 0,
        kept: 3,
        skipped: 1,
        unchanged: 4,
      },
      lastError: null,
      lastBackgroundAt: "2026-12-24T10:00:00.000Z",
      pushed: {
        [keyA]: {
          eventId: "g-1",
          digest: "c".repeat(24),
          day: "2026-12-24",
          at: 10,
        },
        [keyB]: {
          eventId: "g-2",
          digest: "d".repeat(24),
          day: "2026-12-25",
          at: 20,
        },
        bad: {
          eventId: "g-3",
          digest: "e".repeat(24),
          day: "2026-12-24",
          at: 30,
        },
      },
      dismissed: {
        [keyA]: { digest: "f".repeat(24), day: "2026-12-24", at: 5 },
        [keyB]: { digest: "nope", day: "2026-12-24", at: 6 },
      },
    });
    expect(saved.pushed[keyA]).toMatchObject({ eventId: "g-1" });
    expect(Object.keys(saved.pushed).sort()).toEqual([keyA, keyB].sort());
    expect(saved.dismissed[keyA]).toMatchObject({ day: "2026-12-24" });
    expect(Object.keys(saved.dismissed)).toEqual([keyA]);
    expect(publicGoogleSyncStatus(saved)).toEqual({
      lastSyncedAt: "2026-12-24T10:00:00.000Z",
      lastAttemptAt: "2026-12-24T10:00:00.000Z",
      lastTrigger: "background",
      lastRange: { from: "2026-12-23", to: "2027-01-23" },
      lastResult: {
        pushed: 2,
        updated: 1,
        removed: 0,
        kept: 3,
        skipped: 1,
        unchanged: 4,
      },
      lastError: null,
    });
    const pruned = pruneGoogleSyncState(saved, 1, 0);
    expect(Object.keys(pruned.pushed)).toEqual([keyB]);
    expect(Object.keys(pruned.dismissed)).toEqual([]);

    const at = Date.parse("2026-12-25T09:00:00.000Z");
    const success = withGoogleSyncSuccess(saved, {
      at,
      trigger: "browser",
      range: { from: "2026-12-22", to: "2027-01-22" },
      result: {
        pushed: 1,
        updated: 2,
        removed: 3,
        kept: 0,
        skipped: 0,
        unchanged: 5,
      },
    });
    expect(success.lastSyncedAt).toBe("2026-12-25T09:00:00.000Z");
    expect(success.lastError).toBeNull();
    expect(success.lastBackgroundAt).toBe("2026-12-24T10:00:00.000Z");
    const failed = withGoogleSyncError(success, {
      at: at + 1_000,
      message: "Google is down.",
    });
    expect(failed.lastSyncedAt).toBe(success.lastSyncedAt);
    expect(failed.lastError).toBe("Google is down.");
    const backgroundFailure = withGoogleSyncError(success, {
      at: at + 2_000,
      message: "Background failed.",
      background: true,
    });
    expect(backgroundFailure.lastBackgroundAt).toBe(
      new Date(at + 2_000).toISOString(),
    );
    expect(backgroundFailure.lastSyncedAt).toBe(success.lastSyncedAt);
  });

  it("formats sync results for people", () => {
    expect(
      formatGoogleSyncResult({
        pushed: 2,
        updated: 1,
        removed: 0,
        kept: 0,
        skipped: 0,
        unchanged: 3,
      }),
    ).toBe("Added 2, updated 1, removed 0.");
    expect(
      formatGoogleSyncResult({
        pushed: 0,
        updated: 0,
        removed: 0,
        kept: 2,
        skipped: 1,
        unchanged: 0,
      }),
    ).toBe(
      "Added 0, updated 0, removed 0. Kept 2 copies you edited in Google Calendar. Skipped 1 copy you removed in Google Calendar.",
    );
    expect(
      formatGoogleSyncResult({
        pushed: 0,
        updated: 0,
        removed: 1,
        kept: 1,
        skipped: 0,
        unchanged: 0,
      }),
    ).toBe(
      "Added 0, updated 0, removed 1. Kept 1 copy you edited in Google Calendar.",
    );
  });
});
