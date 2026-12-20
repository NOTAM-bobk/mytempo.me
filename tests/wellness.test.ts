import { describe, expect, it } from "vitest";
import type { WellnessDay } from "@/lib/intervals/types";
import {
  buildWellnessSeries,
  formatWellnessAxisTick,
  formatWellnessValue,
} from "@/lib/wellness";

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

describe("buildWellnessSeries", () => {
  it("computes a 7-day rolling average using lookback records", () => {
    const records = [
      wellness("2026-12-12", { hrv: 10 }),
      wellness("2026-12-13", { hrv: 20 }),
      wellness("2026-12-14", { hrv: 30 }),
      wellness("2026-12-15", { hrv: 40 }),
      wellness("2026-12-16", { hrv: 50 }),
      wellness("2026-12-17", { hrv: 60 }),
      wellness("2026-12-18", { hrv: 70 }),
    ];
    const series = buildWellnessSeries(
      records,
      { from: "2026-12-15", to: "2026-12-18" },
      "metric",
    );
    const hrv = series.find((item) => item.id === "hrv")!;
    expect(hrv.points.map((point) => point.date)).toEqual([
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
    ]);
    expect(hrv.points.map((point) => point.value)).toEqual([40, 50, 60, 70]);
    expect(hrv.points.map((point) => point.rolling)).toEqual([25, 30, 35, 40]);
    expect(hrv.latest?.date).toBe("2026-12-18");
    expect(hrv.rolling).toBe(40);
  });

  it("keeps gaps in daily values while the rolling line still shows", () => {
    const records = [
      wellness("2026-12-15", { restingHeartRate: 48 }),
      wellness("2026-12-17", { restingHeartRate: 50 }),
    ];
    const series = buildWellnessSeries(
      records,
      { from: "2026-12-15", to: "2026-12-18" },
      "metric",
    );
    const rhr = series.find((item) => item.id === "restingHeartRate")!;
    expect(rhr.points.map((point) => point.value)).toEqual([48, null, 50, null]);
    expect(rhr.points[1]?.rolling).toBe(48);
    expect(rhr.points[2]?.rolling).toBe(49);
    expect(rhr.points[3]?.rolling).toBe(49);
    expect(rhr.latest?.date).toBe("2026-12-17");
    expect(rhr.rolling).toBe(49);
  });

  it("converts sleep to hours and weight to the selected unit system", () => {
    const records = [
      wellness("2026-12-18", {
        sleepSeconds: 28_800,
        weightKg: 72.5,
        readiness: 82,
      }),
    ];
    const metric = buildWellnessSeries(
      records,
      { from: "2026-12-18", to: "2026-12-18" },
      "metric",
    );
    expect(metric.find((item) => item.id === "sleep")?.latest?.value).toBe(8);
    expect(metric.find((item) => item.id === "weight")?.latest?.value).toBe(
      72.5,
    );
    expect(
      metric.find((item) => item.id === "readiness")?.latest?.value,
    ).toBe(82);

    const imperial = buildWellnessSeries(
      records,
      { from: "2026-12-18", to: "2026-12-18" },
      "imperial",
    );
    expect(imperial.find((item) => item.id === "weight")?.latest?.value).toBe(
      159.84,
    );
  });

  it("returns empty series for metrics without data", () => {
    const series = buildWellnessSeries(
      [wellness("2026-12-18", { hrv: 70 })],
      { from: "2026-12-18", to: "2026-12-18" },
      "metric",
    );
    expect(series.find((item) => item.id === "hrv")?.latest?.value).toBe(70);
    for (const id of [
      "restingHeartRate",
      "sleep",
      "sleepScore",
      "readiness",
      "steps",
      "weight",
    ]) {
      const item = series.find((entry) => entry.id === id)!;
      expect(item.latest).toBeNull();
      expect(item.points).toEqual([]);
    }
  });

  it("starts the all-time range at the first record", () => {
    const series = buildWellnessSeries(
      [
        wellness("2024-03-01", { hrv: 60 }),
        wellness("2024-03-02", { hrv: 62 }),
        wellness("2026-12-18", { hrv: 70 }),
      ],
      { from: "2000-01-01", to: "2026-12-18" },
      "metric",
    );
    const hrv = series.find((item) => item.id === "hrv")!;
    expect(hrv.points[0]?.date).toBe("2024-03-01");
    expect(hrv.points[hrv.points.length - 1]?.date).toBe("2026-12-18");
    expect(hrv.latest?.value).toBe(70);
  });

  it("downsamples long dense series and keeps sparse readings", () => {
    const dense: WellnessDay[] = [];
    const sparse: WellnessDay[] = [];
    const start = Date.UTC(2024, 0, 1);
    for (let index = 0; index < 1000; index += 1) {
      const date = new Date(start + index * 86_400_000)
        .toISOString()
        .slice(0, 10);
      dense.push(wellness(date, { hrv: 50 + (index % 20) }));
      if (index % 200 === 0) sparse.push(wellness(date, { weightKg: 70 + index / 1000 }));
    }
    const range = { from: "2024-01-01", to: "2026-09-26" };

    const denseSeries = buildWellnessSeries(dense, range, "metric");
    const hrv = denseSeries.find((item) => item.id === "hrv")!;
    expect(hrv.points.length).toBeLessThanOrEqual(600);
    expect(hrv.latest?.date).toBe("2026-09-26");

    const sparseSeries = buildWellnessSeries(sparse, range, "metric");
    const weight = sparseSeries.find((item) => item.id === "weight")!;
    const readings = weight.points.filter((point) => point.value !== null);
    expect(readings).toHaveLength(5);
    expect(weight.latest?.date).toBe("2026-03-11");
  });
});

describe("wellness formatting", () => {
  it("formats values, axis ticks, and units", () => {
    expect(formatWellnessValue("hrv", 72.4, "metric")).toBe("72 ms");
    expect(formatWellnessValue("restingHeartRate", 48, "metric")).toBe(
      "48 bpm",
    );
    expect(formatWellnessValue("sleep", 7.5, "metric")).toBe("7h 30m");
    expect(formatWellnessValue("weight", 72.5, "metric")).toBe("72.5 kg");
    expect(formatWellnessValue("weight", 159.84, "imperial")).toBe(
      "159.8 lb",
    );
    expect(formatWellnessValue("readiness", 78.6, "metric")).toBe("79");
    expect(formatWellnessValue("sleepScore", 78.4, "metric")).toBe("78");
    expect(formatWellnessValue("steps", 10432.4, "metric")).toBe("10,432");
    expect(formatWellnessAxisTick("sleep", 7.5, "metric")).toBe("7.5");
    expect(formatWellnessAxisTick("sleep", 10, "metric")).toBe("10");
    expect(formatWellnessAxisTick("sleepScore", 78.4, "metric")).toBe("78");
    expect(formatWellnessAxisTick("steps", 9800, "metric")).toBe("9.8k");
    expect(formatWellnessAxisTick("steps", 12000, "metric")).toBe("12k");
    expect(formatWellnessAxisTick("steps", 850, "metric")).toBe("850");
  });

  it("keeps sleep score and steps as daily readings", () => {
    const series = buildWellnessSeries(
      [wellness("2026-12-18", { sleepScore: 82, steps: 10432 })],
      { from: "2026-12-18", to: "2026-12-18" },
      "metric",
    );
    expect(series.find((item) => item.id === "sleepScore")?.latest?.value).toBe(
      82,
    );
    expect(series.find((item) => item.id === "steps")?.latest?.value).toBe(
      10432,
    );
  });
});
