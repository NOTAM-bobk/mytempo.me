import { describe, expect, it } from "vitest";
import {
  aggregateZoneSets,
  buildPmcSeries,
  buildVolumeSeries,
  describeForm,
  describeRampRate,
  formatSigned,
  shouldDrawPmcFormBars,
  formatVolumeAxisTick,
  formatVolumeValue,
  getFitnessRange,
  getLatestPmc,
  getWellnessFetchRange,
  toVolumeChartRows,
} from "@/lib/fitness";
import type {
  ActivitySummary,
  ActivityZoneSummary,
  WellnessDay,
} from "@/lib/intervals/types";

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
  type: string,
  patch: Partial<ActivitySummary> = {},
): ActivitySummary {
  return {
    id,
    name: id,
    startDateLocal: `${date}T07:00:00`,
    startDate: `${date}T12:00:00Z`,
    type,
    distanceMeters: null,
    movingTimeSeconds: null,
    elevationGainMeters: null,
    averageSpeedMps: null,
    averageHeartRate: null,
    averageWatts: null,
    trainingLoad: null,
    limited: false,
    ...patch,
  };
}

describe("fitness ranges", () => {
  it("builds inclusive presets from today", () => {
    const today = "2026-12-18";
    expect(getFitnessRange("6w", today)).toEqual({
      from: "2026-11-07",
      to: today,
    });
    expect(getFitnessRange("3m", today)).toEqual({
      from: "2026-09-18",
      to: today,
    });
    expect(getFitnessRange("6m", today)).toEqual({
      from: "2026-06-18",
      to: today,
    });
    expect(getFitnessRange("1y", today)).toEqual({
      from: "2025-12-18",
      to: today,
    });
    expect(getFitnessRange("all", today)).toEqual({
      from: "2000-01-01",
      to: today,
    });
  });

  it("adds a 6-day wellness lookback and clamps at the minimum date", () => {
    expect(
      getWellnessFetchRange({ from: "2026-11-07", to: "2026-12-18" }),
    ).toEqual({ from: "2026-11-01", to: "2026-12-18" });
    expect(
      getWellnessFetchRange({ from: "2000-01-01", to: "2026-12-18" }),
    ).toEqual({ from: "2000-01-01", to: "2026-12-18" });
  });
});

describe("buildPmcSeries", () => {
  it("sorts records, computes form, and skips empty or out-of-range days", () => {
    const points = buildPmcSeries(
      [
        wellness("2026-12-18", { ctl: 62.44, atl: 58.11 }),
        wellness("2026-12-16", { ctl: 60 }),
        wellness("2026-12-17", { atl: 55 }),
        wellness("2026-12-15", { ctl: 59, atl: 54 }),
        wellness("2026-12-14"),
        wellness("2026-09-01", { ctl: 40, atl: 40 }),
      ],
      { from: "2026-12-15", to: "2026-12-18" },
    );

    expect(points.map((point) => point.date)).toEqual([
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
    ]);
    expect(points[0]).toMatchObject({ ctl: 59, atl: 54, form: 5 });
    expect(points[1]).toMatchObject({ ctl: 60, atl: null, form: null });
    expect(points[2]).toMatchObject({ ctl: null, atl: 55, form: null });
    expect(points[3]).toMatchObject({ ctl: 62.44, atl: 58.11, form: 4.3 });
  });

  it("downsamples very long series while keeping the endpoints", () => {
    const records: WellnessDay[] = [];
    const start = Date.UTC(2024, 0, 1);
    for (let index = 0; index < 900; index += 1) {
      const date = new Date(start + index * 86_400_000)
        .toISOString()
        .slice(0, 10);
      records.push(wellness(date, { ctl: 50 + index / 100, atl: 45 }));
    }
    const points = buildPmcSeries(records, {
      from: "2024-01-01",
      to: "2026-06-18",
    });
    expect(points.length).toBeLessThanOrEqual(600);
    expect(points[0]?.date).toBe("2024-01-01");
    expect(points[points.length - 1]?.date).toBe("2026-06-18");
  });
});

