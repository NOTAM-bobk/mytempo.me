import { describe, expect, it } from "vitest";
import {
  toPublicAthleteCurves,
  toPublicSportSettings,
} from "@/lib/intervals/sanitize";

describe("toPublicSportSettings", () => {
  it("returns null for non-arrays and drops groups with no zones", () => {
    expect(toPublicSportSettings(null)).toBeNull();
    expect(toPublicSportSettings({ sportSettings: [] })).toBeNull();
    expect(toPublicSportSettings([])).toEqual([]);
    expect(
      toPublicSportSettings([
        { id: 9, types: ["WeightTraining"], hr_zones: null, power_zones: null },
        { id: 10, types: ["Ride"], hr_zones: [], power_zones: [] },
        null,
      ]),
    ).toEqual([]);
  });

  it("builds sorted, allowlisted zone groups and strips private fields", () => {
    const groups = toPublicSportSettings([
      {
        id: 4,
        types: [],
        other: true,
        hr_zones: [120, 140, 999],
        hr_zone_names: ["Easy", "Steady", "Max"],
        icu_api_key: "sport-secret",
        athlete_id: "i12345",
        email: "runner@example.com",
        custom: "private-custom",
      },
      {
        id: 2,
        types: ["Run", "TrailRun"],
        other: false,
        ftp: null,
        lthr: 172,
        max_hr: 190,
        threshold_pace: 3.5714,
        pace_units: "MINS_KM",
        hr_zones: [145, 158, 168, 176, 999],
        power_zones: null,
        pace_zones: [80, 90, 100, 999],
        pace_zone_names: ["Easy", "Steady", "Threshold", "Sprint"],
        icu_api_key: "nested-sport-secret",
      },
      {
        id: 1,
        types: ["Ride", "VirtualRide", "GravelRide", "MountainBikeRide"],
        other: false,
        ftp: 260,
        indoor_ftp: 250,
        max_hr: 190,
        hr_zones: [142, 155, 165, 174, 999],
        hr_zone_names: ["Z1", "Z2", "Z3", "Z4", "Z5"],
        power_zones: [55, 75, 90, 105, 120, 150, 999],
        power_zone_names: ["Z1", "Z2", "Z3", "Z4", "Z5", "Z6", "Z7"],
        icu_api_key: "sport-secret",
      },
    ]);

    expect(groups).not.toBeNull();
    expect(groups?.map((group) => group.label)).toEqual([
      "Ride +3 more",
      "Run & TrailRun",
      "Other",
    ]);
    expect(groups?.map((group) => group.other)).toEqual([false, false, true]);

    const ride = groups?.[0];
    expect(ride).toMatchObject({
      id: "1",
      types: ["Ride", "VirtualRide", "GravelRide", "MountainBikeRide"],
      ftpWatts: 260,
      indoorFtpWatts: 250,
      lthr: null,
      maxHeartRate: 190,
      thresholdPaceMps: null,
    });
    expect(ride?.heartRateZones).toEqual([
      { zone: 1, name: "Z1", lower: null, upper: 142 },
      { zone: 2, name: "Z2", lower: 143, upper: 155 },
      { zone: 3, name: "Z3", lower: 156, upper: 165 },
      { zone: 4, name: "Z4", lower: 166, upper: 174 },
      { zone: 5, name: "Z5", lower: 175, upper: null },
    ]);
    expect(ride?.powerZones[0]).toEqual({
      zone: 1,
      name: "Z1",
      lower: null,
      upper: 55,
    });
    expect(ride?.powerZones[6]).toEqual({
      zone: 7,
      name: "Z7",
      lower: 150,
      upper: null,
    });

    const run = groups?.[1];
    expect(run).toMatchObject({
      thresholdPaceMps: 3.5714,
      ftpWatts: null,
      indoorFtpWatts: null,
    });
    expect(run?.paceZones).toEqual([
      { zone: 1, name: "Easy", lower: null, upper: 80 },
      { zone: 2, name: "Steady", lower: 80, upper: 90 },
      { zone: 3, name: "Threshold", lower: 90, upper: 100 },
      { zone: 4, name: "Sprint", lower: 100, upper: null },
    ]);
    expect(run?.heartRateZones[4]).toEqual({
      zone: 5,
      name: null,
      lower: 177,
      upper: null,
    });

    expect(groups?.[2]).toMatchObject({
      id: "4",
      label: "Other",
      other: true,
    });
    expect(groups?.[2]?.heartRateZones).toEqual([
      { zone: 1, name: "Easy", lower: null, upper: 120 },
      { zone: 2, name: "Steady", lower: 121, upper: 140 },
      { zone: 3, name: "Max", lower: 141, upper: null },
    ]);

    const serialized = JSON.stringify(groups);
    expect(serialized).not.toContain("sport-secret");
    expect(serialized).not.toContain("runner@example.com");
    expect(serialized).not.toContain("private-custom");
    expect(serialized).not.toContain("icu_api_key");
  });

  it("drops malformed zone arrays and non-positive thresholds", () => {
    const groups = toPublicSportSettings([
      {
        id: 1,
        types: ["Ride"],
        ftp: -10,
        max_hr: 0,
        hr_zones: [150, 140, 999],
        power_zones: [55, 55, 999],
        pace_zones: [-5, 90],
      },
      {
        id: 2,
        types: ["Run"],
        threshold_pace: 3.5,
        pace_zones: [80, 90, 999],
        hr_zones: [140, 140],
      },
    ]);
    expect(groups).toHaveLength(1);
    expect(groups?.[0]).toMatchObject({
      id: "2",
      ftpWatts: null,
      maxHeartRate: null,
      paceZones: [
        { zone: 1, name: null, lower: null, upper: 80 },
        { zone: 2, name: null, lower: 80, upper: 90 },
        { zone: 3, name: null, lower: 90, upper: null },
      ],
    });
    expect(groups?.[0]?.heartRateZones).toEqual([]);
  });
});

