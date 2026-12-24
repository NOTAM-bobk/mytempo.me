import { describe, expect, it } from "vitest";
import {
  DEFAULT_ACTIVITY_CLEAN_OPTIONS,
  cleanActivityStreams,
} from "@/lib/activity-files/clean";
import {
  parseStoredCustomMetrics,
  serializeCustomMetrics,
  type CustomMetric,
} from "@/lib/activity-files/custom-metrics";
import {
  buildOverlayChart,
  interpolateAt,
  type OverlayTrace,
} from "@/lib/activity-files/overlay";
import type { ActivityStreams } from "@/lib/intervals/types";

/**
 * Build a 10-minute ride at 1 Hz: steady 3 m/s, 140 bpm, 200 W, then a
 * 60-second coffee stop, plus one zero heart rate reading and one power
 * spike to repair.
 */
function makeStreams(): ActivityStreams {
  const count = 600;
  const time: number[] = [];
  const distance: (number | null)[] = [];
  const heartrate: (number | null)[] = [];
  const watts: (number | null)[] = [];
  const speed: (number | null)[] = [];
  const cadence: (number | null)[] = [];
  const altitude: (number | null)[] = [];
  const temp: (number | null)[] = [];
  const latitude: (number | null)[] = [];
  const longitude: (number | null)[] = [];
  let meters = 0;
  for (let index = 0; index < count; index += 1) {
    const stopped = index >= 420 && index < 480;
    if (index > 0 && !stopped) meters += 3;
    time.push(index);
    distance.push(meters);
    heartrate.push(stopped ? 110 : 140);
    watts.push(stopped ? 0 : 200);
    speed.push(stopped ? 0 : 3);
    cadence.push(stopped ? 0 : 85);
    altitude.push(100);
    temp.push(12);
    latitude.push(40 + index * 0.00001);
    longitude.push(-105);
  }
  // One suspicious zero reading and one power spike.
  heartrate[100] = 0;
  watts[101] = 900;
  // A real coasting zero next to the stop stays zero.
  watts[419] = 0;
  return {
    originalLength: count,
    time,
    distance,
    heartrate,
    watts,
    speed,
    cadence,
    altitude,
    temp,
    latitude,
    longitude,
  };
}

describe("data spike and drop correction", () => {
  it("fixes a zero heart rate, smooths a power spike, and fills a dropout", () => {
    const streams = makeStreams();
    streams.heartrate[300] = null;
    const { streams: cleaned, report } = cleanActivityStreams(
      streams,
      DEFAULT_ACTIVITY_CLEAN_OPTIONS,
    );

    expect(cleaned.heartrate[100]).toBe(140);
    expect(cleaned.heartrate[300]).toBe(140);
    expect(report.zeroReadingsFixed).toBe(1);
    expect(report.dropoutsFilled).toBe(1);
    expect(cleaned.watts[101]).toBe(200);
    expect(report.spikesSmoothed).toBe(1);
    // The real zero at the stop edge is not turned into power.
    expect(cleaned.watts[419]).toBe(0);
    // The input streams are never changed.
    expect(streams.heartrate[100]).toBe(0);
    expect(streams.watts[101]).toBe(900);
  });

  it("detects the stop and leaves it out of the corrected averages", () => {
    const { report } = cleanActivityStreams(
      makeStreams(),
      DEFAULT_ACTIVITY_CLEAN_OPTIONS,
    );
    expect(report.stoppedSeconds).toBe(60);
    expect(report.movingSeconds).toBe(539);
    expect(report.totalSeconds).toBe(599);
    // Raw averages include the stop: 110 bpm and zero power for 60 samples.
    // The invalid zero heart rate is ignored, so it covers 599 samples.
    expect(report.averageHeartRate.raw).toBeCloseTo(137, 0);
    expect(report.averagePowerWatts.raw).toBeCloseTo(201.3, 1);
    // Moving averages reflect the work: about 140 bpm and 200 W.
    expect(report.averageHeartRate.corrected).toBeCloseTo(140, 0);
    expect(report.averagePowerWatts.corrected).toBeCloseTo(200, 0);
    // Distance over moving time only.
    expect(report.averageSpeedMps.corrected).toBeGreaterThan(2.9);
  });

  it("keeps moved and still data when correction is turned off", () => {
    const streams = makeStreams();
    const { streams: cleaned, report } = cleanActivityStreams(streams, {
      fixZeros: false,
      smoothSpikes: false,
      excludeStoppedTime: false,
    });
    expect(cleaned.heartrate[100]).toBe(0);
    expect(cleaned.watts[101]).toBe(900);
    expect(report.zeroReadingsFixed).toBe(0);
    expect(report.spikesSmoothed).toBe(0);
    expect(report.averageHeartRate.corrected).toBe(report.averageHeartRate.raw);
    expect(report.stoppedSeconds).toBe(60);
  });

  it("handles streams with almost no samples", () => {
    const streams = makeStreams();
    const tiny: ActivityStreams = {
      ...streams,
      time: [0],
      distance: [0],
      heartrate: [140],
      watts: [200],
      speed: [3],
      cadence: [85],
      altitude: [100],
      temp: [12],
      latitude: [40],
      longitude: [-105],
    };
    const { report } = cleanActivityStreams(tiny);
    expect(report.totalSeconds).toBe(0);
    expect(report.averageHeartRate.corrected).toBeNull();
  });
});

