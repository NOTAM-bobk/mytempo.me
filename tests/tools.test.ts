import { describe, expect, it } from "vitest";
import {
  buildCurveChartData,
  extractRecentEfforts,
  findCurve,
  formatDeltaPercent,
  formatHeartRateZoneRows,
  formatPacePerUnit,
  formatPaceTick,
  formatPaceZoneRows,
  formatPowerDuration,
  formatPowerDurationTick,
  formatPowerZoneRows,
  formatRaceTime,
  formatThresholdPace,
  getCurveBenchmarks,
  getCurvePeriod,
  getPreviousCurvePeriod,
  getZoneColorClass,
  parseDecimalInput,
  parseNonNegativeInput,
  parsePositiveInput,
  pickDefaultEffort,
  predictRaceTimes,
  riegelTime,
  RACE_TARGETS,
  summarizeCurveChart,
} from "@/lib/tools";
import type { AthleteCurve, SportZoneGroup } from "@/lib/intervals/types";

function curve(
  id: string,
  points: Array<[number, number]>,
): AthleteCurve {
  return {
    id,
    label: id,
    startDateLocal: "2026-09-20T00:00:00",
    endDateLocal: "2026-12-18T23:59:59",
    days: 90,
    movingTimeSeconds: 1000,
    trainingLoad: 500,
    points: points.map(([x, y]) => ({
      x,
      y,
      activityId: null,
    })),
  };
}

function zoneGroup(overrides: Partial<SportZoneGroup>): SportZoneGroup {
  return {
    id: "1",
    label: "Run",
    types: ["Run"],
    other: false,
    ftpWatts: null,
    indoorFtpWatts: null,
    lthr: null,
    maxHeartRate: null,
    thresholdPaceMps: null,
    heartRateZones: [],
    powerZones: [],
    paceZones: [],
    ...overrides,
  };
}

describe("curve periods", () => {
  const today = "2026-12-18";

  it("expands presets to inclusive date ranges", () => {
    const period = getCurvePeriod("42d", today);
    expect(period.label).toBe("Last 42 days");
    expect(period.from).toBe("2026-11-07");
    expect(period.to).toBe(today);
    expect(period.spec).toBe("r.2026-11-07.2026-12-18");

    const ninety = getCurvePeriod("90d", today);
    expect(ninety.from).toBe("2026-09-20");
    expect(ninety.spec).toBe("r.2026-09-20.2026-12-18");

    expect(getCurvePeriod("6m", today).from).toBe("2026-06-22");
    expect(getCurvePeriod("1y", today)).toMatchObject({
      from: "2025-12-19",
      to: today,
    });
  });

  it("returns all time without dates", () => {
    expect(getCurvePeriod("all", today)).toEqual({
      spec: "all",
      label: "All time",
      from: null,
      to: null,
    });
  });

  it("computes the equal-length previous period", () => {
    const previous = getPreviousCurvePeriod("90d", today);
    expect(previous).toMatchObject({
      label: "Previous 90 days",
      from: "2026-06-22",
      to: "2026-09-19",
      spec: "r.2026-06-22.2026-09-19",
    });
    expect(getPreviousCurvePeriod("42d", today)).toMatchObject({
      from: "2026-09-26",
      to: "2026-11-06",
    });
    expect(getPreviousCurvePeriod("all", today)).toBeNull();
  });

  it("clamps to the minimum supported date", () => {
    const period = getCurvePeriod("42d", "2000-01-10");
    expect(period.from).toBe("2000-01-01");
    expect(period.spec).toBe("r.2000-01-01.2000-01-10");
    expect(getPreviousCurvePeriod("42d", "2000-01-10")).toBeNull();
  });
});

