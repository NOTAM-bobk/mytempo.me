import { describe, expect, it } from "vitest";
import {
  buildPaceBand,
  buildTrackSplits,
  CLIMB_OXYGEN_COST,
  estimateVdot,
  getTrainingPaces,
  gradeAdjustedPace,
  runningCalories,
  runningMets,
  RUNNING_MET_ANCHORS,
  trackLapMeters,
  TRACK_LANES,
  TRACK_SPLIT_ROW_LIMIT,
} from "@/lib/running-tools";
import { formatPace } from "@/lib/units";

describe("estimateVdot", () => {
  it("matches published Daniels values", () => {
    // 5K in 20:00 is about VDOT 49.8; a 4:00 marathon is VDOT 37.9.
    const fiveK = estimateVdot(5000, 1200);
    expect(fiveK).not.toBeNull();
    expect(fiveK ?? 0).toBeCloseTo(49.81, 1);

    const marathon = estimateVdot(42195, 4 * 3600);
    expect(marathon).not.toBeNull();
    expect(marathon ?? 0).toBeCloseTo(37.9, 1);
  });

  it("rejects distances, times, and scores outside the usable range", () => {
    expect(estimateVdot(400, 90)).toBeNull();
    expect(estimateVdot(5000, 0)).toBeNull();
    expect(estimateVdot(5000, 60)).toBeNull();
    expect(estimateVdot(Number.NaN, 1200)).toBeNull();
    expect(estimateVdot(5000, 86_401)).toBeNull();
    expect(estimateVdot(200_000, 7200)).toBeNull();
  });
});

describe("getTrainingPaces", () => {
  it("builds five ordered pace bands from a race result", () => {
    const result = getTrainingPaces(5000, 1200);
    expect(result).not.toBeNull();
    expect(result?.zones.map((zone) => zone.id)).toEqual([
      "easy",
      "steady",
      "threshold",
      "interval",
      "speed",
    ]);
    for (const zone of result?.zones ?? []) {
      expect(zone.percentLow).toBeLessThan(zone.percentHigh);
      expect(zone.fastSecondsPerKm).toBeLessThan(zone.slowSecondsPerKm);
    }

    const easy = result?.zones.find((zone) => zone.id === "easy");
    expect(formatPace(easy?.fastSecondsPerKm, "metric")).toBe("4:54 /km");
    expect(formatPace(easy?.slowSecondsPerKm, "metric")).toBe("5:53 /km");

    const threshold = result?.zones.find((zone) => zone.id === "threshold");
    expect(formatPace(threshold?.fastSecondsPerKm, "metric")).toBe("4:16 /km");

    const interval = result?.zones.find((zone) => zone.id === "interval");
    expect(formatPace(interval?.fastSecondsPerKm, "metric")).toBe("3:51 /km");

    expect(result?.racePaceSecondsPerKm).toBeCloseTo(240, 6);
  });

  it("returns equivalent race times that agree with the entered race", () => {
    const result = getTrainingPaces(5000, 1200);
    expect(result?.equivalents.map((race) => race.id)).toEqual([
      "5k",
      "10k",
      "half",
      "marathon",
    ]);
    const fiveK = result?.equivalents.find((race) => race.id === "5k");
    expect(fiveK?.timeSeconds ?? 0).toBeCloseTo(1200, 0);
    const tenK = result?.equivalents.find((race) => race.id === "10k");
    expect(tenK?.timeSeconds ?? 0).toBeCloseTo(2488, 0);
    const marathon = result?.equivalents.find((race) => race.id === "marathon");
    expect(marathon?.timeSeconds ?? 0).toBeGreaterThan(10_000);
  });

  it("returns null for invalid race results", () => {
    expect(getTrainingPaces(200, 60)).toBeNull();
    expect(getTrainingPaces(5000, 0)).toBeNull();
    expect(getTrainingPaces(5000, 60)).toBeNull();
  });
});

