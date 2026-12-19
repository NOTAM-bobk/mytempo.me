import { describe, expect, it } from "vitest";
import {
  buildActivityHighlights,
  buildBestEfforts,
  findBestPowerWindow,
  findFastestDistanceWindow,
} from "@/lib/activity-analytics";
import type {
  ActivityDetail,
  ActivityStreams,
} from "@/lib/intervals/types";

function detail(
  patch: Partial<ActivityDetail> & { id: string },
): ActivityDetail {
  return {
    name: "Workout",
    description: null,
    startDateLocal: "2026-12-15T07:00:00",
    startDate: "2026-12-15T12:00:00Z",
    type: "Ride",
    subType: null,
    trainer: false,
    commute: false,
    race: false,
    limited: false,
    deviceName: null,
    distanceMeters: 10_000,
    movingTimeSeconds: 3_600,
    elapsedTimeSeconds: 3_600,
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
    ...patch,
  };
}

function makeStreams(
  time: number[],
  patch: Partial<ActivityStreams> = {},
): ActivityStreams {
  const blank = (): null[] => time.map(() => null);
  return {
    originalLength: time.length,
    time,
    distance: blank(),
    watts: blank(),
    heartrate: blank(),
    speed: blank(),
    cadence: blank(),
    altitude: blank(),
    temp: blank(),
    latitude: blank(),
    longitude: blank(),
    ...patch,
  };
}

describe("buildActivityHighlights", () => {
  it("adds efficiency, climb, load rate, and energy rate for a ride", () => {
    const highlights = buildActivityHighlights(
      detail({
        id: "ride",
        averageWatts: 250,
        averageHeartRate: 150,
        elevationGainMeters: 500,
        trainingLoad: 100,
        calories: 720,
      }),
      "metric",
    );
    expect(highlights.map((item) => item.id)).toEqual([
      "efficiency",
      "climb",
      "load-rate",
      "energy-rate",
    ]);
    expect(highlights[0]).toMatchObject({
      label: "Power per heartbeat",
      value: "1.67 W/bpm",
    });
    expect(highlights[1]).toMatchObject({
      label: "Climb per km",
      value: "50.0 m/km",
    });
    expect(highlights[2]).toMatchObject({ value: "100.0 /h" });
    expect(highlights[3]).toMatchObject({ value: "720 kcal/h" });
  });

  it("uses imperial climb units and speed efficiency when power is missing", () => {
    const imperial = buildActivityHighlights(
      detail({
        id: "run",
        type: "Run",
        averageSpeedMps: 3.2,
        averageHeartRate: 160,
        elevationGainMeters: 100,
      }),
      "imperial",
    );
    expect(imperial[0]).toMatchObject({
      label: "Speed per heartbeat",
      value: "1.20 m/beat",
    });
    expect(imperial[1]).toMatchObject({
      label: "Climb per mile",
      value: "52.8 ft/mi",
    });
    expect(imperial).toHaveLength(2);
  });

  it("returns only rate highlights for a strength session", () => {
    const highlights = buildActivityHighlights(
      detail({
        id: "lift",
        type: "WeightTraining",
        distanceMeters: null,
        elevationGainMeters: null,
        trainingLoad: 40,
        movingTimeSeconds: 1_800,
        calories: 200,
      }),
      "metric",
    );
    expect(highlights.map((item) => item.id)).toEqual([
      "load-rate",
      "energy-rate",
    ]);
    expect(highlights[0]).toMatchObject({ value: "80.0 /h" });
    expect(highlights[1]).toMatchObject({ value: "400 kcal/h" });
  });

  it("returns nothing when the activity has no usable values", () => {
    expect(
      buildActivityHighlights(
        detail({
          id: "empty",
          distanceMeters: null,
          movingTimeSeconds: null,
        }),
        "metric",
      ),
    ).toEqual([]);
  });
});

