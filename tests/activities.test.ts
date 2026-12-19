import { describe, expect, it } from "vitest";
import {
  buildActivitiesCsv,
  describeActivityRange,
  filterActivities,
  getActivitiesExportFilename,
  getPresetRange,
  getSecondaryMetric,
  resolveActivityDateRange,
  sortActivities,
} from "@/lib/activities";
import type { ActivitySummary } from "@/lib/intervals/types";

const TODAY = "2026-12-18";

function activity(
  overrides: Partial<ActivitySummary> & { id: string },
): ActivitySummary {
  return {
    name: "Morning Run",
    startDateLocal: "2026-12-16T06:30:00",
    startDate: "2026-12-16T12:30:00Z",
    type: "Run",
    distanceMeters: 10000,
    movingTimeSeconds: 3000,
    elevationGainMeters: 80,
    averageSpeedMps: 3.2,
    averageHeartRate: 150,
    averageWatts: null,
    trainingLoad: 70,
    limited: false,
    ...overrides,
  };
}

describe("activity date range presets", () => {
  it("computes built-in ranges from today", () => {
    expect(getPresetRange("30d", TODAY)).toEqual({
      from: "2026-11-19",
      to: TODAY,
    });
    expect(getPresetRange("3m", TODAY)).toEqual({
      from: "2026-09-18",
      to: TODAY,
    });
    expect(getPresetRange("6m", TODAY)).toEqual({
      from: "2026-06-18",
      to: TODAY,
    });
    expect(getPresetRange("1y", TODAY)).toEqual({
      from: "2025-12-18",
      to: TODAY,
    });
    expect(getPresetRange("all", TODAY)).toEqual({
      from: "2000-01-01",
      to: TODAY,
    });
  });

  it("resolves custom ranges and rejects invalid or reversed ones", () => {
    expect(
      resolveActivityDateRange("custom", TODAY, "2026-12-01", "2026-12-18"),
    ).toEqual({ from: "2026-12-01", to: "2026-12-18" });
    expect(
      resolveActivityDateRange("custom", TODAY, "2026-02-30", "2026-12-18"),
    ).toBeNull();
    expect(
      resolveActivityDateRange("custom", TODAY, "2026-12-18", "2026-12-01"),
    ).toBeNull();
    expect(resolveActivityDateRange("custom", TODAY, "", "")).toBeNull();
    expect(resolveActivityDateRange("3m", TODAY, "", "")).toEqual(
      getPresetRange("3m", TODAY),
    );
    expect(
      describeActivityRange("custom", { from: "2026-12-01", to: "2026-12-18" }),
    ).toBe("2026-12-01 to 2026-12-18");
    expect(
      describeActivityRange("3m", { from: "2026-09-18", to: TODAY }),
    ).toBe("3 months");
  });
});

