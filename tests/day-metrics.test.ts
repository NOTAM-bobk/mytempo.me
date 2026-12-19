import { describe, expect, it } from "vitest";
import { emptyGarminDay } from "@/lib/garmin/insights";
import type { WellnessDay } from "@/lib/intervals/types";
import {
  getDayMetricItems,
  mergeDayMetrics,
  metricsFromGarmin,
  metricsFromWellness,
  type DayMetrics,
} from "@/lib/day-metrics";

function wellness(patch: Partial<WellnessDay> = {}): WellnessDay {
  return {
    date: "2026-12-18",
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

describe("day metrics", () => {
  it("merges intervals wellness with Garmin-only fields", () => {
    const merged = mergeDayMetrics(
      metricsFromWellness(
        wellness({ restingHeartRate: 47, hrv: 58, steps: 8412, sleepSeconds: 25_200 }),
      ),
      metricsFromGarmin({
        ...emptyGarminDay("2026-12-18"),
        restingHeartRate: 49,
        hrv: 60,
        steps: 9000,
        floors: 11,
        sleepSeconds: 27_000,
        calories: 2450,
      }),
    );

    expect(merged).toEqual({
      restingHeartRate: 47,
      hrv: 58,
      steps: 8412,
      floors: 11,
      sleepSeconds: 25_200,
      calories: 2450,
    });
  });

  it("returns null when no source has a value and keeps real zero steps", () => {
    expect(mergeDayMetrics(metricsFromWellness(wellness()), null)).toBeNull();
    const merged = mergeDayMetrics({
      restingHeartRate: 0,
      steps: 0,
    });
    expect(merged).toEqual({
      restingHeartRate: null,
      hrv: null,
      steps: 0,
      floors: null,
      sleepSeconds: null,
      calories: null,
    });
  });

  it("formats all six metrics for day cards and day sheets", () => {
    const metrics: DayMetrics = {
      restingHeartRate: 47.4,
      hrv: 57.6,
      steps: 8412,
      floors: 11.2,
      sleepSeconds: 25_500,
      calories: 2450,
    };
    const items = getDayMetricItems(metrics);

    expect(items.map((item) => [item.label, item.value, item.short, item.spoken])).toEqual([
      ["RHR", "47", "47", "47 bpm"],
      ["HRV", "58", "58", "58 ms"],
      ["Steps", "8,412", "8.4k", "8,412"],
      ["Floors", "11", "11", "11"],
      ["Sleep", "7h 5m", "7h05", "7h 5m"],
      ["Cal", "2,450", "2.5k", "2,450 kcal"],
    ]);
    expect(getDayMetricItems(null)).toEqual([]);
  });

  it("shortens five-digit counts for narrow cells", () => {
    const items = getDayMetricItems(
      mergeDayMetrics({ steps: 12_480, calories: 9_760 }),
    );
    expect(items.map((item) => [item.value, item.short])).toEqual([
      ["12,480", "12k"],
      ["9,760", "9.8k"],
    ]);
  });

  it("omits missing metrics from the card instead of showing placeholders", () => {
    const items = getDayMetricItems(
      mergeDayMetrics({ restingHeartRate: 48, sleepSeconds: 28_800 }),
    );
    expect(items.map((item) => item.id)).toEqual([
      "restingHeartRate",
      "sleepSeconds",
    ]);
  });
});
