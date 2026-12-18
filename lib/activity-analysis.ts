import type { ActivityInterval, ActivityStreams } from "@/lib/intervals/types";
import type { UnitSystem } from "@/lib/units";

const METERS_PER_KM = 1_000;
const METERS_PER_MILE = 1_609.344;

export const STREAM_MIN_POINTS = 2;

export function getStreamPointCount(streams: ActivityStreams): number {
  return streams.time.length;
}

/** Valid [latitude, longitude] pairs from the stream, in sample order. */
export function getRoutePoints(
  streams: ActivityStreams | null | undefined,
): [number, number][] {
  if (!streams) return [];
  const count = Math.min(streams.latitude.length, streams.longitude.length);
  const points: [number, number][] = [];
  for (let index = 0; index < count; index += 1) {
    const latitude = streams.latitude[index];
    const longitude = streams.longitude[index];
    if (
      typeof latitude === "number" &&
      Number.isFinite(latitude) &&
      latitude >= -90 &&
      latitude <= 90 &&
      typeof longitude === "number" &&
      Number.isFinite(longitude) &&
      longitude >= -180 &&
      longitude <= 180
    ) {
      points.push([latitude, longitude]);
    }
  }
  return points;
}

export function hasStreamData(streams: ActivityStreams | null | undefined): boolean {
  return Boolean(streams && streams.time.length >= STREAM_MIN_POINTS);
}

export function seriesHasValues(values: readonly (number | null)[]): boolean {
  return values.some((value) => value !== null && Number.isFinite(value));
}

export function seriesMax(values: readonly (number | null)[]): number | null {
  let max: number | null = null;
  for (const value of values) {
    if (value === null || !Number.isFinite(value)) continue;
    if (max === null || value > max) max = value;
  }
  return max;
}

export function getStreamMaximums(streams: ActivityStreams | null | undefined): {
  maxWatts: number | null;
  maxCadence: number | null;
} {
  if (!streams) return { maxWatts: null, maxCadence: null };
  const watts = seriesMax(streams.watts);
  const cadence = seriesMax(streams.cadence);
  return {
    maxWatts: watts !== null && watts > 0 ? watts : null,
    maxCadence: cadence !== null && cadence > 0 ? cadence : null,
  };
}

/**
 * Build a monotonic distance axis for charting. Leading nulls are forward
 * filled from zero and small GPS decreases are held flat so uPlot always gets
 * a sorted x scale. Returns null when there is no usable distance.
 */
export function buildDistanceAxis(streams: ActivityStreams): number[] | null {
  const count = streams.time.length;
  if (count < STREAM_MIN_POINTS) return null;

  let lastValid: number | null = null;
  const axis: number[] = [];
  for (let index = 0; index < count; index += 1) {
    const value = streams.distance[index] ?? null;
    if (value !== null && Number.isFinite(value) && value >= 0) {
      if (lastValid === null || value > lastValid) lastValid = value;
    }
    axis.push(lastValid ?? 0);
  }
  if (lastValid === null || lastValid <= 0) return null;
  return axis;
}

export function mapOriginalIndexToSample(
  originalIndex: number,
  originalLength: number,
  sampledLength: number,
): number | null {
  if (
    !Number.isFinite(originalIndex) ||
    originalLength < 1 ||
    sampledLength < 1 ||
    originalIndex < 0
  ) {
    return null;
  }
  if (originalLength === 1 || sampledLength === 1) return 0;
  const clamped = Math.min(originalIndex, originalLength - 1);
  const mapped = Math.round(
    (clamped * (sampledLength - 1)) / (originalLength - 1),
  );
  return Math.max(0, Math.min(sampledLength - 1, mapped));
}

function lowerBoundTime(times: readonly number[], target: number): number {
  let low = 0;
  let high = times.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if ((times[middle] ?? 0) < target) low = middle + 1;
    else high = middle;
  }
  return low;
}