describe("getLatestPmc", () => {
  it("uses the latest values up to today and keeps the API ramp rate", () => {
    const summary = getLatestPmc(
      [
        wellness("2026-12-17", { ctl: 60, atl: 55, rampRate: 1.5 }),
        wellness("2026-12-18", { ctl: 62.4, atl: 58.1, rampRate: 2.4 }),
        wellness("2026-12-19", { ctl: 99, atl: 99, rampRate: 9 }),
      ],
      "2026-12-18",
    );
    expect(summary).toEqual({
      date: "2026-12-18",
      ctl: 62.4,
      atl: 58.1,
      form: 4.3,
      rampRate: 2.4,
    });
  });

  it("falls back to the weekly CTL change when ramp rate is missing", () => {
    const summary = getLatestPmc(
      [
        wellness("2026-12-04", { ctl: 58, atl: 50 }),
        wellness("2026-12-11", { ctl: 60, atl: 52 }),
        wellness("2026-12-18", { ctl: 62, atl: 55 }),
      ],
      "2026-12-18",
    );
    expect(summary?.rampRate).toBe(2);

    const scaled = getLatestPmc(
      [
        wellness("2026-12-04", { ctl: 60, atl: 50 }),
        wellness("2026-12-18", { ctl: 64, atl: 55 }),
      ],
      "2026-12-18",
    );
    expect(scaled?.rampRate).toBe(2);
  });

  it("returns null when there are no fitness values", () => {
    expect(
      getLatestPmc([wellness("2026-12-18", { hrv: 70 })], "2026-12-18"),
    ).toBeNull();
    expect(getLatestPmc([], "2026-12-18")).toBeNull();
  });
});

describe("form and ramp descriptions", () => {
  it("labels form states at the thresholds", () => {
    expect(describeForm(6)).toEqual({ label: "Fresh", tone: "fresh" });
    expect(describeForm(5)).toEqual({ label: "Neutral", tone: "neutral" });
    expect(describeForm(-10)).toEqual({ label: "Neutral", tone: "neutral" });
    expect(describeForm(-11)).toEqual({ label: "Working", tone: "working" });
    expect(describeForm(-30)).toEqual({ label: "Working", tone: "working" });
    expect(describeForm(-31)).toEqual({
      label: "Overloaded",
      tone: "overloaded",
    });
    expect(describeForm(null)).toBeNull();
  });

  it("labels ramp rate states at the thresholds", () => {
    expect(describeRampRate(9)).toEqual({
      label: "Rising fast",
      tone: "fast",
    });
    expect(describeRampRate(2)).toEqual({
      label: "Building",
      tone: "building",
    });
    expect(describeRampRate(0)).toEqual({ label: "Steady", tone: "steady" });
    expect(describeRampRate(-2)).toEqual({ label: "Steady", tone: "steady" });
    expect(describeRampRate(-3)).toEqual({ label: "Easing", tone: "easing" });
    expect(describeRampRate(null)).toBeNull();
  });

  it("uses form bars up to the bar limit and a line above it", () => {
    expect(shouldDrawPmcFormBars(0)).toBe(true);
    expect(shouldDrawPmcFormBars(180)).toBe(true);
    expect(shouldDrawPmcFormBars(181)).toBe(false);
  });

  it("formats signed values", () => {
    expect(formatSigned(4.26)).toBe("+4.3");
    expect(formatSigned(-2.14)).toBe("-2.1");
    expect(formatSigned(0)).toBe("0.0");
    expect(formatSigned(12.4, 0)).toBe("+12");
  });
});

