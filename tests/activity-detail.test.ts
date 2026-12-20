import { describe, expect, it } from "vitest";
import {
  buildHeroStats,
  buildStatGroups,
  formatCadence,
  formatIntervalType,
  formatWindDirection,
  formatZoneRange,
  getIntervalName,
  getZoneSetTitle,
  resolveAdjacentActivities,
} from "@/lib/activity-detail";
import type {
  ActivityDetail,
  ActivitySummary,
  ActivityZoneBucket,
  ActivityZoneSet,
} from "@/lib/intervals/types";

function detail(overrides: Partial<ActivityDetail>): ActivityDetail {
  return {
    id: "i1",
    name: "Session",
    description: null,
    startDateLocal: "2026-12-18T08:00:00",
    startDate: "2026-12-18T14:00:00Z",
    type: "Ride",
    subType: null,
    trainer: false,
    commute: false,
    race: false,
    limited: false,
    deviceName: null,
    distanceMeters: null,
    movingTimeSeconds: null,
    elapsedTimeSeconds: null,
    elevationGainMeters: null,
    elevationLossMeters: null,
    averageSpeedMps: null,
    maxSpeedMps: null,
    averageHeartRate: null,
    maxHeartRate: null,
    averageCadence: null,
    maxCadence: null,
    calories: null,
    averageTempC: null,
    hasWeather: false,
    averageWeatherTempC: null,
    averageFeelsLikeC: null,
    averageWindSpeedMps: null,
    averageWindGustMps: null,
    prevailingWindDeg: null,
    averageClouds: null,
    headwindPercent: null,
    tailwindPercent: null,
    maxRain: null,
    maxSnow: null,
    averageWatts: null,
    weightedAverageWatts: null,
    maxWatts: null,
    trainingLoad: null,
    intensityPercent: null,
    variabilityIndex: null,
    ftpWatts: null,
    joules: null,
    weightKg: null,
    decouplingPercent: null,
    efficiencyFactor: null,
    trimp: null,
    strainScore: null,
    powerLoad: null,
    hrLoad: null,
    paceLoad: null,
    stanceTimeMs: null,
    verticalOscillationMm: null,
    verticalRatio: null,
    strideLengthMeters: null,
    stanceBalancePercent: null,
    legSpringStiffness: null,
    impactLoadingRate: null,
    zoneSets: [],
    ...overrides,
  };
}

function stat(
  groups: ReturnType<typeof buildStatGroups>,
  groupId: string,
  label: string,
) {
  return groups
    .find((group) => group.id === groupId)
    ?.items.find((item) => item.label === label);
}