describe("filterActivities", () => {
  const activities = [
    activity({ id: "run-1", name: "Morning Run", type: "Run" }),
    activity({
      id: "ride-1",
      name: "Hill Ride",
      type: "GravelRide",
      startDateLocal: "2026-12-10T08:00:00",
      startDate: "2026-12-10T14:00:00Z",
    }),
    activity({
      id: "stub",
      name: "Limited activity",
      type: null,
      startDateLocal: "2026-12-05T07:00:00",
      limited: true,
      distanceMeters: null,
      movingTimeSeconds: null,
      trainingLoad: null,
    }),
    activity({
      id: "old",
      name: "Old Run",
      startDateLocal: "2026-09-01T07:00:00",
      startDate: "2026-09-01T13:00:00Z",
    }),
    activity({
      id: "undated",
      name: "Undated Run",
      startDateLocal: null,
      startDate: null,
    }),
  ];
  const base = {
    from: "2026-09-18",
    to: TODAY,
    search: "",
    sports: new Set<"run" | "ride" | "other">(),
  };

  it("keeps only activities inside the inclusive date range", () => {
    const ids = filterActivities(activities, base).map((item) => item.id);
    expect(ids).toEqual(["run-1", "ride-1", "stub"]);
  });

  it("includes both range boundaries", () => {
    const ids = filterActivities(activities, {
      ...base,
      from: "2026-12-10",
      to: "2026-12-16",
    }).map((item) => item.id);
    expect(ids).toEqual(["run-1", "ride-1"]);
  });

  it("searches names and types without case sensitivity", () => {
    expect(
      filterActivities(activities, { ...base, search: "  HILL " }).map(
        (item) => item.id,
      ),
    ).toEqual(["ride-1"]);
    expect(
      filterActivities(activities, { ...base, search: "gravel" }).map(
        (item) => item.id,
      ),
    ).toEqual(["ride-1"]);
    expect(
      filterActivities(activities, { ...base, search: "strava" }).map(
        (item) => item.id,
      ),
    ).toEqual(["stub"]);
    expect(
      filterActivities(activities, { ...base, search: "nothing" }),
    ).toEqual([]);
  });

  it("applies one or more sport filters", () => {
    expect(
      filterActivities(activities, {
        ...base,
        sports: new Set(["ride"]),
      }).map((item) => item.id),
    ).toEqual(["ride-1"]);
    expect(
      filterActivities(activities, {
        ...base,
        sports: new Set(["run", "ride"]),
      }).map((item) => item.id),
    ).toEqual(["run-1", "ride-1"]);
    expect(
      filterActivities(activities, {
        ...base,
        sports: new Set(["other"]),
      }).map((item) => item.id),
    ).toEqual(["stub"]);
  });

  it("combines date, sport, and search filters", () => {
    expect(
      filterActivities(activities, {
        ...base,
        from: "2026-12-01",
        to: "2026-12-12",
        search: "ride",
        sports: new Set(["ride"]),
      }).map((item) => item.id),
    ).toEqual(["ride-1"]);
  });
});

describe("sortActivities", () => {
  const activities = [
    activity({
      id: "a",
      name: "A",
      startDateLocal: "2026-12-14T07:00:00",
      distanceMeters: 5000,
      movingTimeSeconds: 3600,
      trainingLoad: 80,
    }),
    activity({
      id: "b",
      name: "B",
      startDateLocal: "2026-12-16T07:00:00",
      distanceMeters: 20000,
      movingTimeSeconds: 3000,
      trainingLoad: null,
    }),
    activity({
      id: "c",
      name: "C",
      startDateLocal: "2026-12-15T07:00:00",
      distanceMeters: null,
      movingTimeSeconds: 1800,
      trainingLoad: 120,
    }),
  ];

  it("sorts by date in either direction", () => {
    expect(sortActivities(activities, "date-desc").map((a) => a.id)).toEqual([
      "b",
      "c",
      "a",
    ]);
    expect(sortActivities(activities, "date-asc").map((a) => a.id)).toEqual([
      "a",
      "c",
      "b",
    ]);
  });

  it("sorts by distance, duration, and load, putting missing values last", () => {
    expect(
      sortActivities(activities, "distance-desc").map((a) => a.id),
    ).toEqual(["b", "a", "c"]);
    expect(
      sortActivities(activities, "duration-desc").map((a) => a.id),
    ).toEqual(["a", "b", "c"]);
    expect(sortActivities(activities, "load-desc").map((a) => a.id)).toEqual([
      "c",
      "a",
      "b",
    ]);
  });

  it("breaks ties by newest first and never mutates the input", () => {
    const tied = [
      activity({ id: "older", startDateLocal: "2026-12-10T07:00:00", trainingLoad: 50 }),
      activity({ id: "newer", startDateLocal: "2026-12-12T07:00:00", trainingLoad: 50 }),
    ];
    expect(sortActivities(tied, "load-desc").map((a) => a.id)).toEqual([
      "newer",
      "older",
    ]);
    expect(tied.map((a) => a.id)).toEqual(["older", "newer"]);
  });
});

