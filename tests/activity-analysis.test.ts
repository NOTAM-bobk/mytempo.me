import { describe, expect, it } from "vitest";
import {
  buildDistanceAxis,
  buildSplits,
  getRoutePoints,
  mapOriginalIndexToSample,
  resolveIntervalRange,
} from "@/lib/activity-analysis";
import type {
  ActivityInterval,
  ActivityStreams,
} from "@/lib/intervals/types";

type Point = {
  t: number;
  d: number | null;
  hr?: number | null;
  alt?: number | null;
};

function streamsFromPoints(points: Point[]): ActivityStreams {
  const length = points.length;
  return {
    originalLength: length,
    time: points.map((point) => point.t),
    distance: points.map((point) => point.d),
    watts: new Array<number | null>(length).fill(null),
    heartrate: points.map((point) => point.hr ?? null),
    speed: new Array<number | null>(length).fill(null),
    cadence: new Array<number | null>(length).fill(null),
    altitude: points.map((point) => point.alt ?? null),
    temp: new Array<number | null>(length).fill(null),
    latitude: new Array<number | null>(length).fill(null),
    longitude: new Array<number | null>(length).fill(null),
  };
}

describe("buildSplits", () => {
  it("builds kilometre splits, flags the fastest complete split, and keeps the partial", () => {
    const streams = streamsFromPoints([
      { t: 0, d: 0, hr: 140, alt: 10 },
      { t: 360, d: 1000, hr: 150, alt: 30 },
      { t: 660, d: 2000, hr: 160, alt: 25 },
      { t: 780, d: 2400, hr: 170, alt: 25 },
    ]);
    const splits = buildSplits(streams, "metric");

    expect(splits).toHaveLength(3);
    expect(splits[0]).toMatchObject({
      number: 1,
      distanceMeters: 1000,
      averageHeartRate: 145,
      elevationDeltaMeters: 20,
      isPartial: false,
      isFastest: false,
    });
    expect(splits[0]!.durationSeconds).toBeCloseTo(360, 5);
    expect(splits[0]!.paceSecondsPerKm).toBeCloseTo(360, 5);

    expect(splits[1]).toMatchObject({
      number: 2,
      distanceMeters: 1000,
      averageHeartRate: 155,
      elevationDeltaMeters: -5,
      isPartial: false,
      isFastest: true,
    });
    expect(splits[1]!.durationSeconds).toBeCloseTo(300, 5);
    expect(splits[1]!.paceSecondsPerKm).toBeCloseTo(300, 5);

    expect(splits[2]).toMatchObject({
      number: 3,
      distanceMeters: 400,
      averageHeartRate: 165,
      elevationDeltaMeters: 0,
      isPartial: true,
      isFastest: false,
    });
    expect(splits[2]!.durationSeconds).toBeCloseTo(120, 5);
    expect(splits[2]!.paceSecondsPerKm).toBeCloseTo(300, 5);
  });

  it("interpolates the boundary time, altitude, and heart rate inside a sample gap", () => {
    const streams = streamsFromPoints([
      { t: 0, d: 0, hr: 140, alt: 0 },
      { t: 400, d: 1600, hr: 160, alt: 40 },
    ]);
    const splits = buildSplits(streams, "metric");
    expect(splits).toHaveLength(2);
    expect(splits[0]).toMatchObject({
      distanceMeters: 1000,
      averageHeartRate: 150,
      isPartial: false,
      isFastest: true,
    });
    expect(splits[0]!.durationSeconds).toBeCloseTo(250, 5);
    expect(splits[0]!.elevationDeltaMeters).toBeCloseTo(25, 5);
    expect(splits[1]).toMatchObject({
      distanceMeters: 600,
      averageHeartRate: 150,
      elevationDeltaMeters: 15,
      isPartial: true,
      isFastest: false,
    });
    expect(splits[1]!.durationSeconds).toBeCloseTo(150, 5);
    expect(splits[1]!.paceSecondsPerKm).toBeCloseTo(250, 5);
  });

  it("uses mile boundaries for imperial units", () => {
    const streams = streamsFromPoints([
      { t: 0, d: 0 },
      { t: 500, d: 2000 },
    ]);
    const splits = buildSplits(streams, "imperial");
    expect(splits).toHaveLength(2);
    expect(splits[0]!.distanceMeters).toBeCloseTo(1609.344, 4);
    expect(splits[0]!.durationSeconds).toBeCloseTo(402.336, 3);
    expect(splits[0]!.paceSecondsPerKm).toBeCloseTo(250, 3);
    expect(splits[1]!.distanceMeters).toBeCloseTo(390.656, 3);
    expect(splits[1]!.durationSeconds).toBeCloseTo(97.664, 3);
    expect(splits[1]!.isPartial).toBe(true);
  });

  it("returns one partial fastest split when the activity is shorter than one unit", () => {
    const streams = streamsFromPoints([
      { t: 0, d: 0 },
      { t: 100, d: 400 },
    ]);
    const splits = buildSplits(streams, "metric");
    expect(splits).toHaveLength(1);
    expect(splits[0]).toMatchObject({
      number: 1,
      distanceMeters: 400,
      isPartial: true,
      isFastest: true,
    });
    expect(splits[0]!.paceSecondsPerKm).toBeCloseTo(250, 5);
  });

  it("handles missing distance, zero distance, and empty streams cleanly", () => {
    expect(
      buildSplits(
        streamsFromPoints([
          { t: 0, d: null },
          { t: 10, d: null },
        ]),
        "metric",
      ),
    ).toEqual([]);
    expect(
      buildSplits(
        streamsFromPoints([
          { t: 0, d: 0 },
          { t: 10, d: 0 },
        ]),
        "metric",
      ),
    ).toEqual([]);
    expect(buildSplits(null, "metric")).toEqual([]);
    expect(
      buildSplits(streamsFromPoints([{ t: 0, d: 0 }]), "metric"),
    ).toEqual([]);
  });

  it("holds distance flat across small GPS decreases instead of producing negative splits", () => {
    const streams = streamsFromPoints([
      { t: 0, d: 0 },
      { t: 100, d: 400 },
      { t: 150, d: 390 },
      { t: 250, d: 800 },
    ]);
    const splits = buildSplits(streams, "metric");
    expect(splits).toHaveLength(1);
    expect(splits[0]!.distanceMeters).toBeCloseTo(800, 5);
    expect(splits[0]!.durationSeconds).toBeCloseTo(250, 5);
    expect(Number.isFinite(splits[0]!.paceSecondsPerKm)).toBe(true);
  });
});