describe("curve chart helpers", () => {
  it("finds a curve by spec", () => {
    const curves = [curve("all", [[60, 400]]), curve("r.a.b", [[60, 380]])];
    expect(findCurve(curves, "r.a.b")?.id).toBe("r.a.b");
    expect(findCurve(curves, "r.x.y")).toBeNull();
    expect(findCurve(undefined, "all")).toBeNull();
  });

  it("merges, sorts, and aligns power curves", () => {
    const primary = curve("main", [
      [300, 320],
      [60, 420],
    ]);
    const comparison = curve("prev", [
      [600, 280],
      [60, 400],
    ]);
    const data = buildCurveChartData(primary, comparison, "power", "metric");
    expect(data).toEqual([
      {
        x: 60,
        primary: 420,
        comparison: 400,
        primarySeconds: null,
        comparisonSeconds: null,
      },
      {
        x: 300,
        primary: 320,
        comparison: null,
        primarySeconds: null,
        comparisonSeconds: null,
      },
      {
        x: 600,
        primary: null,
        comparison: 280,
        primarySeconds: null,
        comparisonSeconds: null,
      },
    ]);
  });

  it("converts pace curves to display units with pace per unit", () => {
    const primary = curve("main", [[5000, 1350]]);
    const metric = buildCurveChartData(primary, null, "pace", "metric");
    expect(metric).toHaveLength(1);
    expect(metric[0]?.x).toBeCloseTo(5, 5);
    expect(metric[0]?.primary).toBeCloseTo(270, 5);
    expect(metric[0]?.primarySeconds).toBe(1350);

    const imperial = buildCurveChartData(primary, null, "pace", "imperial");
    expect(imperial[0]?.x).toBeCloseTo(5000 / 1609.344, 5);
    expect(imperial[0]?.primary).toBeCloseTo(1350 / (5000 / 1609.344), 5);

    const empty = buildCurveChartData(null, null, "pace", "metric");
    expect(empty).toEqual([]);
  });

  it("downsamples dense curves while keeping the ends", () => {
    const points: Array<[number, number]> = Array.from(
      { length: 1000 },
      (_, index) => [index + 1, 500 - index * 0.2],
    );
    const data = buildCurveChartData(
      curve("main", points),
      null,
      "power",
      "metric",
    );
    expect(data.length).toBeLessThanOrEqual(240);
    expect(data.length).toBeGreaterThan(200);
    expect(data[0]?.x).toBe(1);
    expect(data[data.length - 1]?.x).toBe(1000);
  });

  it("formats power durations, pace ticks, and pace per unit", () => {
    expect(formatPowerDuration(5)).toBe("5 sec");
    expect(formatPowerDuration(60)).toBe("1 min");
    expect(formatPowerDuration(90)).toBe("1.5 min");
    expect(formatPowerDuration(3600)).toBe("1 hr");
    expect(formatPowerDuration(5400)).toBe("1.5 hr");
    expect(formatPowerDurationTick(5)).toBe("5s");
    expect(formatPowerDurationTick(300)).toBe("5m");
    expect(formatPowerDurationTick(5400)).toBe("1.5h");
    expect(formatPaceTick(270)).toBe("4:30");
    expect(formatPaceTick(0)).toBe("0:00");
    expect(formatPacePerUnit(300, "metric")).toBe("5:00 /km");
    expect(formatPacePerUnit(300, "imperial")).toBe("5:00 /mi");
  });

  it("finds standard power and pace benchmarks with deltas", () => {
    const power = curve("main", [
      [5, 800],
      [60, 430],
      [300, 350],
      [1200, 300],
      [3600, 240],
    ]);
    const previous = curve("prev", [
      [5, 760],
      [300, 330],
      [1200, 280],
      [3600, 230],
    ]);
    const benchmarks = getCurveBenchmarks(power, previous, "power");
    expect(benchmarks.map((item) => item.id)).toEqual([
      "5s",
      "1m",
      "5m",
      "20m",
      "1h",
    ]);
    const twenty = benchmarks.find((item) => item.id === "20m");
    expect(twenty?.value).toBe(300);
    expect(twenty?.comparisonValue).toBe(280);
    expect(twenty?.deltaPercent).toBeCloseTo(7.142857, 4);
    expect(benchmarks.find((item) => item.id === "1m")?.comparisonValue).toBeNull();
    expect(benchmarks.find((item) => item.id === "1m")?.deltaPercent).toBeNull();

    const pace = curve("main", [
      [1000, 245],
      [5000, 1350],
      [10000, 2810],
      [21100, 6200],
    ]);
    const pacePrevious = curve("prev", [[5000, 1400]]);
    const paceBenchmarks = getCurveBenchmarks(pace, pacePrevious, "pace");
    expect(paceBenchmarks.map((item) => item.id)).toEqual([
      "1k",
      "5k",
      "10k",
      "half",
    ]);
    const fiveK = paceBenchmarks.find((item) => item.id === "5k");
    expect(fiveK?.value).toBe(1350);
    expect(fiveK?.comparisonValue).toBe(1400);
    expect(fiveK?.deltaPercent).toBeCloseTo(3.571428, 4);
    expect(getCurveBenchmarks(null, previous, "power")).toEqual([]);
  });

  it("formats deltas and chart summaries", () => {
    expect(formatDeltaPercent(null)).toBeNull();
    expect(formatDeltaPercent(0)).toBe("0%");
    expect(formatDeltaPercent(3.571)).toBe("+3.6%");
    expect(formatDeltaPercent(-2)).toBe("-2.0%");

    const primary = curve("main", [
      [60, 420],
      [1200, 300],
    ]);
    const previous = curve("prev", [
      [60, 400],
      [1200, 280],
    ]);
    const summary = summarizeCurveChart("power", primary, previous, "metric");
    expect(summary).toContain("Main power curve with 2 points");
    expect(summary).toContain("20 min power 300 W.");
    expect(summary).toContain("Change versus comparison +7.1%.");

    const pace = curve("main", [[5000, 1350]]);
    expect(summarizeCurveChart("pace", pace, null, "metric")).toContain(
      "Best 5 km time 22:30.",
    );
    expect(summarizeCurveChart("power", null, null, "metric")).toBe(
      "No curve data in this period.",
    );
  });
});