describe("buildVolumeSeries", () => {
  const activities = [
    activity("run-1", "2026-12-01", "Run", {
      movingTimeSeconds: 3600,
      distanceMeters: 10000,
      trainingLoad: 60,
    }),
    activity("ride-1", "2026-12-02", "Ride", {
      movingTimeSeconds: 7200,
      distanceMeters: 30000,
      trainingLoad: 100,
    }),
    activity("strava", "2026-12-03", "Run", {
      movingTimeSeconds: 9999,
      distanceMeters: 99999,
      trainingLoad: 999,
      limited: true,
    }),
    activity("strength-1", "2026-12-09", "WeightTraining", {
      movingTimeSeconds: 1800,
      distanceMeters: 0,
      trainingLoad: 25,
    }),
    activity("old", "2026-11-20", "Run", {
      movingTimeSeconds: 3000,
      distanceMeters: 8000,
      trainingLoad: 50,
    }),
  ];
  const range = { from: "2026-12-01", to: "2026-12-14" };

  it("stacks weekly time by sport and skips limited entries", () => {
    const series = buildVolumeSeries(activities, range, "week", 1, "time");
    expect(series.granularity).toBe("week");
    expect(series.autoMonthly).toBe(false);
    expect(series.buckets.map((bucket) => bucket.key)).toEqual([
      "2026-11-30",
      "2026-12-07",
      "2026-12-14",
    ]);
    expect(series.buckets[0]?.values).toMatchObject({
      run: 3600,
      ride: 7200,
      strength: 0,
    });
    expect(series.buckets[0]?.total).toBe(10800);
    expect(series.buckets[1]?.values.strength).toBe(1800);
    expect(series.buckets[1]?.total).toBe(1800);
    expect(series.buckets[2]?.total).toBe(0);
    expect(series.groups).toEqual(["run", "ride", "strength"]);
    expect(series.total).toBe(12600);
    expect(series.maxValue).toBe(10800);
    expect(series.buckets[0]?.fullLabel).toBe("Week of Nov 30 – Dec 6, 2026");
  });

  it("supports distance and load metrics and monthly buckets", () => {
    const distance = buildVolumeSeries(
      activities,
      range,
      "month",
      1,
      "distance",
    );
    expect(distance.buckets).toHaveLength(1);
    expect(distance.buckets[0]?.key).toBe("2026-12-01");
    expect(distance.buckets[0]?.values).toMatchObject({
      run: 10000,
      ride: 30000,
      strength: 0,
    });
    expect(distance.groups).toEqual(["run", "ride"]);
    expect(distance.total).toBe(40000);

    const load = buildVolumeSeries(activities, range, "week", 1, "load");
    expect(load.total).toBe(185);
    expect(load.groups).toEqual(["run", "ride", "strength"]);
  });

  it("starts all-time buckets at the earliest activity with data", () => {
    const series = buildVolumeSeries(
      [
        activity("old-run", "2024-03-06", "Run", {
          movingTimeSeconds: 1800,
          trainingLoad: 30,
        }),
        activity("new-run", "2026-12-01", "Run", {
          movingTimeSeconds: 3600,
          trainingLoad: 60,
        }),
      ],
      { from: "2000-01-01", to: "2026-12-18" },
      "month",
      1,
      "time",
    );
    expect(series.buckets[0]?.key).toBe("2024-03-01");
    expect(series.buckets[series.buckets.length - 1]?.key).toBe("2026-12-01");
    expect(series.total).toBe(5400);
  });

  it("switches very long weekly ranges to monthly buckets", () => {
    const series = buildVolumeSeries(
      [
        activity("old-run", "2020-01-15", "Run", {
          movingTimeSeconds: 1800,
          trainingLoad: 30,
        }),
      ],
      { from: "2020-01-01", to: "2026-12-18" },
      "week",
      1,
      "time",
    );
    expect(series.granularity).toBe("month");
    expect(series.autoMonthly).toBe(true);
    expect(series.buckets[0]?.key).toBe("2020-01-01");
  });

  it("returns an empty series when nothing matches", () => {
    const series = buildVolumeSeries(
      activities,
      { from: "2026-01-01", to: "2026-01-31" },
      "week",
      1,
      "time",
    );
    expect(series.total).toBe(0);
    expect(series.groups).toEqual([]);
    expect(series.buckets).toHaveLength(5);
  });

  it("flattens buckets into chart rows", () => {
    const series = buildVolumeSeries(activities, range, "week", 1, "time");
    const rows = toVolumeChartRows(series.buckets);
    expect(rows[0]).toMatchObject({
      key: "2026-11-30",
      run: 3600,
      ride: 7200,
      total: 10800,
    });
  });

  it("formats volume values and axis ticks", () => {
    expect(formatVolumeValue("time", 5400, "metric")).toBe("1h 30m");
    expect(formatVolumeValue("distance", 10000, "metric")).toBe("10 km");
    expect(formatVolumeValue("distance", 1609.344, "imperial")).toBe("1 mi");
    expect(formatVolumeValue("load", 1234.6, "metric")).toBe("1,235");
    expect(formatVolumeAxisTick("time", 7200, "metric")).toBe("2h");
    expect(formatVolumeAxisTick("time", 1800, "metric")).toBe("0.5h");
    expect(formatVolumeAxisTick("distance", 10000, "metric")).toBe("10");
    expect(formatVolumeAxisTick("distance", 500, "metric")).toBe("0.5");
    expect(formatVolumeAxisTick("load", 1200, "metric")).toBe("1,200");
  });
});