describe("gradeAdjustedPace", () => {
  it("turns a hilly 10K into a faster flat equivalent", () => {
    const loop = gradeAdjustedPace({
      distanceMeters: 10_000,
      timeSeconds: 3000,
      elevationGainMeters: 100,
      uphillOnly: false,
    });
    expect(loop).not.toBeNull();
    expect(loop?.actualPaceSecondsPerKm).toBeCloseTo(300, 6);
    expect(loop?.isFlat).toBe(false);
    expect(formatPace(loop?.gapSecondsPerKm, "metric")).toBe("4:51 /km");
    expect(loop?.paceDeltaSecondsPerKm ?? 0).toBeGreaterThan(8);
    expect(loop?.extraOxygenPercent ?? 0).toBeCloseTo(4, 1);
    expect(loop?.flatEquivalentSeconds ?? 0).toBeLessThan(2950);

    const uphill = gradeAdjustedPace({
      distanceMeters: 10_000,
      timeSeconds: 3000,
      elevationGainMeters: 100,
      uphillOnly: true,
    });
    expect(uphill?.extraOxygenPercent ?? 0).toBeCloseTo(7.28, 1);
    expect(formatPace(uphill?.gapSecondsPerKm, "metric")).toBe("4:43 /km");
    expect(uphill?.flatEquivalentSeconds ?? 0).toBeLessThan(
      loop?.flatEquivalentSeconds ?? 0,
    );

    // The loop climb is charged at 55% of the uphill-only cost.
    expect(uphill?.extraOxygenPercent ?? 0).toBeCloseTo(
      (loop?.extraOxygenPercent ?? 0) / 0.55,
      4,
    );
  });

  it("leaves a flat run unchanged", () => {
    const flat = gradeAdjustedPace({
      distanceMeters: 10_000,
      timeSeconds: 3000,
      elevationGainMeters: 0,
      uphillOnly: false,
    });
    expect(flat?.isFlat).toBe(true);
    expect(flat?.gapSecondsPerKm ?? 0).toBeCloseTo(300, 6);
    expect(flat?.flatEquivalentSeconds ?? 0).toBeCloseTo(3000, 4);
    expect(flat?.paceDeltaSecondsPerKm ?? 1).toBeCloseTo(0, 6);
    expect(flat?.extraOxygenPercent ?? 1).toBe(0);
    expect(CLIMB_OXYGEN_COST).toBe(1.31);
  });

  it("rejects invalid input", () => {
    expect(
      gradeAdjustedPace({
        distanceMeters: 0,
        timeSeconds: 3000,
        elevationGainMeters: 0,
        uphillOnly: false,
      }),
    ).toBeNull();
    expect(
      gradeAdjustedPace({
        distanceMeters: 5000,
        timeSeconds: 1500,
        elevationGainMeters: -10,
        uphillOnly: false,
      }),
    ).toBeNull();
    expect(
      gradeAdjustedPace({
        distanceMeters: 5000,
        timeSeconds: 1500,
        elevationGainMeters: 6000,
        uphillOnly: false,
      }),
    ).toBeNull();
    expect(
      gradeAdjustedPace({
        distanceMeters: 5000,
        timeSeconds: 30,
        elevationGainMeters: 0,
        uphillOnly: false,
      }),
    ).toBeNull();
  });
});

