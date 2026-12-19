import { describe, expect, it } from "vitest";
import { addDays, eachDayKey } from "@/lib/date-keys";
import type { ActivityStreams } from "@/lib/intervals/types";
import {
  detectNegativeSplit,
  detectSilentPrs,
  type SilentPrInput,
} from "@/lib/progress/silentPrs";
import {
  makeActivity,
  makeWellness,
  makeZones,
} from "./helpers/progress-fixtures";

const TODAY = "2026-12-19";

function prInput(overrides: Partial<SilentPrInput> = {}): SilentPrInput {
  return {
    today: TODAY,
    unitSystem: "metric",
    activities: [],
    wellness: [],
    garminDays: [],
    zoneSummaries: [],
    ...overrides,
  };
}

function streams(
  time: number[],
  speed: (number | null)[],
  heartrate: (number | null)[],
): ActivityStreams {
  const nulls = time.map(() => null);
  return {
    originalLength: time.length,
    time,
    distance: nulls,
    watts: nulls,
    heartrate,
    speed,
    cadence: nulls,
    altitude: nulls,
    temp: nulls,
    latitude: nulls,
    longitude: nulls,
  };
}

function evenStreams(
  durationSeconds: number,
  stepSeconds: number,
  speed: [number, number],
  heartrate: [number, number],
): ActivityStreams {
  const count = Math.floor(durationSeconds / stepSeconds) + 1;
  const time = Array.from({ length: count }, (_, index) => index * stepSeconds);
  const midpoint = durationSeconds / 2;
  return streams(
    time,
    time.map((second) => (second < midpoint ? speed[0] : speed[1])),
    time.map((second) => (second < midpoint ? heartrate[0] : heartrate[1])),
  );
}