describe("aggregateZoneSets", () => {
  const summaries: ActivityZoneSummary[] = [
    {
      id: "a1",
      date: "2026-12-01",
      type: "Ride",
      zoneSets: [
        {
          kind: "heartRate",
          totalSeconds: 1800,
          buckets: [
            { zone: 1, seconds: 600, lower: null, upper: 140 },
            { zone: 2, seconds: 1200, lower: 141, upper: 160 },
            { zone: 3, seconds: 0, lower: 161, upper: 999 },
          ],
        },
        {
          kind: "power",
          totalSeconds: 1200,
          buckets: [
            { zone: 1, seconds: 300, lower: null, upper: 138 },
            { zone: 2, seconds: 900, lower: 138, upper: 188 },
          ],
        },
      ],
    },
    {
      id: "a2",
      date: "2026-12-05",
      type: "Run",
      zoneSets: [
        {
          kind: "heartRate",
          totalSeconds: 1800,
          buckets: [
            { zone: 1, seconds: 300, lower: null, upper: 145 },
            { zone: 2, seconds: 900, lower: 146, upper: 165 },
            { zone: 3, seconds: 600, lower: 166, upper: 999 },
          ],
        },
        {
          kind: "pace",
          totalSeconds: 2100,
          basis: "gap",
          buckets: [
            { zone: 1, seconds: 100, lower: null, upper: 2.8 },
            { zone: 2, seconds: 200, lower: 2.8, upper: 3.15 },
            { zone: 3, seconds: 300, lower: 3.15, upper: 3.325 },
            { zone: 4, seconds: 400, lower: 3.325, upper: 3.675 },
            { zone: 5, seconds: 500, lower: 3.675, upper: 4.025 },
            { zone: 6, seconds: 600, lower: 4.025, upper: null },
          ],
        },
      ],
    },
    {
      id: "outside",
      date: "2026-11-01",
      type: "Ride",
      zoneSets: [
        {
          kind: "heartRate",
          totalSeconds: 100,
          buckets: [{ zone: 1, seconds: 100, lower: null, upper: 130 }],
        },
      ],
    },
  ];

  it("sums zone time by zone number and keeps the latest bounds", () => {
    const sets = aggregateZoneSets(summaries, {
      from: "2026-12-01",
      to: "2026-12-18",
    });
    expect(sets.map((set) => set.kind)).toEqual(["heartRate", "power", "pace"]);

    const heartRate = sets[0]!;
    expect(heartRate.totalSeconds).toBe(3600);
    expect(heartRate.buckets).toEqual([
      { zone: 1, seconds: 900, lower: null, upper: 145 },
      { zone: 2, seconds: 2100, lower: 146, upper: 165 },
      { zone: 3, seconds: 600, lower: 166, upper: 999 },
    ]);

    const power = sets[1]!;
    expect(power.totalSeconds).toBe(1200);
    expect(power.buckets).toEqual([
      { zone: 1, seconds: 300, lower: null, upper: 138 },
      { zone: 2, seconds: 900, lower: 138, upper: 188 },
    ]);

    const pace = sets[2]!;
    expect(pace.totalSeconds).toBe(2100);
    expect(pace.basis).toBe("gap");
    expect(pace.paceUnit).toBe("distance");
    expect(pace.buckets).toHaveLength(6);
  });

  it("keeps swim pace zones separate from other pace zones", () => {
    const sets = aggregateZoneSets(
      [
        {
          id: "swim-1",
          date: "2026-12-02",
          type: "Swim",
          zoneSets: [
            {
              kind: "pace",
              totalSeconds: 600,
              basis: "pace",
              buckets: [
                { zone: 1, seconds: 200, lower: null, upper: 1.25 },
                { zone: 2, seconds: 400, lower: 1.25, upper: 1.5 },
              ],
            },
          ],
        },
        {
          id: "run-1",
          date: "2026-12-03",
          type: "Run",
          zoneSets: [
            {
              kind: "pace",
              totalSeconds: 300,
              basis: "gap",
              buckets: [{ zone: 1, seconds: 300, lower: 3, upper: 3.5 }],
            },
          ],
        },
      ],
      { from: "2026-12-01", to: "2026-12-18" },
    );
    const pace = sets.filter((set) => set.kind === "pace");
    expect(pace).toHaveLength(2);
    expect(pace[0]).toMatchObject({ paceUnit: "distance", basis: "gap" });
    expect(pace[1]).toMatchObject({ paceUnit: "swim", basis: "pace" });
    expect(pace[1]!.totalSeconds).toBe(600);
    expect(pace[1]!.buckets[1]).toEqual({
      zone: 2,
      seconds: 400,
      lower: 1.25,
      upper: 1.5,
    });
  });

  it("returns an empty list when no activities fall in the range", () => {
    expect(
      aggregateZoneSets(summaries, { from: "2026-01-01", to: "2026-01-31" }),
    ).toEqual([]);
  });
});