describe("track splits", () => {
  it("uses World Athletics lane lengths", () => {
    expect(TRACK_LANES).toHaveLength(8);
    expect(trackLapMeters(1)).toBe(400);
    expect(trackLapMeters(2)).toBeCloseTo(407.67, 2);
    expect(trackLapMeters(3)).toBeCloseTo(415.33, 2);
    expect(trackLapMeters(8)).toBeCloseTo(453.66, 2);
    expect(trackLapMeters(9)).toBeNull();
    expect(trackLapMeters(1.5)).toBeNull();
  });

  it("splits a 5K in lane 1 into 12.5 laps", () => {
    const result = buildTrackSplits(5000, 1200, 1);
    expect(result).not.toBeNull();
    expect(result?.laps).toBe(12.5);
    expect(result?.lapMeters).toBe(400);
    expect(result?.split400Seconds).toBeCloseTo(96, 6);
    expect(result?.lapSeconds).toBeCloseTo(96, 6);
    expect(result?.rows).toHaveLength(13);
    expect(result?.rows[0]).toMatchObject({
      lap: 1,
      distanceMeters: 400,
      cumulativeMeters: 400,
      isPartial: false,
    });
    expect(result?.rows[12]).toMatchObject({
      lap: 13,
      distanceMeters: 200,
      cumulativeMeters: 5000,
      isPartial: true,
    });
    expect(result?.rows[12]?.elapsedSeconds).toBeCloseTo(1200, 6);
    expect(result?.truncated).toBe(false);
  });

  it("uses the longer lap for outer lanes and marks a partial last lap", () => {
    const result = buildTrackSplits(5000, 1200, 2);
    expect(result?.lapMeters).toBeCloseTo(407.67, 2);
    expect(result?.laps ?? 0).toBeCloseTo(5000 / 407.67, 5);
    expect(result?.lapSeconds ?? 0).toBeCloseTo((1200 * 407.67) / 5000, 4);
    expect(result?.rows).toHaveLength(13);
    expect(result?.rows[12]?.distanceMeters ?? 0).toBeCloseTo(
      5000 - 12 * 407.67,
      2,
    );
    expect(result?.rows[12]?.isPartial).toBe(true);
  });

  it("caps very long distances and rejects invalid input", () => {
    const long = buildTrackSplits(100_000, 36_000, 1);
    expect(long?.laps).toBe(250);
    expect(long?.rows).toHaveLength(TRACK_SPLIT_ROW_LIMIT);
    expect(long?.truncated).toBe(true);

    expect(buildTrackSplits(5000, 1200, 9)).toBeNull();
    expect(buildTrackSplits(5000, 0, 1)).toBeNull();
    expect(buildTrackSplits(5, 60, 1)).toBeNull();
    expect(buildTrackSplits(Number.NaN, 60, 1)).toBeNull();
  });
});

