import type { ActivitySplit, ActivitySplits } from "./types";

export type SplitStreams = {
  time: (number | null)[] | null;
  distance: (number | null)[] | null;
  altitude: (number | null)[] | null;
  heartrate: (number | null)[] | null;
};

type Point = {
  distance: number;
  time: number;
  altitude: number | null;
  heartrate: number | null;
};

type Accumulator = {
  duration: number;
  heartRateWeighted: number;
  heartRateTime: number;
  altStart: number | null;
  altEnd: number | null;
};

const MAX_SPLITS = 2000;

function finiteOrNull(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function newAccumulator(altitude: number | null): Accumulator {
  return {
    duration: 0,
    heartRateWeighted: 0,
    heartRateTime: 0,
    altStart: altitude,
    altEnd: altitude,
  };
}

function addHeartRate(acc: Accumulator, sample: number | null, seconds: number) {
  if (sample === null || seconds <= 0) return;
  acc.heartRateWeighted += sample * seconds;
  acc.heartRateTime += seconds;
}

function finishSplit(
  acc: Accumulator,
  number: number,
  startMeters: number,
  endMeters: number,
  distanceMeters: number,
  partial: boolean,
): ActivitySplit {
  const durationSeconds = acc.duration;
  return {
    number,
    startMeters,
    endMeters,
    distanceMeters,
    durationSeconds,
    paceSecondsPerUnit: 0,
    elevationChangeMeters:
      acc.altStart !== null && acc.altEnd !== null
        ? acc.altEnd - acc.altStart
        : null,
    averageHeartRate:
      acc.heartRateTime > 0 ? acc.heartRateWeighted / acc.heartRateTime : null,
    partial,
  };
}

/**
 * Split a stream into per-kilometre (or per-mile) rows. Pure and unit
 * agnostic: pass the unit length in metres. Duration, average heart rate and
 * elevation change come from the full-resolution streams before downsampling.
 */
export function computeSplits(
  streams: SplitStreams,
  unitMeters: number,
): ActivitySplits | null {
  if (!Number.isFinite(unitMeters) || unitMeters <= 0) return null;
  const { time, distance } = streams;
  if (!time || !distance || time.length < 2 || distance.length < 2) return null;

  const count = Math.min(time.length, distance.length);
  const points: Point[] = [];
  for (let index = 0; index < count; index += 1) {
    const d = finiteOrNull(distance[index]);
    const t = finiteOrNull(time[index]);
    if (d === null || t === null) continue;
    points.push({
      distance: d,
      time: t,
      altitude: finiteOrNull(streams.altitude?.[index]),
      heartrate: finiteOrNull(streams.heartrate?.[index]),
    });
  }
  if (points.length < 2) return null;

  // Distance must only move forward; a reset or GPS wobble ends the route.
  const mono: Point[] = [points[0]!];
  for (let index = 1; index < points.length; index += 1) {
    const point = points[index]!;
    if (point.distance > mono[mono.length - 1]!.distance) mono.push(point);
  }
  const maxDistance = mono[mono.length - 1]!.distance;
  if (!(maxDistance > 0)) return null;

  const splits: ActivitySplit[] = [];
  let splitIndex = 0;
  let acc = newAccumulator(mono[0]!.altitude);

  function pushSplit(endMeters: number, distanceMeters: number, partial: boolean) {
    const startMeters = splitIndex * unitMeters;
    const split = finishSplit(
      acc,
      splits.length + 1,
      startMeters,
      endMeters,
      distanceMeters,
      partial,
    );
    const scale = distanceMeters / unitMeters;
    split.paceSecondsPerUnit = scale > 0 ? acc.duration / scale : 0;
    splits.push(split);
    splitIndex += 1;
  }

  for (let index = 1; index < mono.length; index += 1) {
    const prev = mono[index - 1]!;
    const cur = mono[index]!;
    let d0 = prev.distance;
    const d1 = cur.distance;
    let remainingTime = cur.time - prev.time;
    if (!(remainingTime > 0)) {
      if (cur.altitude !== null) acc.altEnd = cur.altitude;
      continue;
    }
    const heartrateSample = cur.heartrate ?? prev.heartrate;
    let guard = 0;

    while (splitIndex < MAX_SPLITS && guard < 10000) {
      guard += 1;
      const boundary = (splitIndex + 1) * unitMeters;

      if (d1 <= boundary + 1e-6) {
        // The rest of this sample interval stays inside the open split.
        acc.duration += remainingTime;
        addHeartRate(acc, heartrateSample, remainingTime);
        if (cur.altitude !== null) acc.altEnd = cur.altitude;
        break;
      }

      const fraction = (boundary - d0) / (d1 - d0);
      const partTime = remainingTime * fraction;
      acc.duration += partTime;
      addHeartRate(acc, heartrateSample, partTime);

      const altitudeAtBoundary =
        prev.altitude !== null && cur.altitude !== null
          ? prev.altitude + (cur.altitude - prev.altitude) * fraction
          : (cur.altitude ?? prev.altitude);
      if (altitudeAtBoundary !== null) acc.altEnd = altitudeAtBoundary;

      pushSplit(boundary, unitMeters, false);

      d0 = boundary;
      remainingTime -= partTime;
      const nextAltitude =
        altitudeAtBoundary ?? cur.altitude ?? prev.altitude ?? acc.altEnd;
      acc = newAccumulator(nextAltitude);
    }
  }

  const covered = splitIndex * unitMeters;
  const remaining = maxDistance - covered;
  if (remaining >= unitMeters - 1e-6 && splitIndex < MAX_SPLITS) {
    pushSplit(covered + unitMeters, unitMeters, false);
  } else if (remaining >= 1 && splitIndex < MAX_SPLITS && acc.duration > 0) {
    pushSplit(maxDistance, remaining, true);
  }

  const usable = splits.filter((split) => split.durationSeconds > 0 && split.paceSecondsPerUnit > 0);
  if (usable.length === 0) return null;

  let fastestSplitIndex: number | null = null;
  let fastestPace = Number.POSITIVE_INFINITY;
  for (let index = 0; index < splits.length; index += 1) {
    const split = splits[index]!;
    if (split.partial) continue;
    if (split.durationSeconds <= 0 || !(split.paceSecondsPerUnit > 0)) continue;
    if (split.paceSecondsPerUnit < fastestPace) {
      fastestPace = split.paceSecondsPerUnit;
      fastestSplitIndex = index;
    }
  }

  return { unitMeters, splits, fastestSplitIndex };
}