describe("getSecondaryMetric", () => {
  it("uses pace for runs and walks", () => {
    const run = activity({ id: "run", averageSpeedMps: 3.2 });
    expect(getSecondaryMetric(run, "metric")).toEqual({
      label: "Pace",
      value: "5:13 /km",
    });
    expect(getSecondaryMetric(run, "imperial")).toEqual({
      label: "Pace",
      value: "8:23 /mi",
    });
  });

  it("uses swim pace per 100 metres", () => {
    const swim = activity({
      id: "swim",
      type: "Swim",
      averageSpeedMps: 1.25,
    });
    expect(getSecondaryMetric(swim, "metric")).toEqual({
      label: "Pace",
      value: "1:20 /100m",
    });
    expect(getSecondaryMetric(swim, "imperial")).toEqual({
      label: "Pace",
      value: "1:13 /100yd",
    });
  });

  it("prefers power for rides, then speed when power is missing", () => {
    const powered = activity({
      id: "ride",
      type: "Ride",
      averageWatts: 220,
      averageSpeedMps: 8,
    });
    expect(getSecondaryMetric(powered, "metric")).toEqual({
      label: "Power",
      value: "220 W",
    });

    const unpowered = activity({
      id: "ride2",
      type: "Ride",
      averageWatts: null,
      averageSpeedMps: 8.333_333,
    });
    expect(getSecondaryMetric(unpowered, "metric")).toEqual({
      label: "Speed",
      value: "30.0 km/h",
    });
  });

  it("returns null when there is no speed or power", () => {
    const strength = activity({
      id: "lift",
      type: "WeightTraining",
      averageSpeedMps: null,
      averageWatts: null,
    });
    expect(getSecondaryMetric(strength, "metric")).toBeNull();
  });
});

describe("activity CSV export", () => {
  it("builds a header row and one row per activity", () => {
    const csv = buildActivitiesCsv([
      activity({ id: "run-1", name: "Morning Run", type: "Run" }),
      activity({
        id: "stub",
        name: "Strava session",
        type: null,
        limited: true,
        distanceMeters: null,
        movingTimeSeconds: null,
        trainingLoad: null,
      }),
    ]);
    const lines = csv.trimEnd().split("\r\n");
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe(
      "Activity ID,Date,Start time,Name,Sport,Type,Distance (m),Moving time (s),Elevation gain (m),Average speed (m/s),Average heart rate (bpm),Average power (W),Training load,Limited",
    );
    expect(lines[1]).toBe(
      "run-1,2026-12-16,06:30:00,Morning Run,Run,Run,10000,3000,80,3.2,150,,70,no",
    );
    expect(lines[2]).toBe(
      "stub,2026-12-16,06:30:00,Strava session,Strava,,,,80,3.2,150,,,yes",
    );
    expect(csv.endsWith("\r\n")).toBe(true);
  });

  it("quotes cells with commas or quotes and guards against formulas", () => {
    const csv = buildActivitiesCsv([
      activity({ id: "quote", name: 'Morning, "Easy" Run' }),
      activity({ id: "formula", name: "=SUM(A1:A2)" }),
    ]);
    const lines = csv.trimEnd().split("\r\n");
    expect(lines[1]).toContain('"Morning, ""Easy"" Run"');
    expect(lines[2]).toContain(",'=SUM(A1:A2),");
  });

  it("returns only the header for an empty list and names files by range", () => {
    expect(buildActivitiesCsv([]).trimEnd()).toBe(
      "Activity ID,Date,Start time,Name,Sport,Type,Distance (m),Moving time (s),Elevation gain (m),Average speed (m/s),Average heart rate (bpm),Average power (W),Training load,Limited",
    );
    expect(
      getActivitiesExportFilename({ from: "2026-12-01", to: "2026-12-18" }),
    ).toBe("splitline-activities-2026-12-01-to-2026-12-18.csv");
  });
});