describe("pace band", () => {
  it("builds even marathon markers with a half and a partial finish split", () => {
    const band = buildPaceBand({
      distanceMeters: 42_195,
      timeSeconds: 4 * 3600,
      splitMeters: 5000,
      strategy: "even",
      includeHalfway: true,
    });
    expect(band).not.toBeNull();
    expect(band?.splits).toHaveLength(9);
    expect(band?.splits[0]?.elapsedSeconds ?? 0).toBeCloseTo(
      (14_400 * 5000) / 42_195,
      4,
    );
    const last = band?.splits[8];
    expect(last?.distanceMeters ?? 0).toBeCloseTo(2_195, 6);
    expect(last?.cumulativeMeters).toBe(42_195);
    expect(last?.elapsedSeconds).toBe(14_400);

    expect(band?.markers).toHaveLength(10);
    const halfway = band?.markers.find((marker) => marker.kind === "halfway");
    expect(halfway?.distanceMeters ?? 0).toBeCloseTo(21_097.5, 4);
    expect(halfway?.elapsedSeconds ?? 0).toBeCloseTo(7200, 6);
    const finish = band?.markers.find((marker) => marker.kind === "finish");
    expect(finish?.distanceMeters).toBe(42_195);
    expect(finish?.elapsedSeconds).toBe(14_400);
    const distances = (band?.markers ?? []).map((marker) => marker.distanceMeters);
    expect(distances).toEqual([...distances].sort((a, b) => a - b));
    expect(band?.averagePaceSecondsPerKm ?? 0).toBeCloseTo(14_400 / 42.195, 4);
  });

  it("marks a halfway that lands on a regular split without duplicating it", () => {
    const band = buildPaceBand({
      distanceMeters: 10_000,
      timeSeconds: 3600,
      splitMeters: 5000,
      strategy: "even",
      includeHalfway: true,
    });
    expect(band?.markers).toHaveLength(2);
    expect(band?.markers[0]).toMatchObject({
      kind: "halfway",
      distanceMeters: 5000,
    });
    expect(band?.markers[0]?.elapsedSeconds ?? 0).toBeCloseTo(1800, 6);
    expect(band?.markers[1]).toMatchObject({
      kind: "finish",
      distanceMeters: 10_000,
    });

    const withoutHalfway = buildPaceBand({
      distanceMeters: 10_000,
      timeSeconds: 3600,
      splitMeters: 5000,
      strategy: "even",
      includeHalfway: false,
    });
    expect(withoutHalfway?.markers).toHaveLength(2);
    expect(withoutHalfway?.markers.map((marker) => marker.kind)).toEqual([
      "split",
      "finish",
    ]);
  });

  it("shifts the halfway time for negative and positive splits", () => {
    const even = buildPaceBand({
      distanceMeters: 42_195,
      timeSeconds: 14_400,
      splitMeters: 5000,
      strategy: "even",
    });
    const negative = buildPaceBand({
      distanceMeters: 42_195,
      timeSeconds: 14_400,
      splitMeters: 5000,
      strategy: "negative",
    });
    const positive = buildPaceBand({
      distanceMeters: 42_195,
      timeSeconds: 14_400,
      splitMeters: 5000,
      strategy: "positive",
    });

    const halfwayOf = (band: typeof even) =>
      band?.markers.find((marker) => marker.kind === "halfway")?.elapsedSeconds ??
      0;
    expect(halfwayOf(negative)).toBeCloseTo(14_400 / 1.98, 4);
    expect(halfwayOf(even)).toBeCloseTo(7200, 6);
    expect(halfwayOf(positive)).toBeCloseTo(14_400 - 14_400 / 1.98, 4);

    // The negative split closes faster; the positive split fades.
    const firstTwoHours = (band: typeof even) =>
      band?.markers.find(
        (marker) =>
          marker.kind === "halfway" &&
          Math.abs(marker.distanceMeters - 21_097.5) < 5,
      )?.elapsedSeconds ?? 0;
    expect(firstTwoHours(negative)).toBeGreaterThan(firstTwoHours(positive));

    for (const band of [even, negative, positive]) {
      const finish = band?.markers.find((marker) => marker.kind === "finish");
      expect(finish?.elapsedSeconds).toBe(14_400);
      const last = band?.splits[band.splits.length - 1];
      expect(last?.elapsedSeconds).toBe(14_400);
    }
  });

  it("rejects distances with too many markers or invalid input", () => {
    expect(
      buildPaceBand({
        distanceMeters: 200_000,
        timeSeconds: 36_000,
        splitMeters: 1000,
        strategy: "even",
      }),
    ).toBeNull();
    expect(
      buildPaceBand({
        distanceMeters: 500,
        timeSeconds: 120,
        splitMeters: 1000,
        strategy: "even",
      }),
    ).toBeNull();
    expect(
      buildPaceBand({
        distanceMeters: 10_000,
        timeSeconds: 30,
        splitMeters: 1000,
        strategy: "even",
      }),
    ).toBeNull();
  });
});

