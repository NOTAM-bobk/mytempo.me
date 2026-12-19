import { describe, expect, it } from "vitest";
import {
  analyzeStamina,
  buildSplits,
  convertDistance,
  convertPace,
  extractRecentEfforts,
  heartRateByAge,
  parseDurationInput,
  trainingForm,
} from "@/lib/tools";
import type { AthleteCurve } from "@/lib/intervals/types";

describe("parseDurationInput", () => {
  it("reads h:mm:ss, mm:ss, and decimal minutes", () => {
    expect(parseDurationInput("1:00:00")).toBe(3600);
    expect(parseDurationInput("45:30")).toBe(2730);
    expect(parseDurationInput("50")).toBe(3000);
    expect(parseDurationInput("42.5")).toBe(2550);
    expect(parseDurationInput(" 0:59 ")).toBe(59);
  });

  it("rejects empty, zero, and malformed times", () => {
    expect(parseDurationInput("")).toBeNull();
    expect(parseDurationInput("0")).toBeNull();
    expect(parseDurationInput("0:00")).toBeNull();
    expect(parseDurationInput("1:60")).toBeNull();
    expect(parseDurationInput("1:2:3:4")).toBeNull();
    expect(parseDurationInput("abc")).toBeNull();
    expect(parseDurationInput("-5:00")).toBeNull();
  });
});

describe("buildSplits", () => {
  it("builds even kilometre splits with a partial last split", () => {
    const rows = buildSplits(5000, 1500, 1000);
    expect(rows).toHaveLength(5);
    expect(rows.every((row) => Math.abs(row.splitSeconds - 300) < 1e-6)).toBe(
      true,
    );
    expect(rows[4]).toMatchObject({
      index: 5,
      cumulativeMeters: 5000,
      isPartial: false,
    });
    expect(rows[4]?.elapsedSeconds).toBeCloseTo(1500, 6);

    const partial = buildSplits(2500, 750, 1000);
    expect(partial).toHaveLength(3);
    expect(partial[2]).toMatchObject({
      distanceMeters: 500,
      cumulativeMeters: 2500,
      isPartial: true,
    });
    expect(partial[2]?.splitSeconds).toBeCloseTo(150, 6);
    expect(partial[2]?.paceSecondsPerKm).toBeCloseTo(300, 6);
  });

  it("builds 400 m splits for a 5K", () => {
    const rows = buildSplits(5000, 1250, 400);
    expect(rows).toHaveLength(13);
    expect(rows[0]?.splitSeconds).toBeCloseTo(100, 6);
    expect(rows[12]).toMatchObject({
      distanceMeters: 200,
      isPartial: true,
    });
    expect(rows[12]?.elapsedSeconds).toBeCloseTo(1250, 6);
  });

  it("returns no rows for invalid input", () => {
    expect(buildSplits(0, 1500, 1000)).toEqual([]);
    expect(buildSplits(5000, 0, 1000)).toEqual([]);
    expect(buildSplits(5000, 1500, 0)).toEqual([]);
    expect(buildSplits(Number.NaN, 1500, 1000)).toEqual([]);
  });
});

describe("distance and pace conversion", () => {
  it("converts between metric and imperial distance units", () => {
    expect(convertDistance(10, "km", "mi")).toBeCloseTo(6.2137, 3);
    expect(convertDistance(26.2, "mi", "km")).toBeCloseTo(42.16, 1);
    expect(convertDistance(1, "km", "m")).toBe(1000);
    expect(convertDistance(5000, "m", "km")).toBe(5);
    expect(convertDistance(1609.344, "m", "mi")).toBeCloseTo(1, 6);
    expect(convertDistance(1760, "yd", "mi")).toBeCloseTo(1, 6);
    expect(convertDistance(5280, "ft", "mi")).toBeCloseTo(1, 6);
    expect(convertDistance(0, "km", "mi")).toBe(0);
  });

  it("rejects negative and invalid distances", () => {
    expect(convertDistance(-1, "km", "mi")).toBeNull();
    expect(convertDistance(Number.POSITIVE_INFINITY, "km", "mi")).toBeNull();
  });

  it("converts pace per km and per mile", () => {
    expect(convertPace(300, "km", "mi")).toBeCloseTo(482.8, 1);
    expect(convertPace(482.8, "mi", "km")).toBeCloseTo(300, 0);
    expect(convertPace(300, "km", "km")).toBe(300);
    expect(convertPace(0, "km", "mi")).toBeNull();
    expect(convertPace(-5, "km", "mi")).toBeNull();
  });
});

