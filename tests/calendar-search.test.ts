import { describe, expect, it } from "vitest";
import { searchCalendar } from "@/lib/calendar-search";
import type {
  ActivitySummary,
  CalendarEventSummary,
} from "@/lib/intervals/types";

function activity(
  id: string,
  name: string,
  date: string,
  type = "Run",
): ActivitySummary {
  return {
    id,
    name,
    startDateLocal: `${date}T07:00:00`,
    startDate: `${date}T12:00:00Z`,
    type,
    distanceMeters: 10_000,
    movingTimeSeconds: 3_000,
    elevationGainMeters: null,
    averageSpeedMps: 3.2,
    averageHeartRate: 150,
    averageWatts: null,
    trainingLoad: 50,
    limited: false,
  };
}

function event(
  id: string,
  name: string,
  date: string,
  patch: Partial<CalendarEventSummary> = {},
): CalendarEventSummary {
  return {
    id,
    name,
    startDateLocal: `${date}T07:30:00`,
    endDateLocal: null,
    category: "WORKOUT",
    type: "Ride",
    description: null,
    plannedTimeSeconds: 3600,
    plannedDistanceMeters: null,
    plannedLoad: 60,
    canEdit: true,
    ...patch,
  };
}

describe("searchCalendar", () => {
  const activities = [
    activity("a1", "Tempo Run", "2026-12-15"),
    activity("a2", "Long Ride", "2026-12-14", "Ride"),
    activity("a3", "Tempo Ride", "2026-12-18", "Ride"),
  ];
  const events = [
    event("e1", "Sweet Spot Intervals", "2026-12-17", {
      description: "Tempo blocks on the trainer",
    }),
    event("e2", "Race Day", "2026-12-20", { category: "RACE_A" }),
  ];

  it("returns nothing for an empty query", () => {
    expect(searchCalendar(activities, events, "   ")).toEqual([]);
  });

  it("ranks title matches before other matches and newer dates first", () => {
    const results = searchCalendar(activities, events, "tempo");
    expect(results.map((item) => `${item.kind}-${item.id}`)).toEqual([
      "activity-a3",
      "activity-a1",
      "event-e1",
    ]);
  });

  it("matches activities by sport and events by notes or category", () => {
    const rides = searchCalendar(activities, events, "ride");
    expect(rides.map((item) => item.id)).toEqual(["a3", "a2", "e2", "e1"]);
    expect(rides[0]).toMatchObject({
      kind: "activity",
      date: "2026-12-18",
    });

    const notes = searchCalendar(activities, events, "trainer");
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ kind: "event", id: "e1" });

    const race = searchCalendar(activities, events, "race");
    expect(race[0]).toMatchObject({ kind: "event", id: "e2" });
  });

  it("respects the result limit", () => {
    const many = Array.from({ length: 30 }, (_, index) =>
      activity(`m${index}`, `Morning Run ${index}`, "2026-12-01"),
    );
    expect(searchCalendar(many, [], "run", 5)).toHaveLength(5);
  });
});