describe("running calories", () => {
  it("uses the 2024 Compendium running MET anchors with interpolation", () => {
    expect(RUNNING_MET_ANCHORS).toHaveLength(18);
    const first = RUNNING_MET_ANCHORS[0];
    const last = RUNNING_MET_ANCHORS[RUNNING_MET_ANCHORS.length - 1];
    expect(runningMets(first.mph * 1.609344)).toBeCloseTo(first.mets, 6);
    expect(last).toBeDefined();
    if (last) {
      expect(runningMets(last.mph * 1.609344)).toBeCloseTo(last.mets, 6);
    }
    expect(runningMets(1)).toBe(3.3);
    expect(runningMets(40)).toBe(23);
    // Midway between the 7.0 mph (11.0) and 7.5 mph (11.8) anchors.
    expect(runningMets(7.25 * 1.609344)).toBeCloseTo(11.4, 5);
    expect(runningMets(0)).toBeNull();
    expect(runningMets(Number.NaN)).toBeNull();
  });

  it("estimates flat running calories from weight, pace, and time", () => {
    const result = runningCalories({
      weightKg: 70,
      distanceMeters: 10_000,
      timeSeconds: 2700,
    });
    expect(result).not.toBeNull();
    expect(result?.speedKmh ?? 0).toBeCloseTo(13.333, 2);
    expect(result?.flatMets ?? 0).toBeCloseTo(12.237, 2);
    expect(result?.flatKcal ?? 0).toBeCloseTo(642.5, 1);
    expect(result?.climbKcal).toBe(0);
    expect(result?.totalKcal ?? 0).toBeCloseTo(642.5, 1);
    expect(result?.netKcal ?? 0).toBeCloseTo(642.5 - 52.5, 1);
    expect(result?.kilojoules ?? 0).toBeCloseTo(
      (result?.totalKcal ?? 0) * 4.184,
      6,
    );
    expect(result?.mets ?? 0).toBeCloseTo(12.237, 2);
    expect(result?.paceSecondsPerKm ?? 0).toBeCloseTo(270, 6);
  });

  it("adds climb energy and credits the descent on looped hills", () => {
    const loop = runningCalories({
      weightKg: 70,
      distanceMeters: 10_000,
      timeSeconds: 2700,
      elevationGainMeters: 100,
      uphillOnly: false,
    });
    const uphill = runningCalories({
      weightKg: 70,
      distanceMeters: 10_000,
      timeSeconds: 2700,
      elevationGainMeters: 100,
      uphillOnly: true,
    });
    const expectedUphill = (CLIMB_OXYGEN_COST * 100 * 70 * 5) / 1000;
    expect(uphill?.climbKcal ?? 0).toBeCloseTo(expectedUphill, 6);
    expect(loop?.climbKcal ?? 0).toBeCloseTo(expectedUphill * 0.55, 6);
    expect(loop?.totalKcal ?? 0).toBeCloseTo(
      (loop?.flatKcal ?? 0) + (loop?.climbKcal ?? 0),
      6,
    );
    expect(uphill?.totalKcal ?? 0).toBeGreaterThan(loop?.totalKcal ?? 0);
    expect(loop?.mets ?? 0).toBeGreaterThan(loop?.flatMets ?? 0);
  });

  it("rejects invalid weight, speed, and climb values", () => {
    expect(
      runningCalories({ weightKg: 10, distanceMeters: 10_000, timeSeconds: 2700 }),
    ).toBeNull();
    expect(
      runningCalories({ weightKg: 70, distanceMeters: 10_000, timeSeconds: 14_400 }),
    ).toBeNull();
    expect(
      runningCalories({
        weightKg: 70,
        distanceMeters: 5000,
        timeSeconds: 1500,
        elevationGainMeters: 6000,
      }),
    ).toBeNull();
    // A climb as large as the run needs more oxygen than the effort ceiling.
    expect(
      runningCalories({
        weightKg: 70,
        distanceMeters: 10_000,
        timeSeconds: 2700,
        elevationGainMeters: 10_000,
      }),
    ).toBeNull();
    expect(
      runningCalories({
        weightKg: 70,
        distanceMeters: 10_000,
        timeSeconds: 2700,
        elevationGainMeters: 10_000,
        uphillOnly: true,
      }),
    ).toBeNull();
    expect(
      runningCalories({ weightKg: 70, distanceMeters: 10_000, timeSeconds: 0 }),
    ).toBeNull();
    expect(
      runningCalories({
        weightKg: 70,
        distanceMeters: Number.NaN,
        timeSeconds: 2700,
      }),
    ).toBeNull();
  });
});