describe("buildHeroStats and buildStatGroups", () => {
  it("returns nothing for an activity with no stats", () => {
    const empty = detail({});
    expect(buildHeroStats(empty, "metric")).toEqual([]);
    expect(buildStatGroups(empty, "metric")).toEqual([]);
  });

  it("builds a complete ride stat grid and hides absent groups", () => {
    const ride = detail({
      type: "Ride",
      distanceMeters: 100400,
      movingTimeSeconds: 10800,
      elapsedTimeSeconds: 11400,
      elevationGainMeters: 1420,
      elevationLossMeters: 1410,
      averageSpeedMps: 100400 / 10800,
      maxSpeedMps: 16,
      averageHeartRate: 141,
      maxHeartRate: 176,
      averageCadence: 86.2,
      calories: 2200,
      averageWatts: 182,
      weightedAverageWatts: 205,
      trainingLoad: 310,
      intensityPercent: 87.4,
      ftpWatts: 245,
      joules: 1_965_600,
      weightKg: 72.5,
      trimp: 220.4,
      strainScore: 140.2,
    });

    expect(buildHeroStats(ride, "metric")).toEqual([
      { label: "Distance", value: "100.40 km" },
      { label: "Moving time", value: "3:00:00" },
      { label: "Avg power", value: "182 W" },
      { label: "Training load", value: "310" },
    ]);

    const groups = buildStatGroups(ride, "metric", {
      maxWatts: 410,
      maxCadence: 110,
    });
    expect(groups.map((group) => group.id)).toEqual([
      "overview",
      "heartRate",
      "power",
      "form",
      "load",
    ]);
    expect(stat(groups, "overview", "Distance")).toBeUndefined();
    expect(stat(groups, "overview", "Moving time")).toBeUndefined();
    expect(stat(groups, "overview", "Elapsed time")?.value).toBe("3:10:00");
    expect(stat(groups, "overview", "Avg speed")?.value).toBe("33.5 km/h");
    expect(stat(groups, "overview", "Elevation loss")?.value).toBe("1,410 m");
    expect(stat(groups, "overview", "Calories")?.value).toBe("2200 kcal");
    expect(stat(groups, "heartRate", "Average HR")?.value).toBe("141 bpm");
    expect(stat(groups, "power", "Max power")?.value).toBe("410 W");
    expect(stat(groups, "power", "Normalized power")?.value).toBe("205 W");
    expect(stat(groups, "power", "Intensity factor")).toMatchObject({
      value: "0.87",
      hint: "87% intensity",
    });
    expect(stat(groups, "power", "Variability index")?.value).toBe("1.13");
    expect(stat(groups, "power", "FTP used")?.value).toBe("245 W");
    expect(stat(groups, "power", "Work")?.value).toBe("1966 kJ");
    expect(stat(groups, "power", "Power-to-weight")?.value).toBe(
      "2.51 W/kg",
    );
    expect(stat(groups, "form", "Avg cadence")?.value).toBe("86 rpm");
    expect(stat(groups, "form", "Max cadence")?.value).toBe("110 rpm");
    expect(stat(groups, "load", "Training load")?.value).toBe("310");
    expect(stat(groups, "load", "TRIMP")?.value).toBe("220.4");
    expect(stat(groups, "load", "Strain score")?.value).toBe("140.2");
  });

  it("builds a run stat grid without power and shows cadence in steps per minute", () => {
    const run = detail({
      type: "Run",
      distanceMeters: 5031.5,
      movingTimeSeconds: 1713,
      averageSpeedMps: 2.965,
      maxSpeedMps: 3.788,
      averageHeartRate: 150,
      maxHeartRate: 181,
      averageCadence: 80.42,
      strideLengthMeters: 1.11,
      stanceTimeMs: 253.9,
      verticalOscillationMm: 98.7,
      verticalRatio: 8.9,
      stanceBalancePercent: 49.6,
      intensityPercent: 86.9,
      trainingLoad: 38,
      averageTempC: 22,
    });

    expect(buildHeroStats(run, "metric")).toEqual([
      { label: "Distance", value: "5.03 km" },
      { label: "Moving time", value: "28:33" },
      { label: "Avg HR", value: "150 bpm" },
      { label: "Training load", value: "38" },
    ]);

    const groups = buildStatGroups(run, "metric", {
      maxWatts: null,
      maxCadence: 92,
    });
    expect(groups.map((group) => group.id)).toEqual([
      "overview",
      "heartRate",
      "form",
      "environment",
      "load",
    ]);
    expect(stat(groups, "overview", "Avg pace")?.value).toBe("5:37 /km");
    expect(stat(groups, "overview", "Fastest pace")?.value).toBe("4:24 /km");
    expect(stat(groups, "form", "Avg cadence")?.value).toBe("161 spm");
    expect(stat(groups, "form", "Max cadence")?.value).toBe("184 spm");
    expect(stat(groups, "form", "Stride length")?.value).toBe("111 cm");
    expect(stat(groups, "form", "Ground contact")?.value).toBe("254 ms");
    expect(stat(groups, "form", "Vertical oscillation")?.value).toBe(
      "98.7 mm",
    );
    expect(stat(groups, "form", "Vertical ratio")?.value).toBe("8.9%");
    expect(stat(groups, "form", "Stance balance")?.value).toBe("49.6%");
    expect(stat(groups, "environment", "Temperature")).toMatchObject({
      value: "22°C",
      hint: "From device",
    });
    expect(stat(groups, "load", "Intensity")).toMatchObject({
      value: "87%",
      hint: "IF 0.87",
    });
    expect(stat(groups, "load", "Training load")?.value).toBe("38");
  });

  it("formats imperial distances, speeds, temperatures, and wind", () => {
    const ride = detail({
      type: "Ride",
      distanceMeters: 16093.44,
      averageSpeedMps: 10,
      elevationGainMeters: 100,
      elevationLossMeters: 50,
      averageTempC: 20,
      averageWeatherTempC: 18,
      averageFeelsLikeC: 17,
      averageWindSpeedMps: 5,
      averageWindGustMps: 8,
      prevailingWindDeg: 90,
      headwindPercent: 20,
      tailwindPercent: 35,
      averageClouds: 80,
      maxRain: 2.5,
      maxSnow: 0,
    });
    const groups = buildStatGroups(ride, "imperial");
    expect(stat(groups, "overview", "Distance")).toBeUndefined();
    expect(stat(groups, "overview", "Avg speed")?.value).toBe("22.4 mph");
    expect(stat(groups, "overview", "Elevation gain")?.value).toBe("328 ft");
    expect(stat(groups, "overview", "Elevation loss")?.value).toBe("164 ft");
    expect(stat(groups, "environment", "Temperature")?.value).toBe("68°F");
    expect(stat(groups, "environment", "Weather temperature")?.value).toBe(
      "64°F",
    );
    expect(stat(groups, "environment", "Feels like")?.value).toBe("63°F");
    expect(stat(groups, "environment", "Average wind")).toMatchObject({
      value: "11.2 mph",
      hint: "Gusts 17.9 mph",
    });
    expect(stat(groups, "environment", "Wind direction")).toMatchObject({
      value: "E (90°)",
      hint: "20% headwind · 35% tailwind",
    });
    expect(stat(groups, "environment", "Rain")?.value).toBe("2.5 mm");
    expect(stat(groups, "environment", "Snow")).toBeUndefined();
  });

  it("hides fields with missing values and falls back to elevation when load is absent", () => {
    const session = detail({
      type: "WeightTraining",
      movingTimeSeconds: 1800,
      elevationGainMeters: 20,
    });
    expect(buildHeroStats(session, "metric")).toEqual([
      { label: "Moving time", value: "30:00" },
      { label: "Elevation", value: "20 m" },
    ]);
    const groups = buildStatGroups(session, "metric");
    expect(groups.map((group) => group.id)).toEqual(["overview"]);
    expect(stat(groups, "overview", "Distance")).toBeUndefined();
    expect(stat(groups, "overview", "Calories")).toBeUndefined();
  });
});

