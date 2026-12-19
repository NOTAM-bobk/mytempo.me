import { describe, expect, it } from "vitest";
import { MIN_DATE_KEY } from "@/lib/date-keys";
import type { ActivitySummary, WellnessDay } from "@/lib/intervals/types";
import {
  buildFitnessProgression,
  buildSportProgressions,
  formatSportPerformance,
  formatSportPerformanceTick,
  formatSportVolume,
} from "@/lib/progression";

function wellness(
  date: string,
  patch: Partial<WellnessDay> = {},
): WellnessDay {
  return {
    date,
    restingHeartRate: null,
    hrv: null,
    sleepSeconds: null,
    sleepScore: null,
    steps: null,
    weightKg: null,
    ctl: null,
    atl: null,
    rampRate: null,
    readiness: null,
    ...patch,
  };
}

function activity(
  id: string,
  date: string,
  patch: Partial<ActivitySummary> = {},
): ActivitySummary {
  return {
    id,
    name: "Run",
    startDateLocal: `${date}T07:00:00`,
    startDate: `${date}T12:00:00Z`,
    type: "Run",
    distanceMeters: 10_000,
    movingTimeSeconds: 3_000,
    elevationGainMeters: null,
    averageSpeedMps: null,
    averageHeartRate: 150,
    averageWatts: null,
    trainingLoad: 50,
    limited: false,
    ...patch,
  };
}

describe("buildFitnessProgression", () => {
  it("groups weekly load and averages CTL with a trailing trend", () => {
    const wellnessRecords = [
      wellness("2026-12-08", { ctl: 40 }),
      wellness("2026-12-10", { ctl: 44 }),
      wellness("2026-12-15", { ctl: 50 }),
      wellness("2026-12-16", { ctl: 52 }),
      wellness("2026-11-01", { ctl: 20 }),
    ];
    const activities = [
      activity("run-1", "2026-12-08", { trainingLoad: 60 }),
      activity("ride-1", "2026-12-09", { type: "Ride", trainingLoad: 40 }),
      activity("limited", "2026-12-09", { trainingLoad: 500, limited: true }),
      activity("old", "2026-11-30", { trainingLoad: 90 }),
      activity("run-2", "2026-12-15", { trainingLoad: 70 }),
    ];
    const progression = buildFitnessProgression(
      wellnessRecords,
      activities,
      { from: "2026-12-07", to: "2026-12-20" },
      1,
    );

    expect(progression.granularity).toBe("week");
    expect(progression.points.map((point) => point.key)).toEqual([
      "2026-12-07",
      "2026-12-14",
    ]);
    expect(progression.points[0]).toMatchObject({
      load: 100,
      ctl: 42,
      ctlTrend: 42,
      sessions: 2,
    });
    expect(progression.points[1]).toMatchObject({
      load: 70,
      ctl: 51,
      ctlTrend: 46.5,
      sessions: 1,
    });
    expect(progression.totalLoad).toBe(170);
    expect(progression.hasLoad).toBe(true);
    expect(progression.hasCtl).toBe(true);
    expect(progression.firstCtl).toBe(42);
    expect(progression.latestCtl).toBe(51);
    expect(progression.ctlChange).toBe(9);
    expect(progression.bestLoad).toMatchObject({
      key: "2026-12-07",
      load: 100,
    });
  });

  it("uses monthly buckets for ranges longer than two years", () => {
    const progression = buildFitnessProgression(
      [],
      [],
      { from: "2024-01-01", to: "2026-12-20" },
      1,
    );
    expect(progression.granularity).toBe("month");
    expect(progression.points).toHaveLength(36);
    expect(progression.points[0]?.key).toBe("2024-01-01");
    expect(progression.points[35]?.key).toBe("2026-12-01");
    expect(progression.hasLoad).toBe(false);
    expect(progression.bestLoad).toBeNull();
  });

  it("trims an all-time range to the first record and handles empty data", () => {
    const progression = buildFitnessProgression(
      [wellness("2026-12-10", { ctl: 30 })],
      [activity("run", "2026-12-15", { trainingLoad: 50 })],
      { from: MIN_DATE_KEY, to: "2026-12-20" },
      1,
    );
    expect(progression.granularity).toBe("week");
    expect(progression.points.map((point) => point.key)).toEqual([
      "2026-12-07",
      "2026-12-14",
    ]);
    expect(progression.points[0]?.ctl).toBe(30);
    expect(progression.points[1]?.load).toBe(50);
    expect(progression.totalLoad).toBe(50);
    expect(progression.ctlChange).toBe(0);

    const empty = buildFitnessProgression(
      [],
      [],
      { from: MIN_DATE_KEY, to: "2026-12-20" },
      1,
    );
    expect(empty.points).toEqual([]);
    expect(empty.ctlChange).toBeNull();
  });
});