describe("toPublicAthleteCurves", () => {
  it("returns null for malformed payloads and empty list for no curves", () => {
    expect(toPublicAthleteCurves(null, "power")).toBeNull();
    expect(toPublicAthleteCurves({}, "power")).toBeNull();
    expect(toPublicAthleteCurves({ list: "nope" }, "power")).toBeNull();
    expect(toPublicAthleteCurves({ list: [] }, "power")).toEqual([]);
  });

  it("allowlists power curves, sorts points, drops invalid points and extra data", () => {
    const curves = toPublicAthleteCurves(
      {
        list: [
          {
            id: "r.2026-09-20.2026-12-18",
            label: "Last 90 days",
            start_date_local: "2026-09-20T00:00:00",
            end_date_local: "2026-12-18T23:59:59",
            days: 90,
            moving_time: 36000,
            training_load: 2500,
            secs: [300, 0, 60, -5, 1200],
            values: [320, 500, 420, 400, null],
            activity_id: ["a2", "bad", "a1", "a3"],
            icu_api_key: "curve-secret",
            filters: { private: true },
            model: "private-model",
            ranks: [1, 2, 3],
          },
          {
            id: "empty",
            secs: [0],
            values: [0],
          },
          {
            id: "mismatched",
            secs: "nope",
            values: [1],
          },
        ],
        activities: { a1: { email: "runner@example.com" } },
        meta: { secret: "top-secret" },
      },
      "power",
    );

    expect(curves).toHaveLength(1);
    expect(curves?.[0]).toEqual({
      id: "r.2026-09-20.2026-12-18",
      label: "Last 90 days",
      startDateLocal: "2026-09-20T00:00:00",
      endDateLocal: "2026-12-18T23:59:59",
      days: 90,
      movingTimeSeconds: 36000,
      trainingLoad: 2500,
      points: [
        { x: 60, y: 420, activityId: "a1" },
        { x: 300, y: 320, activityId: "a2" },
      ],
    });

    const serialized = JSON.stringify(curves);
    expect(serialized).not.toContain("curve-secret");
    expect(serialized).not.toContain("private-model");
    expect(serialized).not.toContain("top-secret");
    expect(serialized).not.toContain("runner@example.com");
    expect(serialized).not.toContain("filters");
  });

  it("reads pace distance, supports missing activity ids, and caps points", () => {
    const distance = Array.from({ length: 1200 }, (_, index) => (index + 1) * 100);
    const values = distance.map((meters) => Math.round(meters * 0.27));
    const curves = toPublicAthleteCurves(
      {
        list: [
          {
            id: "r.2026-01-01.2026-12-18",
            distance,
            values,
          },
          {
            id: "small",
            distance: [5000, 10000],
            values: [1350, 2810],
          },
        ],
      },
      "pace",
    );
    expect(curves).toHaveLength(2);
    expect(curves?.[0]?.id).toBe("r.2026-01-01.2026-12-18");
    expect(curves?.[0]?.label).toBe("r.2026-01-01.2026-12-18");
    expect(curves?.[0]?.points).toHaveLength(1000);
    expect(curves?.[0]?.points[0]).toEqual({
      x: 100,
      y: 27,
      activityId: null,
    });
    expect(curves?.[0]?.points[curves[0].points.length - 1]).toEqual({
      x: 120000,
      y: 32400,
      activityId: null,
    });
    expect(curves?.[1]?.points).toEqual([
      { x: 5000, y: 1350, activityId: null },
      { x: 10000, y: 2810, activityId: null },
    ]);
  });

  it("caps the number of curves returned", () => {
    const list = Array.from({ length: 20 }, (_, index) => ({
      id: `curve-${index}`,
      secs: [60],
      values: [400 + index],
    }));
    const curves = toPublicAthleteCurves({ list }, "power");
    expect(curves).toHaveLength(12);
    expect(curves?.[11]?.id).toBe("curve-11");
  });
});