/**
 * Map an interval to the downsampled stream index range used for the chart
 * highlight band and the map segment. Falls back to start/end times when
 * stream indices are missing.
 */
export function resolveIntervalRange(
  interval: ActivityInterval,
  streams: ActivityStreams,
): [number, number] | null {
  const sampledLength = streams.time.length;
  if (sampledLength < 1) return null;
  const originalLength = Math.max(streams.originalLength, sampledLength);

  if (interval.startIndex !== null && interval.endIndex !== null) {
    const start = mapOriginalIndexToSample(
      interval.startIndex,
      originalLength,
      sampledLength,
    );
    const end = mapOriginalIndexToSample(
      interval.endIndex,
      originalLength,
      sampledLength,
    );
    if (start === null || end === null) return null;
    const [from, to] = start <= end ? [start, end] : [end, start];
    return [from, to];
  }

  if (interval.startTimeSeconds !== null && interval.endTimeSeconds !== null) {
    const startTime = Math.min(
      interval.startTimeSeconds,
      interval.endTimeSeconds,
    );
    const endTime = Math.max(interval.startTimeSeconds, interval.endTimeSeconds);
    const from = Math.min(lowerBoundTime(streams.time, startTime), sampledLength - 1);
    const upper = lowerBoundTime(streams.time, endTime);
    const to = Math.max(from, Math.min(upper, sampledLength - 1));
    return [from, to];
  }

  return null;
}

export type ActivitySplit = {
  /** 1-based split number. */
  number: number;
  distanceMeters: number;
  durationSeconds: number;
  /** Always seconds per kilometre; format through lib/units for the chosen units. */
  paceSecondsPerKm: number | null;
  averageHeartRate: number | null;
  elevationDeltaMeters: number | null;
  isPartial: boolean;
  isFastest: boolean;
};

export function getSplitUnitMeters(unitSystem: UnitSystem): number {
  return unitSystem === "imperial" ? METERS_PER_MILE : METERS_PER_KM;
}

function lerpNullable(
  start: number | null,
  end: number | null,
  fraction: number,
): number | null {
  if (start === null || end === null) return fraction >= 1 ? end : start;
  return start + (end - start) * fraction;
}

function averageHeartRateSample(
  start: number | null,
  end: number | null,
): number | null {
  if (start !== null && end !== null) return (start + end) / 2;
  return start ?? end;
}

type StreamPoint = {
  time: number;
  distance: number;
  heartRate: number | null;
  altitude: number | null;
};

/**
 * Build per-kilometre (or per-mile) splits from the distance, time, heart
 * rate, and altitude streams. Boundaries are interpolated between samples,
 * heart rate is time-weighted, and only complete splits compete for the
 * fastest highlight.
 */