describe("zone formatting", () => {
  it("formats heart-rate zones with inclusive bounds and names", () => {
    const rows = formatHeartRateZoneRows(
      zoneGroup({
        heartRateZones: [
          { zone: 1, name: "Easy", lower: null, upper: 140 },
          { zone: 2, name: null, lower: 141, upper: 160 },
          { zone: 3, name: "Max", lower: 161, upper: null },
        ],
      }),
    );
    expect(rows).toEqual([
      { zone: 1, name: "Easy", range: "≤ 140 bpm", hint: null },
      { zone: 2, name: "Zone 2", range: "141–160 bpm", hint: null },
      { zone: 3, name: "Max", range: "≥ 161 bpm", hint: null },
    ]);
  });

  it("formats power zones as watts when FTP is known", () => {
    const group = zoneGroup({
      ftpWatts: 250,
      powerZones: [
        { zone: 1, name: "Recovery", lower: null, upper: 55 },
        { zone: 2, name: "Endurance", lower: 55, upper: 75 },
        { zone: 7, name: "Sprint", lower: 150, upper: null },
      ],
    });
    const rows = formatPowerZoneRows(group);
    expect(rows[0]).toEqual({
      zone: 1,
      name: "Recovery",
      range: "< 138 W",
      hint: "< 55% FTP",
    });
    expect(rows[1]).toEqual({
      zone: 2,
      name: "Endurance",
      range: "138–188 W",
      hint: "55–75% FTP",
    });
    expect(rows[2]).toEqual({
      zone: 7,
      name: "Sprint",
      range: "> 375 W",
      hint: "> 150% FTP",
    });

    const withoutFtp = formatPowerZoneRows(
      zoneGroup({
        powerZones: [{ zone: 2, name: null, lower: 55, upper: 75 }],
      }),
    );
    expect(withoutFtp).toEqual([
      { zone: 2, name: "Zone 2", range: "55–75% FTP", hint: null },
    ]);
  });

  it("formats run pace zones and threshold pace", () => {
    const group = zoneGroup({
      thresholdPaceMps: 3.5714,
      paceZones: [
        { zone: 1, name: "Easy", lower: null, upper: 77.5 },
        { zone: 4, name: "Threshold", lower: 100, upper: 103.4 },
        { zone: 7, name: "Sprint", lower: 111.5, upper: null },
      ],
    });
    expect(formatThresholdPace(group, "metric")).toBe("4:40 /km");
    const rows = formatPaceZoneRows(group, "metric");
    expect(rows[0]).toEqual({
      zone: 1,
      name: "Easy",
      range: "Slower than 6:01 /km",
      hint: "Up to 77.5% of threshold speed",
    });
    expect(rows[1]).toEqual({
      zone: 4,
      name: "Threshold",
      range: "4:40–4:31 /km",
      hint: "100–103.4% of threshold speed",
    });
    expect(rows[2]).toEqual({
      zone: 7,
      name: "Sprint",
      range: "Faster than 4:11 /km",
      hint: "Over 111.5% of threshold speed",
    });
  });

  it("formats swim pace zones per 100 m and handles missing thresholds", () => {
    const swim = zoneGroup({
      label: "Swim",
      types: ["Swim"],
      thresholdPaceMps: 1.25,
      paceZones: [
        { zone: 1, name: "Easy", lower: 80, upper: 90 },
        { zone: 2, name: null, lower: 90, upper: null },
      ],
    });
    expect(formatThresholdPace(swim, "metric")).toBe("1:20 /100m");
    const rows = formatPaceZoneRows(swim, "metric");
    expect(rows[0]?.range).toBe("1:40–1:29 /100m");

    const noThreshold = zoneGroup({
      paceZones: [{ zone: 1, name: null, lower: null, upper: 80 }],
    });
    expect(formatThresholdPace(noThreshold, "metric")).toBeNull();
    expect(formatPaceZoneRows(noThreshold, "metric")).toEqual([
      {
        zone: 1,
        name: "Zone 1",
        range: "Up to 80% of threshold speed",
        hint: null,
      },
    ]);
  });

  it("cycles zone colors through seven classes", () => {
    expect(getZoneColorClass(1)).toBe("zone-bg-1");
    expect(getZoneColorClass(7)).toBe("zone-bg-7");
    expect(getZoneColorClass(8)).toBe("zone-bg-1");
    expect(getZoneColorClass(0)).toBe("zone-bg-1");
  });
});