describe("detectSilentPrs", () => {
  it("finds a 20-minute power PR on a ride and prefers rides over runs", () => {
    const ride = makeActivity({
      id: "r1",
      name: "Sweet spot",
      type: "Ride",
      startDateLocal: "2026-12-10T07:00:00",
      startDate: "2026-12-10T12:00:00Z",
      movingTimeSeconds: 1800,
      distanceMeters: 15000,
      averageSpeedMps: 8,
      averageWatts: 240,
      averageHeartRate: 140,
    });
    const run = makeActivity({
      id: "run1",
      name: "Tempo run",
      type: "Run",
      startDateLocal: "2026-12-11T07:00:00",
      startDate: "2026-12-11T12:00:00Z",
      movingTimeSeconds: 1800,
      distanceMeters: 6000,
      averageSpeedMps: 3.333,
      averageHeartRate: 135,
    });

    const rideOnly = detectSilentPrs(prInput({ activities: [ride] }));
    const power = rideOnly.find((pr) => pr.type === "power_hr_20m");
    expect(power).toMatchObject({
      id: "power_hr_20m:r1",
      title: "Best 20-minute power",
      metricLabel: "240 W @ 140 bpm",
      achievedDateIso: "2026-12-10",
      activityId: "r1",
    });

    const both = detectSilentPrs(prInput({ activities: [run, ride] }));
    expect(
      both.find((pr) => pr.type === "power_hr_20m")?.activityId,
    ).toBe("r1");

    const runOnly = detectSilentPrs(prInput({ activities: [run] }));
    const pace = runOnly.find((pr) => pr.type === "power_hr_20m");
    expect(pace?.title).toBe("Threshold pace at low heart rate");
    expect(pace?.metricLabel).toContain("5:00 /km");
    expect(pace?.metricLabel).toContain("@ 135 bpm");
  });

  it("finds a fastest 5K block inside a normal run and skips race names", () => {
    const run = makeActivity({
      id: "run2",
      name: "Morning run",
      type: "Run",
      startDateLocal: "2026-12-12T07:00:00",
      startDate: "2026-12-12T12:00:00Z",
      movingTimeSeconds: 1800,
      distanceMeters: 6000,
      averageSpeedMps: 3.333,
      averageHeartRate: 140,
    });
    const found = detectSilentPrs(prInput({ activities: [run] })).find(
      (pr) => pr.type === "fastest_5k_block",
    );
    expect(found).toMatchObject({
      id: "fastest_5k_block:run2",
      title: "Fastest 5K block",
      metricLabel: "25:00 · 5:00 /km",
      achievedDateIso: "2026-12-12",
    });

    const raceNamed = makeActivity({
      id: "run3",
      name: "Parkrun 6k",
      type: "Run",
      startDateLocal: "2026-12-12T07:00:00",
      startDate: "2026-12-12T12:00:00Z",
      movingTimeSeconds: 1500,
      distanceMeters: 6000,
      averageSpeedMps: 4,
      averageHeartRate: 150,
    });
    expect(
      detectSilentPrs(prInput({ activities: [raceNamed] })).some(
        (pr) => pr.type === "fastest_5k_block",
      ),
    ).toBe(false);

    const longRun = makeActivity({
      id: "run4",
      name: "Long run",
      type: "Run",
      startDateLocal: "2026-12-12T07:00:00",
      startDate: "2026-12-12T12:00:00Z",
      movingTimeSeconds: 3600,
      distanceMeters: 8000,
      averageSpeedMps: 2.22,
      averageHeartRate: 140,
    });
    expect(
      detectSilentPrs(prInput({ activities: [longRun] })).some(
        (pr) => pr.type === "fastest_5k_block",
      ),
    ).toBe(false);
  });

  it("finds the lowest 7-day resting heart rate when it drops below the prior month", () => {
    const dropDay = addDays(TODAY, -30);
    const wellness = eachDayKey(addDays(TODAY, -59), TODAY).map((day) =>
      makeWellness(day, {
        restingHeartRate: day <= dropDay ? 55 : 50,
      }),
    );
    const found = detectSilentPrs(prInput({ wellness })).find(
      (pr) => pr.type === "lowest_rhr_7d",
    );
    expect(found).toMatchObject({
      id: "lowest_rhr_7d:2026-11-26",
      title: "Lowest 7-day resting heart rate",
      metricLabel: "50 bpm · 7-day average",
      achievedDateIso: "2026-11-26",
    });

    const flat = eachDayKey(addDays(TODAY, -59), TODAY).map((day) =>
      makeWellness(day, { restingHeartRate: 50 }),
    );
    expect(
      detectSilentPrs(prInput({ wellness: flat })).some(
        (pr) => pr.type === "lowest_rhr_7d",
      ),
    ).toBe(false);
  });

  it("finds aerobic efficiency on easy rides and runs", () => {
    const ride = makeActivity({
      id: "ride2",
      name: "Zone 2 ride",
      type: "Ride",
      startDateLocal: "2026-12-13T07:00:00",
      startDate: "2026-12-13T12:00:00Z",
      movingTimeSeconds: 3600,
      distanceMeters: 25000,
      averageSpeedMps: 6.94,
      averageWatts: 180,
      averageHeartRate: 130,
      trainingLoad: 40,
    });
    const ridePrs = detectSilentPrs(
      prInput({
        activities: [ride],
        zoneSummaries: [makeZones("ride2", [{ zone: 2, seconds: 3600 }])],
      }),
    );
    const rideEfficiency = ridePrs.find(
      (pr) => pr.type === "aerobic_efficiency",
    );
    expect(rideEfficiency).toMatchObject({
      id: "aerobic_efficiency:ride2",
      title: "Best aerobic efficiency on a Zone 2 ride",
      metricLabel: "1.38 W/bpm @ 130 bpm",
    });

    const run = makeActivity({
      id: "run5",
      name: "Easy run",
      type: "Run",
      startDateLocal: "2026-12-14T07:00:00",
      startDate: "2026-12-14T12:00:00Z",
      movingTimeSeconds: 3000,
      distanceMeters: 9000,
      averageSpeedMps: 3,
      averageHeartRate: 150,
      trainingLoad: 45,
    });
    const runPrs = detectSilentPrs(prInput({ activities: [run] }));
    const runEfficiency = runPrs.find(
      (pr) => pr.type === "aerobic_efficiency",
    );
    expect(runEfficiency).toMatchObject({
      id: "aerobic_efficiency:run5",
      title: "Best aerobic efficiency on a Zone 2 run",
      metricLabel: "1.20 m/beat @ 150 bpm",
    });
  });

  it("ignores limited activities and sorts results newest first", () => {
    const limited = makeActivity({
      id: "limited1",
      type: "Ride",
      limited: true,
      movingTimeSeconds: 1800,
      averageWatts: 300,
      averageHeartRate: 140,
      startDateLocal: "2026-12-10T07:00:00",
    });
    expect(detectSilentPrs(prInput({ activities: [limited] }))).toEqual([]);

    const older = makeActivity({
      id: "run-a",
      name: "Easy run",
      type: "Run",
      startDateLocal: "2026-12-05T07:00:00",
      startDate: "2026-12-05T12:00:00Z",
      movingTimeSeconds: 1800,
      distanceMeters: 6000,
      averageSpeedMps: 3.333,
      averageHeartRate: 140,
    });
    const newer = makeActivity({
      id: "run-b",
      name: "Morning run",
      type: "Run",
      startDateLocal: "2026-12-12T07:00:00",
      startDate: "2026-12-12T12:00:00Z",
      movingTimeSeconds: 1500,
      distanceMeters: 5100,
      averageSpeedMps: 3.4,
      averageHeartRate: 140,
    });
    const prs = detectSilentPrs(prInput({ activities: [older, newer] }));
    expect(prs.length).toBeGreaterThan(1);
    for (let index = 1; index < prs.length; index += 1) {
      expect(
        prs[index - 1]!.achievedDateIso.localeCompare(
          prs[index]!.achievedDateIso,
        ),
      ).toBeGreaterThanOrEqual(0);
    }
  });
});

