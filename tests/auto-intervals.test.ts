import { describe, expect, it } from "vitest";
import { computeAerobicDecoupling } from "@/lib/activity-analytics";
import { detectAutoIntervals } from "@/lib/auto-intervals";
import type { ActivityStreams } from "@/lib/intervals/types";

type Sample = {
  t: number;
  watts?: number | null;
  speed?: number | null;
  distance?: number | null;
  hr?: number | null;
  cadence?: number | null;
};

function streamsFrom(points: Sample[]): ActivityStreams {
  const length = points.length;
  return {
    originalLength: length,
    time: points.map((point) => point.t),
    distance: points.map((point) => point.distance ?? null),
    watts: points.map((point) => point.watts ?? null),
    heartrate: points.map((point) => point.hr ?? null),
    speed: points.map((point) => point.speed ?? null),
    cadence: points.map((point) => point.cadence ?? null),
    altitude: new Array<number | null>(length).fill(null),
    temp: new Array<number | null>(length).fill(null),
    latitude: new Array<number | null>(length).fill(null),
    longitude: new Array<number | null>(length).fill(null),
  };
}

/** A 10-minute ride: warm up, two work blocks, recovery between, cooldown. */
function intervalRide(): ActivityStreams {
  const points: Sample[] = [];
  for (let second = 0; second <= 600; second += 5) {
    let watts = 150;
    if (second >= 120 && second < 240) watts = 300;
    else if (second >= 240 && second < 300) watts = 140;
    else if (second >= 300 && second < 420) watts = 300;
    else if (second >= 420) watts = 140;
    points.push({
      t: second,
      watts,
      hr: watts >= 300 ? 172 : 135,
      cadence: 90,
      distance: second * 8,
      speed: 8,
    });
  }
  return streamsFrom(points);
}

describe("detectAutoIntervals", () => {
  it("groups power into warm up, workout, recovery, and cooldown", () => {
    const intervals = detectAutoIntervals({
      streams: intervalRide(),
      sportGroup: "ride",
      ftpWatts: 300,
    });
    expect(intervals.map((interval) => interval.label)).toEqual([
      "Warm up",
      "Workout",
      "Recovery",
      "Workout",
      "Cooldown",
    ]);
    expect(intervals[1]?.averageWatts).toBeGreaterThan(285);
    expect(intervals[1]?.averageHeartRate).toBeGreaterThan(165);
    expect(intervals[0]?.averageWatts).toBe(150);
    expect(intervals[0]?.startTimeSeconds).toBe(0);
    expect(intervals[4]?.endTimeSeconds).toBe(600);
  });

  it("returns one workout when the session has no hard block", () => {
    const points: Sample[] = [];
    for (let second = 0; second <= 600; second += 10) {
      points.push({ t: second, watts: 180, hr: 140 });
    }
    const intervals = detectAutoIntervals({
      streams: streamsFrom(points),
      sportGroup: "ride",
      ftpWatts: 300,
    });
    expect(intervals).toHaveLength(1);
    expect(intervals[0]?.label).toBe("Workout");
    expect(intervals[0]?.averageWatts).toBe(180);
  });

  it("falls back to speed for sessions without power", () => {
    const points: Sample[] = [];
    for (let second = 0; second <= 600; second += 5) {
      const work = second >= 180 && second < 360;
      points.push({
        t: second,
        speed: work ? 5 : 3,
        distance: second * 3,
        hr: work ? 170 : 140,
      });
    }
    const intervals = detectAutoIntervals({
      streams: streamsFrom(points),
      sportGroup: "run",
    });
    expect(intervals.map((interval) => interval.label)).toEqual([
      "Warm up",
      "Workout",
      "Cooldown",
    ]);
    expect(intervals[1]?.averageSpeedMps).toBe(5);
  });

  it("returns no intervals without usable streams", () => {
    expect(
      detectAutoIntervals({
        streams: streamsFrom([{ t: 0 }, { t: 10 }]),
        sportGroup: "ride",
      }),
    ).toEqual([]);
  });
});

describe("computeAerobicDecoupling", () => {
  it("measures efficiency drift from the first half to the second half", () => {
    const points: Sample[] = [];
    for (let second = 0; second <= 600; second += 10) {
      points.push({
        t: second,
        watts: 200,
        hr: second < 300 ? 140 : 154,
      });
    }
    const decoupling = computeAerobicDecoupling(streamsFrom(points));
    expect(decoupling).not.toBeNull();
    expect(decoupling!).toBeCloseTo(9.1, 1);
  });

  it("returns null when the stream is too short or lacks heart rate", () => {
    expect(
      computeAerobicDecoupling(
        streamsFrom([
          { t: 0, watts: 200 },
          { t: 100, watts: 200 },
        ]),
      ),
    ).toBeNull();
    const noHr: Sample[] = [];
    for (let second = 0; second <= 600; second += 10) {
      noHr.push({ t: second, watts: 200, hr: null });
    }
    expect(computeAerobicDecoupling(streamsFrom(noHr))).toBeNull();
  });
});