describe("formatting helpers", () => {
  it("formats cadence for each sport group", () => {
    expect(formatCadence(83.2, "run")).toBe("166 spm");
    expect(formatCadence(83.2, "walk")).toBe("166 spm");
    expect(formatCadence(30.4, "swim")).toBe("30 spm");
    expect(formatCadence(86.2, "ride")).toBe("86 rpm");
    expect(formatCadence(0, "ride")).toBeNull();
    expect(formatCadence(null, "ride")).toBeNull();
  });

  it("formats interval types and names with sensible fallbacks", () => {
    expect(formatIntervalType("WORK")).toBe("Work");
    expect(formatIntervalType("warm_up")).toBe("Warm Up");
    expect(formatIntervalType(null)).toBeNull();
    const base = {
      id: null,
      type: "WORK",
      label: null,
      startIndex: null,
      endIndex: null,
      startTimeSeconds: null,
      endTimeSeconds: null,
      movingTimeSeconds: null,
      elapsedTimeSeconds: null,
      distanceMeters: null,
      averageSpeedMps: null,
      averageWatts: null,
      weightedAverageWatts: null,
      averageHeartRate: null,
      maxHeartRate: null,
      averageCadence: null,
    };
    expect(getIntervalName({ ...base, label: "  Tempo  " }, 0)).toBe("Tempo");
    expect(getIntervalName(base, 2)).toBe("Work");
    expect(getIntervalName({ ...base, type: null }, 2)).toBe("Lap 3");
  });

  it("formats wind directions with a compass point", () => {
    expect(formatWindDirection(0)).toBe("N (0°)");
    expect(formatWindDirection(225)).toBe("SW (225°)");
    expect(formatWindDirection(359)).toBe("N (359°)");
    expect(formatWindDirection(-45)).toBe("NW (315°)");
    expect(formatWindDirection(null)).toBeNull();
  });

  it("formats heart rate, power, and pace zone ranges", () => {
    const hr: ActivityZoneSet = {
      kind: "heartRate",
      totalSeconds: 100,
      buckets: [],
    };
    const bucket = (
      lower: number | null,
      upper: number | null,
    ): ActivityZoneBucket => ({ zone: 1, seconds: 50, lower, upper });
    expect(formatZoneRange(hr, bucket(null, 142), "metric", "run")).toBe(
      "≤ 142 bpm",
    );
    expect(formatZoneRange(hr, bucket(143, 154), "metric", "run")).toBe(
      "143–154 bpm",
    );

    const power: ActivityZoneSet = {
      kind: "power",
      totalSeconds: 100,
      buckets: [],
    };
    expect(formatZoneRange(power, bucket(null, 165), "metric", "ride")).toBe(
      "< 165 W",
    );
    expect(formatZoneRange(power, bucket(165, 225), "metric", "ride")).toBe(
      "165–225 W",
    );
    expect(formatZoneRange(power, bucket(450, null), "metric", "ride")).toBe(
      "> 450 W",
    );

    const pace: ActivityZoneSet = {
      kind: "pace",
      totalSeconds: 100,
      buckets: [],
      basis: "gap",
    };
    expect(formatZoneRange(pace, bucket(null, 3), "metric", "run")).toBe(
      "Slower than 5:33 /km",
    );
    expect(formatZoneRange(pace, bucket(3, 3.5), "metric", "run")).toBe(
      "5:33–4:46 /km",
    );
    expect(formatZoneRange(pace, bucket(4, null), "metric", "run")).toBe(
      "Faster than 4:10 /km",
    );
    expect(formatZoneRange(pace, bucket(null, 3), "imperial", "run")).toBe(
      "Slower than 8:56 /mi",
    );

    const swimPace: ActivityZoneSet = {
      kind: "pace",
      totalSeconds: 100,
      buckets: [],
      basis: "pace",
      paceUnit: "swim",
    };
    expect(getZoneSetTitle(swimPace)).toBe("Swim pace");
    expect(getZoneSetTitle(pace)).toBe("Pace (grade-adjusted)");
    expect(formatZoneRange(swimPace, bucket(null, 1.5), "imperial", "other")).toBe(
      "Slower than 1:01 /100yd",
    );
    expect(formatZoneRange(swimPace, bucket(1.25, 1.5), "metric", "other")).toBe(
      "1:20–1:07 /100m",
    );
    expect(
      formatZoneRange(swimPace, bucket(1.25, 1.5), "imperial", "other"),
    ).toBe("1:13–1:01 /100yd");
  });
});

