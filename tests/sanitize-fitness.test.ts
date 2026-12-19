import { describe, expect, it } from "vitest";
import {
  toPublicActivityZoneSummaries,
  toPublicWellnessList,
} from "@/lib/intervals/sanitize";

describe("toPublicWellnessList", () => {
  it("returns null for non-arrays and an empty list for an empty array", () => {
    expect(toPublicWellnessList(null)).toBeNull();
    expect(toPublicWellnessList({ wellness: [] })).toBeNull();
    expect(toPublicWellnessList("nope")).toBeNull();
    expect(toPublicWellnessList([])).toEqual([]);
  });

  it("sorts by date, keeps the last duplicate, and drops empty or invalid records", () => {
    const list = toPublicWellnessList([
      {
        id: "2026-12-18",
        restingHR: 48,
        ctl: 62.4,
        atl: 58.1,
        rampRate: 2.4,
        hrv: 72,
        sleepSecs: 27000,
        sleepScore: 84,
        steps: 8412,
        weight: 72.5,
        readiness: 78,
        comments: "private note",
        email: "runner@example.com",
        icu_api_key: "wellness-secret",
      },
      { id: "2026-12-16", hrv: 65 },
      { id: "2026-12-17", restingHR: 49 },
      { id: "2026-12-17", restingHR: 50 },
      { id: "2026-12-15", restingHR: null, hrv: null },
      { id: "not-a-date", hrv: 60 },
      null,
    ]);

    expect(list?.map((record) => record.date)).toEqual([
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
    ]);
    expect(list?.[1]?.restingHeartRate).toBe(50);
    expect(list?.[2]).toEqual({
      date: "2026-12-18",
      restingHeartRate: 48,
      hrv: 72,
      sleepSeconds: 27000,
      sleepScore: 84,
      steps: 8412,
      weightKg: 72.5,
      ctl: 62.4,
      atl: 58.1,
      rampRate: 2.4,
      readiness: 78,
    });
    const serialized = JSON.stringify(list);
    expect(serialized).not.toContain("private note");
    expect(serialized).not.toContain("runner@example.com");
    expect(serialized).not.toContain("wellness-secret");
    expect(serialized).not.toContain("comments");
  });
});

describe("toPublicActivityZoneSummaries", () => {
  const rawRide = {
    id: "a1",
    start_date_local: "2026-12-18T06:30:00",
    start_date: "2026-12-18T11:30:00Z",
    type: "Ride",
    source: "GARMIN_CONNECT",
    icu_api_key: "activity-secret",
    email: "runner@example.com",
    external_id: "ext-1",
    icu_hr_zones: [140, 160, 999],
    icu_hr_zone_times: [600, 1800, 300],
    icu_zone_times: [
      { id: "Z1", secs: 300 },
      { id: "Z2", secs: 1200 },
      { id: "Z3", secs: 600 },
      { id: "SS", secs: 999 },
    ],
    icu_power_zones: [55, 75, 90, 105, 120, 150, 999],
    icu_ftp: 250,
  };

  it("returns null for non-arrays and drops entries without zone data", () => {
    expect(toPublicActivityZoneSummaries(null)).toBeNull();
    expect(toPublicActivityZoneSummaries({ activities: [] })).toBeNull();
    expect(
      toPublicActivityZoneSummaries([
        {
          id: "16639341172",
          start_date_local: "2026-12-03T15:43:42",
          source: "STRAVA",
          _note: "STRAVA activities are not available via the API",
        },
        { id: "no-date", icu_hr_zones: [140], icu_hr_zone_times: [60] },
        { id: "no-zones", start_date_local: "2026-12-04T07:00:00" },
        null,
      ]),
    ).toEqual([]);
  });

  it("builds allowlisted zone summaries and strips private fields", () => {
    const summaries = toPublicActivityZoneSummaries([
      rawRide,
      {
        id: "a2",
        start_date_local: "2026-12-10T07:00:00",
        type: "Run",
        threshold_pace: 3.5,
        pace_zones: [80, 90, 95, 105, 115, 999],
        pace_zone_times: [100, 200, 300, 400, 500, 600],
        gap_zone_times: [10, 20, 30, 40, 50, 60],
        use_gap_zone_times: true,
      },
    ]);

    expect(summaries).toHaveLength(2);
    expect(summaries!.map((item) => item.id)).toEqual(["a2", "a1"]);
    expect(Object.keys(summaries![1]!).sort()).toEqual([
      "date",
      "id",
      "type",
      "zoneSets",
    ]);
    const ride = summaries!.find((item) => item.id === "a1")!;
    expect(ride).toMatchObject({
      id: "a1",
      date: "2026-12-18",
      type: "Ride",
    });
    const rideSets = ride.zoneSets;
    expect(rideSets.map((set) => set.kind)).toEqual(["heartRate", "power"]);
    expect(rideSets[0]).toMatchObject({
      kind: "heartRate",
      totalSeconds: 2700,
      buckets: [
        { zone: 1, seconds: 600, lower: null, upper: 140 },
        { zone: 2, seconds: 1800, lower: 141, upper: 160 },
        { zone: 3, seconds: 300, lower: 161, upper: 999 },
      ],
    });
    expect(rideSets[1]).toMatchObject({
      kind: "power",
      totalSeconds: 2100,
      buckets: [
        { zone: 1, seconds: 300, lower: null, upper: 138 },
        { zone: 2, seconds: 1200, lower: 138, upper: 188 },
        { zone: 3, seconds: 600, lower: 188, upper: 225 },
      ],
    });

    const run = summaries!.find((item) => item.id === "a2")!;
    const runSets = run.zoneSets;
    expect(runSets).toHaveLength(1);
    expect(runSets[0]).toMatchObject({
      kind: "pace",
      totalSeconds: 210,
      basis: "gap",
    });
    expect(runSets[0]!.buckets).toHaveLength(6);

    const serialized = JSON.stringify(summaries);
    expect(serialized).not.toContain("activity-secret");
    expect(serialized).not.toContain("runner@example.com");
    expect(serialized).not.toContain("ext-1");
    expect(serialized).not.toContain("icu_api_key");
    expect(serialized).not.toContain("GARMIN_CONNECT");
  });

  it("sorts summaries by date and id", () => {
    const summaries = toPublicActivityZoneSummaries([
      { ...rawRide, id: "b", start_date_local: "2026-12-18T08:00:00" },
      { ...rawRide, id: "a", start_date_local: "2026-12-18T06:00:00" },
      { ...rawRide, id: "c", start_date_local: "2026-12-01T06:00:00" },
    ]);
    expect(summaries?.map((item) => item.id)).toEqual(["c", "a", "b"]);
  });
});