describe("workout overlay alignment", () => {
  function trace(id: string, seconds: number, speed: number): OverlayTrace {
    const time: number[] = [];
    const heartrate: (number | null)[] = [];
    const distance: (number | null)[] = [];
    const watts: (number | null)[] = [];
    for (let index = 0; index <= seconds; index += 1) {
      time.push(index);
      heartrate.push(120 + index * 0.1);
      distance.push(index * speed);
      watts.push(200);
    }
    const count = time.length;
    return {
      id,
      label: id,
      source: "library",
      sport: "Run",
      startedAt: null,
      durationSeconds: seconds,
      distanceMeters: seconds * speed,
      averageHeartRate: 150,
      averagePowerWatts: 200,
      streams: {
        originalLength: count,
        time,
        distance,
        heartrate,
        watts,
        speed: time.map(() => speed),
        cadence: time.map(() => 85),
        altitude: time.map(() => 100),
        temp: time.map(() => 12),
        latitude: time.map(() => 40),
        longitude: time.map(() => -105),
      },
    };
  }

  it("interpolates between samples and returns null outside the range", () => {
    expect(interpolateAt([0, 10, 20], [0, 100, 200], 5)).toBe(50);
    expect(interpolateAt([0, 10, 20], [0, 100, 200], 20)).toBe(200);
    expect(interpolateAt([0, 10, 20], [0, 100, 200], -1)).toBeNull();
    expect(interpolateAt([0, 10, 20], [0, 100, 200], 21)).toBeNull();
  });

  it("stacks traces on elapsed time with pace for runs", () => {
    const model = buildOverlayChart({
      traces: [trace("a", 100, 3), trace("b", 200, 4)],
      metric: "heartrate",
      xMode: "elapsed",
      unitSystem: "metric",
    });
    expect(model.hasData).toBe(true);
    expect(model.series.map((item) => item.id)).toEqual(["a", "b"]);
    const last = model.rows[model.rows.length - 1]!;
    // The shorter trace ends after 100 seconds, so its heart rate is gone.
    expect(last.a).toBeNull();
    expect(last.b).toBeCloseTo(140, 1);
  });

  it("aligns by percent of total and converts speed to pace", () => {
    const model = buildOverlayChart({
      traces: [trace("a", 100, 3), trace("b", 200, 4)],
      metric: "speed",
      xMode: "percent",
      unitSystem: "metric",
    });
    expect(model.pace).toBe(true);
    expect(model.reversed).toBe(true);
    expect(model.xUnit).toBe("percent of total");
    expect(model.yUnit).toBe("min/km");
    expect(model.rows[0]!.x).toBe(0);
    const last = model.rows[model.rows.length - 1]!;
    expect(last.x).toBe(100);
    // 3 m/s is 1000 / 3 seconds per kilometre.
    expect(last.a).toBeCloseTo(333.33, 1);
    // 4 m/s is 250 seconds per kilometre.
    expect(last.b).toBeCloseTo(250, 1);
  });

  it("switches to speed when the workouts are not runs", () => {
    const ride = { ...trace("ride", 100, 8), sport: "Ride" };
    const model = buildOverlayChart({
      traces: [ride],
      metric: "speed",
      xMode: "elapsed",
      unitSystem: "metric",
    });
    expect(model.pace).toBe(false);
    expect(model.yUnit).toBe("km/h");
    expect(model.rows[0]!.ride).toBeCloseTo(28.8, 1);
  });
});

describe("custom metric storage", () => {
  const metric: CustomMetric = {
    id: "m1",
    name: "Efficiency factor",
    description: "Power over heart rate",
    unit: "W/bpm",
    code: "return 1;",
    updatedAt: "2026-12-24T00:00:00.000Z",
  };

  it("round-trips saved metrics and drops bad entries", () => {
    expect(parseStoredCustomMetrics(serializeCustomMetrics([metric]))).toEqual([
      metric,
    ]);
    expect(parseStoredCustomMetrics(null)).toEqual([]);
    expect(parseStoredCustomMetrics("{not json")).toEqual([]);
    expect(
      parseStoredCustomMetrics(
        JSON.stringify([metric, { id: "bad", name: "", code: "" }, 42]),
      ),
    ).toEqual([metric]);
  });
});
