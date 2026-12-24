import { describe, expect, it } from "vitest";
import { formatZoneRange, getZoneSetTitle } from "@/lib/activity-detail";
import type { ActivityStreams } from "@/lib/intervals/types";
import { buildPaceDistribution } from "@/lib/pace-distribution";

function streamsFromSpeeds(
  points: Array<{ t: number; speed: number | null }>,
): ActivityStreams {
  const length = points.length;
  return {
    originalLength: length,
    time: points.map((point) => point.t),
    distance: new Array<number | null>(length).fill(null),
    watts: new Array<number | null>(length).fill(null),
    heartrate: new Array<number | null>(length).fill(null),
    speed: points.map((point) => point.speed),
    cadence: new Array<number | null>(length).fill(null),
    altitude: new Array<number | null>(length).fill(null),
    temp: new Array<number | null>(length).fill(null),
    latitude: new Array<number | null>(length).fill(null),
    longitude: new Array<number | null>(length).fill(null),
  };
}

/** Constant-speed blocks sampled every 30 s, plus a closing timestamp. */
function blockStream(
  blocks: Array<{ seconds: number; speed: number | null }>,
): ActivityStreams {
  const points: Array<{ t: number; speed: number | null }> = [];
  let t = 0;
  for (const block of blocks) {
    const end = t + block.seconds;
    for (let stamp = t; stamp < end; stamp += 30) {
      points.push({ t: stamp, speed: block.speed });
    }
    t = end;
  }
  const last = blocks[blocks.length - 1];
  points.push({ t, speed: last?.speed ?? null });
  return streamsFromSpeeds(points);
}