describe("trainingForm", () => {
  it("computes TSB and zone bands", () => {
    const fresh = trainingForm(60, 45);
    expect(fresh?.tsb).toBe(15);
    expect(fresh?.ratioPercent).toBe(25);
    expect(fresh?.zone.id).toBe("fresh");

    expect(trainingForm(50, 20)?.zone.id).toBe("transition");
    expect(trainingForm(50, 48)?.zone.id).toBe("neutral");
    expect(trainingForm(50, 70)?.zone.id).toBe("fatigued");
    expect(trainingForm(50, 85)?.zone.id).toBe("high-risk");
  });

  it("handles boundaries and invalid values", () => {
    expect(trainingForm(50, 45)?.zone.id).toBe("fresh");
    expect(trainingForm(50, 60)?.zone.id).toBe("neutral");
    expect(trainingForm(50, 80)?.zone.id).toBe("fatigued");
    expect(trainingForm(50, 30)?.zone.id).toBe("fresh");
    expect(trainingForm(50, 25)?.zone.id).toBe("transition");
    expect(trainingForm(0, 10)?.ratioPercent).toBeNull();
    expect(trainingForm(-1, 10)).toBeNull();
    expect(trainingForm(10, Number.NaN)).toBeNull();
  });
});

describe("analyzeStamina", () => {
  it("scores an even effort at 100", () => {
    const even = analyzeStamina(1200, 1200);
    expect(even).toMatchObject({
      fadeSeconds: 0,
      splitType: "even",
      score: 100,
      label: "Excellent",
    });
  });

  it("detects a positive split and lowers the score", () => {
    const faded = analyzeStamina(1200, 1320);
    expect(faded?.fadeSeconds).toBe(120);
    expect(faded?.fadePercent).toBeCloseTo(10, 6);
    expect(faded?.splitType).toBe("positive");
    expect(faded?.score).toBe(75);
    expect(faded?.label).toBe("Good");

    const bigFade = analyzeStamina(1200, 1560);
    expect(bigFade?.score).toBe(25);
    expect(bigFade?.label).toBe("Low");
  });

  it("rewards a negative split and caps the score at 100", () => {
    const strong = analyzeStamina(1320, 1200);
    expect(strong?.splitType).toBe("negative");
    expect(strong?.fadePercent).toBeLessThan(0);
    expect(strong?.score).toBe(100);
  });

  it("treats under 1% change as even and rejects invalid input", () => {
    expect(analyzeStamina(1200, 1208)?.splitType).toBe("even");
    expect(analyzeStamina(0, 1200)).toBeNull();
    expect(analyzeStamina(1200, Number.NaN)).toBeNull();
  });
});

describe("heartRateByAge", () => {
  it("uses the Tanaka estimate and percent-of-max zones by default", () => {
    const result = heartRateByAge(40);
    expect(result?.maxHr).toBe(180);
    expect(result?.estimates.map((item) => item.bpm)).toEqual([180, 180, 171]);
    expect(result?.method).toBe("percent");
    expect(result?.zones).toHaveLength(5);
    expect(result?.zones[0]).toMatchObject({
      zone: 1,
      name: "Recovery",
      lowerBpm: 90,
      upperBpm: 108,
    });
    expect(result?.zones[4]).toMatchObject({
      zone: 5,
      lowerBpm: 162,
      upperBpm: 180,
    });
  });

  it("uses the Karvonen method when a resting heart rate is given", () => {
    const result = heartRateByAge(40, 60);
    expect(result?.method).toBe("karvonen");
    expect(result?.zones[0]).toMatchObject({ lowerBpm: 120, upperBpm: 132 });
    expect(result?.zones[4]).toMatchObject({ lowerBpm: 168, upperBpm: 180 });
  });

  it("rejects ages and resting rates outside a sensible range", () => {
    expect(heartRateByAge(4)).toBeNull();
    expect(heartRateByAge(101)).toBeNull();
    expect(heartRateByAge(Number.NaN)).toBeNull();
    expect(heartRateByAge(40, 10)).toBeNull();
    expect(heartRateByAge(40, 175)).toBeNull();
  });
});

describe("effort activity links", () => {
  it("keeps the activity id for each best effort", () => {
    const curve = {
      id: "r.2026-01-01.2026-03-31",
      kind: "pace",
      label: "Pace",
      points: [
        { x: 5000, y: 1350, activityId: "i999" },
        { x: 10000, y: 2810, activityId: null },
      ],
    } as unknown as AthleteCurve;
    const efforts = extractRecentEfforts(curve);
    expect(efforts.find((effort) => effort.id === "5k")?.activityId).toBe(
      "i999",
    );
    expect(efforts.find((effort) => effort.id === "10k")?.activityId).toBeNull();
  });
});