describe("detectNegativeSplit", () => {
  it("detects a faster second half with controlled heart rate", () => {
    const result = detectNegativeSplit(
      evenStreams(2400, 10, [3.0, 3.05], [140, 141]),
    );
    expect(result.detected).toBe(true);
    expect(result.firstHalfSpeedMps).toBeCloseTo(3.0, 2);
    expect(result.secondHalfSpeedMps).toBeCloseTo(3.05, 2);
    expect(result.secondHalfHeartRate).toBeLessThanOrEqual(
      (result.firstHalfHeartRate ?? 0) + 2,
    );
  });

  it("rejects a faster second half when heart rate drifts too high", () => {
    const result = detectNegativeSplit(
      evenStreams(2400, 10, [3.0, 3.2], [140, 148]),
    );
    expect(result.detected).toBe(false);
  });

  it("rejects even or positive splits", () => {
    expect(
      detectNegativeSplit(evenStreams(2400, 10, [3.0, 3.0], [140, 140]))
        .detected,
    ).toBe(false);
    expect(
      detectNegativeSplit(evenStreams(2400, 10, [3.1, 3.0], [140, 140]))
        .detected,
    ).toBe(false);
  });

  it("requires at least 20 minutes and enough stream samples", () => {
    const short = detectNegativeSplit(
      evenStreams(1000, 10, [3.0, 3.1], [140, 140]),
    );
    expect(short.detected).toBe(false);

    const sparse = detectNegativeSplit(
      streams(
        [0, 600, 1200, 1800, 2400],
        [3, 3, 3.1, 3.1, 3.1],
        [140, 140, 140, 140, 140],
      ),
    );
    expect(sparse.detected).toBe(false);
  });
});