describe("race predictor", () => {
  it("extracts standard-distance efforts within tolerance", () => {
    const pace = curve("main", [
      [1000, 240],
      [4900, 1320],
      [5000, 1350],
      [10000, 2810],
      [12000, 3400],
      [21100, 6200],
    ]);
    const efforts = extractRecentEfforts(pace);
    expect(efforts.map((effort) => effort.id)).toEqual(["1k", "5k", "10k", "half"]);
    const fiveK = efforts.find((effort) => effort.id === "5k");
    expect(fiveK?.timeSeconds).toBe(1350);
    expect(fiveK?.paceSecondsPerKm).toBeCloseTo(270, 6);
    expect(extractRecentEfforts(null)).toEqual([]);
  });

  it("prefers 5K, 10K, half, then shorter efforts for the default anchor", () => {
    const efforts = extractRecentEfforts(
      curve("main", [
        [1000, 240],
        [5000, 1350],
        [10000, 2810],
      ]),
    );
    expect(pickDefaultEffort(efforts)?.id).toBe("5k");
    expect(
      pickDefaultEffort(efforts.filter((effort) => effort.id === "1k"))?.id,
    ).toBe("1k");
    expect(
      pickDefaultEffort(efforts.filter((effort) => effort.id !== "5k"))?.id,
    ).toBe("10k");
    expect(pickDefaultEffort([])).toBeNull();
  });

  it("uses the Riegel exponent and marks the anchor distance", () => {
    expect(riegelTime(1350, 5000, 10000)).toBeCloseTo(1350 * Math.pow(2, 1.06), 6);
    expect(riegelTime(0, 5000, 10000)).toBe(0);
    expect(riegelTime(1350, 0, 10000)).toBe(0);
    expect(riegelTime(1350, 5000, 0)).toBe(0);

    const anchor = {
      id: "5k",
      label: "5K",
      distanceMeters: 5000,
      timeSeconds: 1350,
      paceSecondsPerKm: 270,
      activityId: null,
    };
    const predictions = predictRaceTimes(anchor);
    expect(predictions.map((item) => item.id)).toEqual(
      RACE_TARGETS.map((target) => target.id),
    );
    const fiveK = predictions.find((item) => item.id === "5k");
    expect(fiveK?.isAnchor).toBe(true);
    expect(fiveK?.timeSeconds).toBe(1350);
    const marathon = predictions.find((item) => item.id === "marathon");
    expect(marathon?.isAnchor).toBe(false);
    expect(marathon?.timeSeconds).toBeCloseTo(1350 * Math.pow(42195 / 5000, 1.06), 5);
    expect(marathon?.paceSecondsPerKm).toBeCloseTo(
      (marathon?.timeSeconds ?? 0) / 42.195,
      5,
    );
    expect(predictRaceTimes(null)).toEqual([]);
  });

  it("formats race times and effort pace", () => {
    expect(formatRaceTime(270)).toBe("4:30");
    expect(formatRaceTime(1350)).toBe("22:30");
    expect(formatRaceTime(3725)).toBe("1:02:05");
    expect(
      formatRaceTime(0),
    ).toBe("0:00");
  });
});

describe("number input parsing", () => {
  it("reads decimals with a comma or a dot", () => {
    expect(parseDecimalInput(" 12,5 ")).toBe(12.5);
    expect(parseDecimalInput("6.21")).toBe(6.21);
    expect(parseDecimalInput("")).toBeNull();
    expect(parseDecimalInput("abc")).toBeNull();
    expect(parseDecimalInput("Infinity")).toBeNull();
  });

  it("requires positive values and treats an empty climb as zero", () => {
    expect(parsePositiveInput("10")).toBe(10);
    expect(parsePositiveInput("0")).toBeNull();
    expect(parsePositiveInput("-3")).toBeNull();
    expect(parsePositiveInput("")).toBeNull();
    expect(parseNonNegativeInput("")).toBe(0);
    expect(parseNonNegativeInput("0")).toBe(0);
    expect(parseNonNegativeInput("100")).toBe(100);
    expect(parseNonNegativeInput("-1")).toBeNull();
    expect(parseNonNegativeInput("x")).toBeNull();
  });
});