export function buildSplits(
  streams: ActivityStreams | null | undefined,
  unitSystem: UnitSystem,
): ActivitySplit[] {
  if (!streams) return [];
  const count = Math.min(
    streams.time.length,
    streams.distance.length,
    streams.heartrate.length,
    streams.altitude.length,
  );
  if (count < 2) return [];

  const points: StreamPoint[] = [];
  let baseDistance: number | null = null;
  let previousDistance = 0;
  let previousTime = -Infinity;

  for (let index = 0; index < count; index += 1) {
    const time = streams.time[index];
    const rawDistance = streams.distance[index];
    if (
      typeof time !== "number" ||
      !Number.isFinite(time) ||
      rawDistance === null ||
      rawDistance === undefined ||
      !Number.isFinite(rawDistance) ||
      rawDistance < 0
    ) {
      continue;
    }
    if (time <= previousTime) continue;
    if (baseDistance === null) baseDistance = rawDistance;
    // Hold distance flat across small GPS decreases.
    previousDistance = Math.max(previousDistance, rawDistance - baseDistance);
    points.push({
      time,
      distance: previousDistance,
      heartRate: streams.heartrate[index] ?? null,
      altitude: streams.altitude[index] ?? null,
    });
    previousTime = time;
  }

  if (points.length < 2) return [];
  const first = points[0]!;
  const last = points[points.length - 1]!;
  const totalDistance = last.distance;
  const unitMeters = getSplitUnitMeters(unitSystem);
  if (totalDistance <= 0 || last.time <= first.time) return [];

  type RawSplit = Omit<ActivitySplit, "number" | "isFastest">;
  const splits: RawSplit[] = [];

  let splitStartTime = first.time;
  let splitStartDistance = 0;
  let splitStartAltitude = first.altitude;
  let nextBoundary = unitMeters;
  let heartRateIntegral = 0;
  let heartRateWeight = 0;

  function addHeartRate(duration: number, sample: number | null): void {
    if (duration <= 0 || sample === null || !Number.isFinite(sample)) return;
    heartRateIntegral += sample * duration;
    heartRateWeight += duration;
  }

  function finishSplit(
    endTime: number,
    endDistance: number,
    endAltitude: number | null,
    isPartial: boolean,
  ): void {
    const duration = Math.max(0, endTime - splitStartTime);
    const distance = Math.max(0, endDistance - splitStartDistance);
    if (distance <= 0 || duration <= 0) return;
    splits.push({
      distanceMeters: distance,
      durationSeconds: duration,
      paceSecondsPerKm:
        distance > 0 ? duration / (distance / METERS_PER_KM) : null,
      averageHeartRate:
        heartRateWeight > 0
          ? Math.round(heartRateIntegral / heartRateWeight)
          : null,
      elevationDeltaMeters:
        splitStartAltitude !== null && endAltitude !== null
          ? endAltitude - splitStartAltitude
          : null,
      isPartial,
    });
  }

  let previous = first;
  for (let index = 1; index < points.length; index += 1) {
    const current = points[index]!;
    const segmentStartDistance = previous.distance;
    const segmentEndDistance = current.distance;
    const segmentDuration = current.time - previous.time;
    const segmentDistance = segmentEndDistance - segmentStartDistance;
    const hrSample = averageHeartRateSample(
      previous.heartRate,
      current.heartRate,
    );

    if (segmentDistance <= 0) {
      addHeartRate(segmentDuration, hrSample);
    } else {
      let segmentClock = previous.time;
      while (
        nextBoundary <= segmentEndDistance &&
        nextBoundary > segmentStartDistance
      ) {
        const fraction =
          (nextBoundary - segmentStartDistance) / segmentDistance;
        const boundaryTime = previous.time + segmentDuration * fraction;
        const boundaryAltitude = lerpNullable(
          previous.altitude,
          current.altitude,
          fraction,
        );
        addHeartRate(boundaryTime - segmentClock, hrSample);
        finishSplit(boundaryTime, nextBoundary, boundaryAltitude, false);
        splitStartTime = boundaryTime;
        splitStartDistance = nextBoundary;
        splitStartAltitude = boundaryAltitude;
        heartRateIntegral = 0;
        heartRateWeight = 0;
        segmentClock = boundaryTime;
        nextBoundary += unitMeters;
      }
      addHeartRate(current.time - segmentClock, hrSample);
    }
    previous = current;
  }

  const remainder = totalDistance - splitStartDistance;
  if (remainder > 0.01 && last.time > splitStartTime) {
    finishSplit(last.time, totalDistance, last.altitude, true);
  }

  const complete = splits.filter((split) => !split.isPartial);
  const pool = complete.length > 0 ? complete : splits;
  let fastest: RawSplit | null = null;
  for (const split of pool) {
    if (split.paceSecondsPerKm === null) continue;
    if (
      fastest === null ||
      (fastest.paceSecondsPerKm !== null &&
        split.paceSecondsPerKm < fastest.paceSecondsPerKm)
    ) {
      fastest = split;
    }
  }

  return splits.map((split, index) => ({
    ...split,
    number: index + 1,
    isFastest: split === fastest,
  }));
}
