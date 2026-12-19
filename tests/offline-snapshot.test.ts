import { describe, expect, it } from "vitest";
import {
  OFFLINE_SNAPSHOT_VERSION,
  buildOfflineCalendarSnapshot,
  buildOfflineFitnessSnapshot,
  parseOfflineSnapshot,
} from "@/lib/offline-snapshot";
import type {
  ActivitySummary,
  CalendarEventSummary,
} from "@/lib/intervals/types";

const TODAY = "2026-12-19";

const ACTIVITIES: ActivitySummary[] = [
  {
    id: "a1",
    name: "Morning Run",
    startDateLocal: "2026-12-18T06:30:00",
    startDate: null,
    type: "Run",
    distanceMeters: 10000,
    movingTimeSeconds: 3000,
    elevationGainMeters: null,
    averageSpeedMps: null,
    averageHeartRate: null,
    averageWatts: null,
    trainingLoad: 55,
    limited: false,
  },
  {
    id: "a2",
    name: "Old Ride",
    startDateLocal: "2026-11-01T08:00:00",
    startDate: null,
    type: "Ride",
    distanceMeters: 50000,
    movingTimeSeconds: 6000,
    elevationGainMeters: null,
    averageSpeedMps: null,
    averageHeartRate: null,
    averageWatts: null,
    trainingLoad: 90,
    limited: false,
  },
];

const EVENTS: CalendarEventSummary[] = [
  {
    id: "e1",
    startDateLocal: "2026-12-22T07:00:00",
    endDateLocal: null,
    category: "WORKOUT",
    type: "Run",
    name: "5 × 1 km intervals",
    description: null,
    plannedTimeSeconds: 1800,
    plannedDistanceMeters: 5000,
    plannedLoad: 45,
  },
  {
    id: "e2",
    startDateLocal: "2026-12-20T08:00:00",
    endDateLocal: null,
    category: "WORKOUT",
    type: "Ride",
    name: "Long ride",
    description: null,
    plannedTimeSeconds: 3600,
    plannedDistanceMeters: null,
    plannedLoad: null,
  },
  {
    id: "e3",
    startDateLocal: "2026-12-01T08:00:00",
    endDateLocal: null,
    category: "WORKOUT",
    type: "Run",
    name: "Past run",
    description: null,
    plannedTimeSeconds: 1200,
    plannedDistanceMeters: null,
    plannedLoad: null,
  },
  {
    id: "e4",
    startDateLocal: "2027-01-10T08:00:00",
    endDateLocal: null,
    category: "WORKOUT",
    type: "Swim",
    name: "Too far ahead",
    description: null,
    plannedTimeSeconds: 1200,
    plannedDistanceMeters: null,
    plannedLoad: null,
  },
];

describe("offline snapshot builders", () => {
  it("keeps near-term upcoming events and recent activities only", () => {
    const calendar = buildOfflineCalendarSnapshot({
      today: TODAY,
      activities: ACTIVITIES,
      events: EVENTS,
      unitSystem: "metric",
      savedAt: "2026-12-19T12:00:00.000Z",
    });

    expect(calendar.savedAt).toBe("2026-12-19T12:00:00.000Z");
    expect(calendar.upcoming.map((row) => row.title)).toEqual([
      "Long ride",
      "5 × 1 km intervals",
    ]);
    expect(calendar.upcoming[1]?.meta).toContain("Run");
    expect(calendar.upcoming[1]?.meta).toContain("load 45");
    expect(calendar.upcoming[1]?.meta).toContain("5.00 km");
    expect(calendar.recent.map((row) => row.title)).toEqual(["Morning Run"]);
    expect(calendar.recent[0]?.meta).toContain("Run");
    expect(calendar.recent[0]?.meta).toContain("load 55");
  });

  it("trims and cleans long text", () => {
    const calendar = buildOfflineCalendarSnapshot({
      today: TODAY,
      activities: [],
      events: [
        {
          ...EVENTS[0]!,
          name: `  ${"Very long name ".repeat(12)}  `,
        },
      ],
      unitSystem: "metric",
    });
    expect(calendar.upcoming[0]?.title.length).toBeLessThanOrEqual(80);
    expect(calendar.upcoming[0]?.title.startsWith("Very long name")).toBe(
      true,
    );
  });

  it("builds a fitness summary from PMC values", () => {
    const fitness = buildOfflineFitnessSnapshot(
      {
        date: TODAY,
        ctl: 62.34,
        atl: 70.1,
        form: -7.76,
        rampRate: 3.2,
      },
      "2026-12-19T12:00:00.000Z",
    );
    expect(fitness).toEqual({
      savedAt: "2026-12-19T12:00:00.000Z",
      date: expect.any(String),
      fitness: "62.3",
      fatigue: "70.1",
      form: "-7.8",
      rampRate: "+3.2 / wk",
    });
    expect(fitness?.date.length).toBeGreaterThan(0);
  });

  it("skips an empty fitness summary", () => {
    expect(buildOfflineFitnessSnapshot(null)).toBeNull();
    expect(
      buildOfflineFitnessSnapshot({
        date: TODAY,
        ctl: null,
        atl: null,
        form: null,
        rampRate: null,
      }),
    ).toBeNull();
  });
});

describe("parseOfflineSnapshot", () => {
  const valid = {
    version: OFFLINE_SNAPSHOT_VERSION,
    savedAt: "2026-12-19T12:00:00.000Z",
    calendar: {
      savedAt: "2026-12-19T12:00:00.000Z",
      upcoming: [{ date: "Tue, Dec 22", title: "Run", meta: "07:00" }],
      recent: [],
    },
    fitness: {
      savedAt: "2026-12-19T12:00:00.000Z",
      date: "Sat, Dec 19",
      fitness: "62.3",
      fatigue: "70.1",
      form: "-7.8",
      rampRate: "+3.2 / wk",
    },
  };

  it("accepts a valid snapshot", () => {
    expect(parseOfflineSnapshot(valid)).toEqual(valid);
  });

  it("rejects wrong versions and malformed sections", () => {
    expect(parseOfflineSnapshot({ ...valid, version: 2 })).toBeNull();
    expect(parseOfflineSnapshot(null)).toBeNull();
    expect(parseOfflineSnapshot({ ...valid, savedAt: 42 })).toBeNull();
    expect(
      parseOfflineSnapshot({
        ...valid,
        calendar: {
          ...valid.calendar,
          upcoming: [{ date: "Tue", title: "Run", meta: 5 }],
        },
      }),
    ).toBeNull();
    expect(
      parseOfflineSnapshot({
        ...valid,
        fitness: { ...valid.fitness, form: null },
      }),
    ).toBeNull();
  });
});
