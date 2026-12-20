import { describe, expect, it } from "vitest";
import {
  buildLifetimeTotals,
  formatLifetimeCount,
  formatLifetimeDistance,
  formatLifetimeDuration,
  formatLifetimeElevation,
  formatLifetimeSince,
} from "@/lib/lifetime";
import type { ActivitySummary, WellnessDay } from "@/lib/intervals/types";

function activity(
  id: string,
  date: string,
  patch: Partial<ActivitySummary> = {},
): ActivitySummary {
  return {
    id,
    name: id,
    startDateLocal: `${date}T07:00:00`,
    startDate: `${date}T12:00:00Z`,
    type: "Run",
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

const TODAY = "2026-12-18";

describe("buildLifetimeTotals", () => {
  it("adds up every activity and wellness day on record", () => {
    const totals = buildLifetimeTotals({
      today: TODAY,
      activities: [
        activity("run-1", "2026-12-01", {
          name: "Easy run",
          distanceMeters: 10_000,
          movingTimeSeconds: 3_600,
          elevationGainMeters: 120,
          trainingLoad: 60,
        }),
        activity("ride-1", "2026-12-02", {
          name: "Long ride",
          type: "Ride",
          distanceMeters: 30_000,
          movingTimeSeconds: 5_400,
          elevationGainMeters: 400,
          trainingLoad: 90,
        }),
        activity("strava", "2026-12-03", {
          name: "Limited",
          distanceMeters: 99_999,
          movingTimeSeconds: 9_999,
          trainingLoad: 999,
          limited: true,
        }),
        activity("run-2", "2026-12-08", {
          name: "Long run",
          distanceMeters: 21_000,
          movingTimeSeconds: 7_200,
          elevationGainMeters: 150,
          trainingLoad: 100,
        }),
        activity("strength-1", "2026-12-09", {
          name: "Gym",
          type: "WeightTraining",
          distanceMeters: 0,
          movingTimeSeconds: 1_800,
          trainingLoad: 25,
        }),
        activity("future", "2026-12-20", {
          distanceMeters: 50_000,
          movingTimeSeconds: 9_000,
          trainingLoad: 500,
        }),
      ],
      wellness: [
        wellness("2026-12-01", { steps: 8_000, sleepSeconds: 28_800 }),
        wellness("2026-12-02", { steps: 12_000, sleepSeconds: 25_200 }),
        wellness("2026-12-03", { steps: 10_000 }),
        wellness("2026-12-03", { steps: 99_999, sleepSeconds: 3_600 }),
        wellness("2026-12-04", { sleepSeconds: 27_000 }),
        wellness("2026-12-19", { steps: 50_000, sleepSeconds: 30_000 }),
      ],
      weekStartsOn: 1,
    });

    expect(totals.hasData).toBe(true);
    expect(totals.activityCount).toBe(4);
    expect(totals.distanceMeters).toBe(61_000);
    expect(totals.movingTimeSeconds).toBe(18_000);
    expect(totals.elevationGainMeters).toBe(670);
    expect(totals.trainingLoad).toBe(275);
    expect(totals.steps).toBe(30_000);
    expect(totals.stepDays).toBe(3);
    expect(totals.sleepSeconds).toBe(81_000);
    expect(totals.sleepDays).toBe(3);
    expect(totals.firstActivityDate).toBe("2026-12-01");
    expect(totals.lastActivityDate).toBe("2026-12-09");
    expect(totals.firstWellnessDate).toBe("2026-12-01");
    expect(totals.longestDistance).toMatchObject({
      id: "ride-1",
      name: "Long ride",
      date: "2026-12-02",
      distanceMeters: 30_000,
    });
    expect(totals.longestDuration).toMatchObject({
      id: "run-2",
      movingTimeSeconds: 7_200,
    });
    expect(totals.biggestWeek).toEqual({
      weekStart: "2026-11-30",
      distanceMeters: 40_000,
      movingTimeSeconds: 9_000,
    });
  });

  it("returns an empty summary without data", () => {
    const totals = buildLifetimeTotals({
      today: TODAY,
      activities: [],
      wellness: [],
    });
    expect(totals.hasData).toBe(false);
    expect(totals.activityCount).toBe(0);
    expect(totals.distanceMeters).toBe(0);
    expect(totals.steps).toBeNull();
    expect(totals.sleepSeconds).toBeNull();
    expect(totals.firstActivityDate).toBeNull();
    expect(totals.longestDistance).toBeNull();
    expect(totals.biggestWeek).toBeNull();
  });

  it("handles wellness-only data", () => {
    const totals = buildLifetimeTotals({
      today: TODAY,
      activities: [],
      wellness: [
        wellness("2026-12-17", { steps: 0 }),
        wellness("2026-12-18", { steps: 5_000 }),
      ],
    });
    expect(totals.hasData).toBe(true);
    expect(totals.activityCount).toBe(0);
    expect(totals.steps).toBe(5_000);
    expect(totals.stepDays).toBe(2);
    expect(totals.sleepSeconds).toBeNull();
    expect(totals.firstWellnessDate).toBe("2026-12-17");
  });

  it("uses the week start preference for the biggest week", () => {
    const activities = [
      activity("sun", "2026-12-06", {
        distanceMeters: 30_000,
        movingTimeSeconds: 5_000,
      }),
      activity("mon", "2026-12-07", {
        distanceMeters: 20_000,
        movingTimeSeconds: 4_000,
      }),
      activity("tue", "2026-12-08", {
        distanceMeters: 5_000,
        movingTimeSeconds: 1_000,
      }),
    ];
    const mondayStart = buildLifetimeTotals({
      today: TODAY,
      activities,
      wellness: [],
      weekStartsOn: 1,
    });
    expect(mondayStart.biggestWeek).toEqual({
      weekStart: "2026-11-30",
      distanceMeters: 30_000,
      movingTimeSeconds: 5_000,
    });

    const sundayStart = buildLifetimeTotals({
      today: TODAY,
      activities,
      wellness: [],
      weekStartsOn: 0,
    });
    expect(sundayStart.biggestWeek).toEqual({
      weekStart: "2026-12-06",
      distanceMeters: 55_000,
      movingTimeSeconds: 10_000,
    });
  });
});

describe("lifetime formatting", () => {
  it("formats long distances, durations, and elevation", () => {
    expect(formatLifetimeDistance(12_480_000, "metric")).toBe("12,480 km");
    expect(formatLifetimeDistance(12_480_000, "imperial")).toBe("7,755 mi");
    expect(formatLifetimeDuration(0)).toBe("0m");
    expect(formatLifetimeDuration(3_600)).toBe("1h");
    expect(formatLifetimeDuration(5_400)).toBe("1h 30m");
    expect(formatLifetimeDuration(1_483_200)).toBe("412h");
    expect(formatLifetimeDuration(3_600 * 1_204 + 1_800)).toBe("1,204h");
    expect(formatLifetimeDuration(59 * 60 + 40)).toBe("1h");
    expect(formatLifetimeElevation(12_480, "metric")).toBe("12,480 m");
    expect(formatLifetimeElevation(1_000, "imperial")).toBe("3,281 ft");
    expect(formatLifetimeCount(12_480.4)).toBe("12,480");
    expect(formatLifetimeCount(0)).toBe("0");
  });

  it("uses the earliest activity or wellness month for the since label", () => {
    expect(
      formatLifetimeSince({
        firstActivityDate: "2019-03-04",
        firstWellnessDate: "2018-01-02",
      }),
    ).toBe("January 2018");
    expect(
      formatLifetimeSince({
        firstActivityDate: "2019-03-04",
        firstWellnessDate: null,
      }),
    ).toBe("March 2019");
    expect(
      formatLifetimeSince({ firstActivityDate: null, firstWellnessDate: null }),
    ).toBeNull();
  });
});
