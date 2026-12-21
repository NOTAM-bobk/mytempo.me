import { describe, expect, it } from "vitest";
import type {
  ActivitySummary,
  CalendarEventSummary,
} from "@/lib/intervals/types";
import {
  collectNotifications,
  NOTIFICATION_SEEN_TTL_MS,
  parseNotifiedMap,
  REMINDER_WINDOW_MINUTES,
  serializeNotifiedMap,
} from "@/lib/notifications";

const TODAY = "2026-12-20";
const NOW = new Date("2026-12-20T09:00:00");
const preferences = {
  notifyActivities: true,
  notifyPlanned: true,
  notifyReminders: true,
  notifyNotes: true,
};

function activity(
  overrides: Partial<ActivitySummary> & { id: string },
): ActivitySummary {
  return {
    name: "Morning run",
    startDateLocal: "2026-12-20T07:00:00",
    startDate: "2026-12-20T12:00:00Z",
    type: "Run",
    distanceMeters: 10_000,
    movingTimeSeconds: 3_000,
    elevationGainMeters: 50,
    averageSpeedMps: 3.3,
    averageHeartRate: 150,
    averageWatts: null,
    trainingLoad: 60,
    limited: false,
    ...overrides,
  };
}

function event(
  overrides: Partial<CalendarEventSummary> & { id: string },
): CalendarEventSummary {
  return {
    startDateLocal: "2026-12-20T09:45:00",
    endDateLocal: null,
    category: "WORKOUT",
    type: "Run",
    name: "Intervals",
    description: null,
    plannedTimeSeconds: 3_600,
    plannedDistanceMeters: null,
    plannedLoad: 80,
    ...overrides,
  };
}

describe("notifications", () => {
  it("seeds seen markers on the first run without sending old items", () => {
    const first = collectNotifications({
      todayKey: TODAY,
      now: NOW,
      activities: [activity({ id: "a1" })],
      events: [event({ id: "e1" })],
      unitSystem: "metric",
      preferences,
      seen: {},
      baseline: true,
    });
    expect(first.notifications).toEqual([]);
    expect(first.changed).toBe(true);
    expect(first.seen["activity:a1"]).toBe(NOW.getTime());
    expect(first.seen[`planned:e1:${TODAY}`]).toBe(NOW.getTime());

    const second = collectNotifications({
      todayKey: TODAY,
      now: NOW,
      activities: [activity({ id: "a1" })],
      events: [event({ id: "e1" })],
      unitSystem: "metric",
      preferences,
      seen: first.seen,
      baseline: false,
    });
    expect(second.notifications).toEqual([]);
    expect(second.changed).toBe(false);
  });

  it("notifies once for a new activity from today or yesterday", () => {
    const result = collectNotifications({
      todayKey: TODAY,
      now: NOW,
      activities: [
        activity({ id: "new" }),
        activity({ id: "old", startDateLocal: "2026-12-10T07:00:00" }),
      ],
      events: [],
      unitSystem: "metric",
      preferences,
      seen: {},
      baseline: false,
    });
    expect(result.notifications).toHaveLength(1);
    expect(result.notifications[0]).toMatchObject({
      kind: "activity",
      title: "New activity: Morning run",
      url: "/activities/new",
    });
    expect(result.notifications[0]!.body).toContain("10 km");
    expect(result.seen["activity:new"]).toBeDefined();
    expect(result.seen["activity:old"]).toBeDefined();

    const again = collectNotifications({
      todayKey: TODAY,
      now: NOW,
      activities: [activity({ id: "new" })],
      events: [],
      unitSystem: "metric",
      preferences,
      seen: result.seen,
      baseline: false,
    });
    expect(again.notifications).toEqual([]);
  });

  it("notifies for planned sessions, notes, and reminders once", () => {
    const result = collectNotifications({
      todayKey: TODAY,
      now: NOW,
      activities: [],
      events: [
        event({ id: "e1" }),
        event({
          id: "note1",
          category: "NOTE",
          type: null,
          name: "Travel week",
          description: "Pack spikes",
          startDateLocal: "2026-12-19",
          endDateLocal: "2026-12-22",
          plannedTimeSeconds: null,
          plannedLoad: null,
        }),
        event({
          id: "later",
          name: "Afternoon ride",
          type: "Ride",
          startDateLocal: "2026-12-20T15:00:00",
        }),
        event({
          id: "tomorrow",
          name: "Easy run",
          startDateLocal: "2026-12-21T07:00:00",
        }),
      ],
      unitSystem: "metric",
      preferences,
      seen: {},
      baseline: false,
    });
    const kinds = result.notifications.map(
      (item) => `${item.kind}:${item.title}`,
    );
    expect(kinds).toEqual([
      "planned:Planned today: Intervals",
      "reminder:Starting soon: Intervals",
      "note:Note: Travel week",
      "planned:Planned today: Afternoon ride",
    ]);
    const reminder = result.notifications.find(
      (item) => item.kind === "reminder",
    )!;
    expect(reminder.body).toBe("Starts at 9:45 AM.");

    const again = collectNotifications({
      todayKey: TODAY,
      now: NOW,
      activities: [],
      events: [event({ id: "e1" })],
      unitSystem: "metric",
      preferences,
      seen: result.seen,
      baseline: false,
    });
    expect(again.notifications).toEqual([]);
    expect(again.changed).toBe(false);
  });

  it("respects each notification type switch", () => {
    const result = collectNotifications({
      todayKey: TODAY,
      now: NOW,
      activities: [activity({ id: "new" })],
      events: [event({ id: "e1" })],
      unitSystem: "metric",
      preferences: {
        notifyActivities: false,
        notifyPlanned: false,
        notifyReminders: true,
        notifyNotes: false,
      },
      seen: {},
      baseline: false,
    });
    expect(result.notifications.map((item) => item.kind)).toEqual([
      "reminder",
    ]);
  });

  it(`only sends reminders within ${REMINDER_WINDOW_MINUTES} minutes`, () => {
    const far = event({
      id: "far",
      startDateLocal: "2026-12-20T10:30:00",
    });
    const result = collectNotifications({
      todayKey: TODAY,
      now: NOW,
      activities: [],
      events: [far],
      unitSystem: "metric",
      preferences: { ...preferences, notifyPlanned: false },
      seen: {},
      baseline: false,
    });
    expect(result.notifications).toEqual([]);
  });

  it("drops bad and expired seen markers", () => {
    const nowMs = 10_000_000_000;
    expect(
      parseNotifiedMap(
        JSON.stringify({
          keep: nowMs - 1_000,
          expired: nowMs - NOTIFICATION_SEEN_TTL_MS - 1,
          future: nowMs + 48 * 60 * 60 * 1_000,
          bad: "yes",
        }),
        nowMs,
      ),
    ).toEqual({ keep: nowMs - 1_000 });
    expect(parseNotifiedMap("not json", nowMs)).toEqual({});
    expect(parseNotifiedMap(serializeNotifiedMap({ a: 1 }), 2)).toEqual({
      a: 1,
    });
  });
});