function summary(
  id: string,
  startDateLocal: string,
): ActivitySummary {
  return {
    id,
    name: id,
    startDateLocal,
    startDate: `${startDateLocal}Z`,
    type: "Run",
    distanceMeters: 5000,
    movingTimeSeconds: 1500,
    elevationGainMeters: 20,
    averageSpeedMps: 3.3,
    averageHeartRate: 150,
    averageWatts: null,
    trainingLoad: 50,
    limited: false,
  };
}

describe("resolveAdjacentActivities", () => {
  const around = [
    summary("next-close", "2026-12-19T07:00:00"),
    summary("old", "2026-12-16T07:00:00"),
    summary("next-far", "2026-12-22T07:00:00"),
    summary("prev-close", "2026-12-17T18:00:00"),
    summary("current", "2026-12-18T08:00:00"),
  ];

  it("picks the closest older and newer activities by start time", () => {
    const result = resolveAdjacentActivities(
      around,
      "current",
      "2026-12-18T08:00:00",
      "2026-12-18T14:00:00Z",
    );
    expect(result.previous?.id).toBe("prev-close");
    expect(result.next?.id).toBe("next-close");
  });

  it("returns nulls when the current activity has no start time or no neighbours", () => {
    expect(
      resolveAdjacentActivities(around, "current", null, null),
    ).toEqual({ previous: null, next: null });
    expect(
      resolveAdjacentActivities(
        [summary("current", "2026-12-18T08:00:00")],
        "current",
        "2026-12-18T08:00:00",
        null,
      ),
    ).toEqual({ previous: null, next: null });
    expect(resolveAdjacentActivities([], "current", "2026-12-18T08:00:00", null)).toEqual(
      { previous: null, next: null },
    );
  });
});