describe("interval and stream index mapping", () => {
  it("maps original stream indices onto the downsampled grid", () => {
    expect(mapOriginalIndexToSample(0, 5000, 1500)).toBe(0);
    expect(mapOriginalIndexToSample(4999, 5000, 1500)).toBe(1499);
    expect(mapOriginalIndexToSample(2500, 5000, 1500)).toBe(750);
    expect(mapOriginalIndexToSample(9999, 5000, 1500)).toBe(1499);
    expect(mapOriginalIndexToSample(-1, 5000, 1500)).toBeNull();
    expect(mapOriginalIndexToSample(10, 1, 1)).toBe(0);
  });

  it("maps an interval by index and falls back to start/end times", () => {
    const streams: ActivityStreams = {
      originalLength: 1000,
      time: [0, 10, 20, 30, 40].slice(0, 5),
      distance: [0, 100, 200, 300, 400],
      watts: [null, null, null, null, null],
      heartrate: [null, null, null, null, null],
      speed: [null, null, null, null, null],
      cadence: [null, null, null, null, null],
      altitude: [null, null, null, null, null],
      temp: [null, null, null, null, null],
      latitude: [null, null, null, null, null],
      longitude: [null, null, null, null, null],
    };
    const base: ActivityInterval = {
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

    expect(
      resolveIntervalRange(
        { ...base, startIndex: 100, endIndex: 700 },
        streams,
      ),
    ).toEqual([
      mapOriginalIndexToSample(100, 1000, 5),
      mapOriginalIndexToSample(700, 1000, 5),
    ]);
    expect(
      resolveIntervalRange(
        { ...base, startIndex: 600, endIndex: 300 },
        streams,
      ),
    ).toEqual([1, 2]);
    expect(
      resolveIntervalRange(
        { ...base, startTimeSeconds: 12, endTimeSeconds: 31 },
        streams,
      ),
    ).toEqual([2, 4]);
    expect(resolveIntervalRange(base, streams)).toBeNull();
  });

  it("extracts only valid latitude/longitude pairs for the route map", () => {
    const streams = streamsFromPoints([
      { t: 0, d: 0 },
      { t: 1, d: 10 },
      { t: 2, d: 20 },
      { t: 3, d: 30 },
    ]);
    streams.latitude = [30.2672, 999, 30.268, null];
    streams.longitude = [-97.7431, -97.74, -97.744, -97.745];
    expect(getRoutePoints(streams)).toEqual([
      [30.2672, -97.7431],
      [30.268, -97.744],
    ]);
    expect(getRoutePoints(null)).toEqual([]);
  });

  it("builds a forward-filled, flat-held distance axis for charts", () => {
    const streams = streamsFromPoints([
      { t: 0, d: null },
      { t: 1, d: null },
      { t: 2, d: 0 },
      { t: 3, d: 10 },
      { t: 4, d: 5 },
      { t: 5, d: 20 },
    ]);
    expect(buildDistanceAxis(streams)).toEqual([0, 0, 0, 10, 10, 20]);
    expect(
      buildDistanceAxis(
        streamsFromPoints([
          { t: 0, d: null },
          { t: 1, d: null },
        ]),
      ),
    ).toBeNull();
    expect(
      buildDistanceAxis(
        streamsFromPoints([
          { t: 0, d: 0 },
          { t: 1, d: 0 },
        ]),
      ),
    ).toBeNull();
    expect(
      buildDistanceAxis(
        streamsFromPoints([
          { t: 0, d: 0 },
          { t: 1, d: 5 },
        ]),
      ),
    ).toEqual([0, 5]);
  });
});