describe("buildSportProgressions", () => {
  const range = { from: "2026-12-07", to: "2026-12-20" };
  const activities = [
    activity("run-1", "2026-12-08", {
      distanceMeters: 5_000,
      movingTimeSeconds: 1_500,
    }),
    activity("run-2", "2026-12-15", {
      distanceMeters: 10_000,
      movingTimeSeconds: 2_800,
    }),
    activity("ride-1", "2026-12-09", {
      type: "Ride",
      distanceMeters: 20_000,
      movingTimeSeconds: 2_400,
      averageWatts: 220,
      averageHeartRate: 140,
    }),
    activity("lift-1", "2026-12-10", {
      type: "WeightTraining",
      distanceMeters: null,
      movingTimeSeconds: 3_600,
      averageHeartRate: 130,
    }),
    activity("limited", "2026-12-11", {
      type: "Ride",
      trainingLoad: 300,
      limited: true,
    }),
    activity("old", "2026-11-20", { type: "Swim" }),
  ];

  it("adapts the volume and performance metric to each sport", () => {
    const progressions = buildSportProgressions(activities, range, 1);
    expect(progressions.map((item) => item.group)).toEqual([
      "run",
      "ride",
      "strength",
    ]);

    const run = progressions.find((item) => item.group === "run")!;
    expect(run.volumeKind).toBe("distance");
    expect(run.metric).toBe("pace");
    expect(run.metricBetter).toBe("lower");
    expect(run.metricLabel).toBe("Avg pace");
    expect(run.totalVolume).toBe(15_000);
    expect(run.totalSessions).toBe(2);
    expect(run.points).toHaveLength(2);
    expect(run.points[0]?.performance).toBe(300);
    expect(run.points[1]?.performance).toBe(280);
    expect(run.firstPerformance).toBe(300);
    expect(run.latestPerformance).toBe(280);
    expect(run.bestPerformance).toBe(280);

    const ride = progressions.find((item) => item.group === "ride")!;
    expect(ride.metric).toBe("power");
    expect(ride.metricBetter).toBe("higher");
    expect(ride.bestPerformance).toBe(220);
    expect(ride.points).toHaveLength(2);
    expect(ride.points[0]).toMatchObject({ sessions: 1, performance: 220 });
    expect(ride.points[1]).toMatchObject({ sessions: 0, performance: null });

    const strength = progressions.find((item) => item.group === "strength")!;
    expect(strength.volumeKind).toBe("time");
    expect(strength.totalVolume).toBe(3_600);
    expect(strength.metric).toBe("heartRate");
    expect(strength.metricLabel).toBe("Avg heart rate");
    expect(strength.bestPerformance).toBe(130);
  });

  it("falls back to speed from distance and time when power is missing", () => {
    const progressions = buildSportProgressions(
      [
        activity("ride-1", "2026-12-09", {
          type: "Ride",
          distanceMeters: 20_000,
          movingTimeSeconds: 2_400,
          averageWatts: null,
        }),
      ],
      range,
      1,
    );
    expect(progressions[0]).toMatchObject({
      group: "ride",
      volumeKind: "distance",
      metric: "speed",
      metricLabel: "Avg speed",
      metricBetter: "higher",
    });
    expect(progressions[0]?.firstPerformance).toBe(8.3);
  });

  it("uses monthly buckets for long ranges and all-time data", () => {
    const longRange = {
      from: "2025-01-01",
      to: "2026-12-20",
    };
    const long = buildSportProgressions(
      [activity("run", "2026-12-15")],
      longRange,
      1,
    );
    expect(long[0]?.granularity).toBe("month");
    expect(long[0]?.points).toHaveLength(24);

    const allTime = buildSportProgressions(
      [activity("run", "2026-12-15")],
      { from: MIN_DATE_KEY, to: "2026-12-20" },
      1,
    );
    expect(allTime[0]?.granularity).toBe("month");
    expect(allTime[0]?.points.map((point) => point.key)).toEqual([
      "2026-12-01",
    ]);

    expect(buildSportProgressions([], range, 1)).toEqual([]);
    expect(
      buildSportProgressions([activity("old", "2026-01-01")], range, 1),
    ).toEqual([]);
  });
});

describe("sport progression formatting", () => {
  it("formats performance values and ticks for each metric", () => {
    expect(formatSportPerformance("pace", 300, "metric")).toBe("5:00 /km");
    expect(formatSportPerformance("swimPace", 100, "metric")).toBe(
      "1:40 /100m",
    );
    expect(formatSportPerformance("power", 231.4, "metric")).toBe("231 W");
    expect(formatSportPerformance("speed", 10, "metric")).toBe("36.0 km/h");
    expect(formatSportPerformance("heartRate", 142.6, "metric")).toBe(
      "143 bpm",
    );
    expect(formatSportPerformance(null, 10, "metric")).toBe("—");
    expect(formatSportPerformance("power", null, "metric")).toBe("—");

    expect(formatSportPerformanceTick("pace", 300, "metric")).toBe("5:00");
    expect(formatSportPerformanceTick("power", 231.4, "metric")).toBe("231");
    expect(formatSportPerformanceTick("swimPace", 100, "metric")).toBe("1:40");
  });

  it("formats sport volume", () => {
    expect(formatSportVolume("distance", 5_000, "metric")).toBe("5 km");
    expect(formatSportVolume("distance", 16_093.44, "imperial")).toBe(
      "10 mi",
    );
  });
});