describe("buildPaceDistribution", () => {
  it("splits a run into pace bands from slowest to fastest", () => {
    // 6 min at 5:00 /km, 6 min at 4:30 /km, and 6 min at 5:30 /km.
    const streams = blockStream([
      { seconds: 360, speed: 1_000 / 300 },
      { seconds: 360, speed: 1_000 / 270 },
      { seconds: 360, speed: 1_000 / 330 },
    ]);
    const set = buildPaceDistribution(streams, "run", "metric");

    expect(set).not.toBeNull();
    expect(set!.kind).toBe("pace");
    expect(set!.basis).toBe("pace");
    expect(set!.totalSeconds).toBe(1080);
    expect(set!.buckets.length).toBeGreaterThanOrEqual(3);
    expect(set!.buckets.length).toBeLessThanOrEqual(6);
    expect(set!.buckets.reduce((sum, bucket) => sum + bucket.seconds, 0)).toBe(
      1080,
    );

    // Zone 1 is the slowest and the last zone is the fastest.
    expect(set!.buckets[0]!.lower).toBeNull();
    expect(set!.buckets[set!.buckets.length - 1]!.upper).toBeNull();
    const slows = set!.buckets.filter((bucket) => bucket.seconds === 360);
    expect(slows.map((bucket) => bucket.zone)).toEqual([1, 3, 5]);
    expect(formatZoneRange(set!, set!.buckets[0]!, "metric", "run")).toBe(
      "Slower than 5:30 /km",
    );
    expect(formatZoneRange(set!, set!.buckets[2]!, "metric", "run")).toBe(
      "5:15–5:00 /km",
    );
    expect(formatZoneRange(set!, set!.buckets[4]!, "metric", "run")).toBe(
      "4:45–4:30 /km",
    );
  });

  it("ignores stopped time when adding up pace time", () => {
    const streams = blockStream([
      { seconds: 300, speed: 3.333 },
      { seconds: 300, speed: 0 },
    ]);
    const set = buildPaceDistribution(streams, "run", "metric");
    expect(set).not.toBeNull();
    expect(set!.totalSeconds).toBe(300);
  });

  it("labels swim bands per 100 m", () => {
    const streams = blockStream([{ seconds: 600, speed: 1.25 }]);
    const set = buildPaceDistribution(streams, "swim", "metric");
    expect(set).not.toBeNull();
    expect(set!.paceUnit).toBe("swim");
    expect(getZoneSetTitle(set!)).toBe("Swim pace");
    expect(set!.totalSeconds).toBe(600);
    const active = set!.buckets.find((bucket) => bucket.seconds > 0)!;
    expect(formatZoneRange(set!, active, "metric", "swim")).toContain(
      "/100m",
    );
  });

  it("uses speed bands for rides and works in imperial units", () => {
    const metric = buildPaceDistribution(
      blockStream([{ seconds: 600, speed: 10 }]),
      "ride",
      "metric",
    );
    expect(metric).not.toBeNull();
    expect(metric!.basis).toBeUndefined();
    expect(metric!.totalSeconds).toBe(600);
    const activeMetric = metric!.buckets.find((bucket) => bucket.seconds > 0)!;
    // 10 m/s is 36 km/h, which sits inside a 1 km/h band in m/s.
    expect(activeMetric.lower).not.toBeNull();
    expect(activeMetric.upper! - activeMetric.lower!).toBeCloseTo(1 / 3.6, 5);
    expect(activeMetric.lower!).toBeCloseTo(10, 5);
    expect(activeMetric.upper!).toBeGreaterThan(10);

    const imperial = buildPaceDistribution(
      blockStream([{ seconds: 600, speed: 10 }]),
      "ride",
      "imperial",
    );
    expect(imperial).not.toBeNull();
    const activeImperial = imperial!.buckets.find(
      (bucket) => bucket.seconds > 0,
    )!;
    const widthMph =
      (activeImperial.upper! - activeImperial.lower!) / 0.447_04;
    expect(widthMph).toBeCloseTo(1, 3);
  });

  it("caps bands and keeps bounds finite when the spread is very wide", () => {
    // A 5th percentile under 2:00 /km with a 95th percentile near 16:00 /km.
    const run = buildPaceDistribution(
      blockStream([
        { seconds: 100, speed: 8.4 },
        { seconds: 1_000, speed: 1.05 },
      ]),
      "run",
      "metric",
    );
    expect(run).not.toBeNull();
    expect(run!.buckets.length).toBeLessThanOrEqual(6);
    expect(run!.buckets.length).toBeGreaterThanOrEqual(2);
    expect(run!.totalSeconds).toBe(1_100);
    expect(run!.buckets[0]!.lower).toBeNull();
    expect(run!.buckets[run!.buckets.length - 1]!.upper).toBeNull();
    for (const bucket of run!.buckets) {
      if (bucket.lower !== null) {
        expect(Number.isFinite(bucket.lower)).toBe(true);
        expect(bucket.lower).toBeGreaterThan(0);
      }
      if (bucket.upper !== null) {
        expect(Number.isFinite(bucket.upper)).toBe(true);
        expect(bucket.upper).toBeGreaterThan(0);
      }
      expect(formatZoneRange(run!, bucket, "metric", "run")).not.toBeNull();
    }

    // A slow end below the smallest speed step must not make 0 km/h edges.
    const ride = buildPaceDistribution(
      blockStream([
        { seconds: 60, speed: 34 },
        { seconds: 600, speed: 2 },
      ]),
      "ride",
      "metric",
    );
    expect(ride).not.toBeNull();
    expect(ride!.buckets.length).toBeLessThanOrEqual(6);
    expect(ride!.totalSeconds).toBe(660);
    for (const bucket of ride!.buckets) {
      expect(bucket.lower === null || bucket.lower > 0).toBe(true);
      expect(bucket.upper === null || bucket.upper > 0).toBe(true);
    }
  });

  it("returns null when there is no usable speed stream", () => {
    expect(buildPaceDistribution(null, "run", "metric")).toBeNull();
    expect(buildPaceDistribution(undefined, "run", "metric")).toBeNull();
    expect(
      buildPaceDistribution(
        streamsFromSpeeds([
          { t: 0, speed: 3.3 },
          { t: 10, speed: 3.3 },
        ]),
        "run",
        "metric",
      ),
    ).toBeNull();
    expect(
      buildPaceDistribution(
        blockStream([{ seconds: 300, speed: 0 }]),
        "run",
        "metric",
      ),
    ).toBeNull();
  });
});
