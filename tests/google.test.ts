import { describe, expect, it } from "vitest";
import {
  buildGoogleAuthorizeUrl,
  GOOGLE_OAUTH_CALLBACK_PATH,
  hasGoogleScope,
  resolveGoogleRedirectUri,
} from "@/lib/google/config";
import {
  GOOGLE_TRAINING_SOURCE,
  googleBodyRange,
  googleEventMatches,
  parseGoogleCalendarEvent,
  parseGoogleTrainingEvent,
  selectPlannedTrainingEvents,
  siteEventToGoogleBody,
} from "@/lib/google/calendar";
import {
  createGoogleOAuthState,
  createGoogleOAuthStateToken,
  readGoogleOAuthStateToken,
} from "@/lib/google/oauth-state";
import {
  googleTaskCreateSchema,
  isGoogleTaskInRange,
  parseGoogleTask,
  toGoogleTaskCalendarEvent,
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
      id: "google-task:task-1",
      startDateLocal: "2026-12-24",
      category: "GOOGLE_TASK",
      name: "Buy gels",
      description: "Two packs",
      canEdit: false,
    });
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
      plannedEvent({ endDateLocal: "2026-12-24" }),
    );
    expect(allDay).toMatchObject({
      summary: "Easy zone 2",
      start: { date: "2026-12-24" },
      end: { date: "2026-12-25" },
      extendedProperties: {
        private: { zone2Source: "training", zone2EventId: "plan-1" },
      },
    });
    expect(allDay?.description).toContain("Planned with zone2.fyi");
    expect(allDay?.description).toContain("Sport: Run");
    expect(allDay?.description).toContain("Duration: 60 min");
    expect(allDay?.description).toContain("Distance: 10 km");
    expect(allDay?.description).toContain("Planned load: 45");

    const parsedAllDay = parseGoogleTrainingEvent({ id: "g-1", ...allDay });
    expect(parsedAllDay).not.toBeNull();
    expect(allDay && parsedAllDay && googleEventMatches(parsedAllDay, allDay)).toBe(
      true,
    );
    expect(allDay && googleBodyRange(allDay)).toEqual({
      startKey: "D:2026-12-24",
      endKey: "D:2026-12-25",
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
    expect(siteEventToGoogleBody(plannedEvent({ startDateLocal: "bad" }))).toBeNull();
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
      "https://www.googleapis.com/auth/calendar.events",
    );
    expect(hasGoogleScope("https://www.googleapis.com/auth/tasks", "tasks")).toBe(
      true,
    );
    expect(
      hasGoogleScope("https://www.googleapis.com/auth/tasks", "calendar"),
    ).toBe(false);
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