describe("findFastestDistanceWindow", () => {
  it("finds the fastest window when pace changes", () => {
    // 30 s per 100 m (5:00 /km), then 20 s per 100 m (3:20 /km).
    const time: number[] = [];
    const distance: number[] = [];
    let t = 0;
    let d = 0;
    for (let index = 0; index <= 40; index += 1) {
      time.push(t);
      distance.push(d);
      t += index < 20 ? 3 : 2;
      d += 10;
    }
    const streams = makeStreams(time, { distance });
    const fastest = findFastestDistanceWindow(streams, 100);
    expect(fastest).not.toBeNull();
    expect(fastest!).toBeCloseTo(20, 1);
  });

  it("returns null for short streams, missing distance, and uncovered targets", () => {
    expect(
      findFastestDistanceWindow(makeStreams([0, 10, 20]), 100),
    ).toBeNull();
    const time = Array.from({ length: 60 }, (_, index) => index * 10);
    const distance = time.map((_, index) => index * 50);
    const streams = makeStreams(time, { distance });
    expect(findFastestDistanceWindow(streams, 1_000)).toBe(200);
    expect(findFastestDistanceWindow(streams, 10_000)).toBeNull();
    expect(findFastestDistanceWindow(streams, 0)).toBeNull();
  });
});

describe("findBestPowerWindow", () => {
  it("returns the highest mean power for the window", () => {
    const time = Array.from({ length: 121 }, (_, index) => index * 10);
    const watts = time.map((_, index) =>
      index >= 60 && index < 70 ? 400 : 200,
    );
    const streams = makeStreams(time, { watts });
    expect(findBestPowerWindow(streams, 60)).toBe(400);
    expect(findBestPowerWindow(streams, 300)).toBeGreaterThan(200);
    expect(findBestPowerWindow(streams, 300)).toBeLessThan(400);
  });

  it("skips missing power samples and rejects windows longer than the stream", () => {
    const time = [0, 10, 20, 30, 40, 50, 60];
    const watts: (number | null)[] = [null, 100, null, 300, 300, null, 100];
    const streams = makeStreams(time, { watts });
    expect(findBestPowerWindow(streams, 20)).toBe(300);
    expect(findBestPowerWindow(streams, 120)).toBeNull();
    expect(findBestPowerWindow(makeStreams([]), 5)).toBeNull();
  });
});

describe("buildBestEfforts", () => {
  const time = Array.from({ length: 121 }, (_, index) => index * 10);
  const distance = time.map((_, index) => index * 100);

  it("adds power windows and sport-specific distance efforts for a ride", () => {
    const streams = makeStreams(time, {
      distance,
      watts: time.map(() => 250),
    });
    const efforts = buildBestEfforts(
      detail({ id: "ride", weightKg: 70 }),
      streams,
      "ride",
      "metric",
    );
    expect(efforts.map((item) => item.id)).toEqual([
      "power-5",
      "power-60",
      "power-300",
      "power-1200",
      "distance-5000",
      "distance-10000",
    ]);
    const fiveSecond = efforts.find((item) => item.id === "power-5")!;
    expect(fiveSecond.value).toBe("250 W");
    expect(fiveSecond.hint).toBe("3.6 W/kg");
    const fiveK = efforts.find((item) => item.id === "distance-5000")!;
    expect(fiveK.value).toBe("8:20");
    expect(fiveK.hint).toBe("36.0 km/h");
  });

  it("adds distance efforts for a run without power", () => {
    const runTime = Array.from({ length: 601 }, (_, index) => index * 5);
    const runDistance = runTime.map((_, index) => index * (10_000 / 600));
    const efforts = buildBestEfforts(
      detail({ id: "run", type: "Run", movingTimeSeconds: 3_000 }),
      makeStreams(runTime, { distance: runDistance }),
      "run",
      "metric",
    );
    expect(efforts.map((item) => item.id)).toEqual([
      "distance-1000",
      "distance-5000",
      "distance-10000",
    ]);
    expect(efforts[0]?.label).toMatch(/^Fastest /);
    expect(efforts[0]?.value).toBe("5:00");
    expect(efforts[0]?.hint).toBe("5:00 /km");
  });

  it("uses imperial distance targets and skips strength sessions", () => {
    const imperial = buildBestEfforts(
      detail({ id: "ride" }),
      makeStreams(time, { distance: time.map((_, index) => index * 100) }),
      "ride",
      "imperial",
    );
    expect(imperial.map((item) => item.id)).toEqual(["distance-8047"]);

    const lift = buildBestEfforts(
      detail({ id: "lift", type: "WeightTraining" }),
      makeStreams(time, { heartrate: time.map(() => 130) }),
      "strength",
      "metric",
    );
    expect(lift).toEqual([]);
    expect(
      buildBestEfforts(detail({ id: "none" }), null, "run", "metric"),
    ).toEqual([]);
  });
});
