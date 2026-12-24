import type { ActivityStreams } from "@/lib/intervals/types";

/**
 * Data spike and drop correction for activity streams.
 *
 * Sensors drop out, log a zero for a few seconds, or produce a single wild
 * reading. Recorded time also includes stoplights and coffee stops. This
 * module fixes those problems in memory without touching the stored file:
 *
 * 1. Zero readings and dropouts in heart rate and power are filled by linear
 *    interpolation when the gap is short (up to 30 seconds).
 * 2. Single-sample spikes are replaced by the median of nearby samples.
 * 3. Stopped stretches (slow speed for at least 10 seconds) can be left out
 *    of the averages, so pace, heart rate, and power reflect moving time.
 */

export type ActivityCleanOptions = {
  /** Fill zero and short dropout readings in heart rate and power. */
  fixZeros: boolean;
  /** Replace single-sample spikes with the local median. */
  smoothSpikes: boolean;
  /** Leave detected stop time out of the corrected averages. */
  excludeStoppedTime: boolean;
};

export const DEFAULT_ACTIVITY_CLEAN_OPTIONS: ActivityCleanOptions = {
  fixZeros: true,
  smoothSpikes: true,
  excludeStoppedTime: true,
};

export type AverageComparison = {
  raw: number | null;
  corrected: number | null;
};

export type ActivityCleanReport = {
  /** Missing heart rate or power samples filled from nearby values. */
  dropoutsFilled: number;
  /** Suspicious zero or out-of-range heart rate and power readings fixed. */
  zeroReadingsFixed: number;
  /** Single-sample spikes replaced with a local median. */
  spikesSmoothed: number;
  /** Seconds spent stopped (slow speed for 10 seconds or more). */
  stoppedSeconds: number;
  /** Seconds left after removing stop time. */
  movingSeconds: number;
  totalSeconds: number;
  averageHeartRate: AverageComparison;
  averagePowerWatts: AverageComparison;
  averageSpeedMps: AverageComparison;
};

export type CleanedActivityStreams = {
  streams: ActivityStreams;
  report: ActivityCleanReport;
};

type NumericChannel = "heartrate" | "watts" | "speed" | "altitude" | "temp";

const REPAIR_CHANNELS: readonly NumericChannel[] = ["heartrate", "watts"];
const SPIKE_CHANNELS: readonly NumericChannel[] = [
  "heartrate",
  "watts",
  "speed",
  "altitude",
  "temp",
];

/** Intervals slower than this count as not moving. */
export const MOVING_SPEED_MPS = 0.5;
/** A slow stretch must last this long to count as a stop. */
export const MIN_STOP_SECONDS = 10;
/** Longest heart rate or power gap that is filled by interpolation. */
export const MAX_DROPOUT_SECONDS = 30;

const SPIKE_MIN_MARGIN: Record<NumericChannel, number> = {
  heartrate: 12,
  watts: 80,
  speed: 1.2,
  altitude: 40,
  temp: 6,
};

const SPIKE_RELATIVE_MARGIN: Record<NumericChannel, number> = {
  heartrate: 0.12,
  watts: 0.4,
  speed: 0.6,
  altitude: 0.15,
  temp: 0.5,
};

const SPIKE_WINDOW_SECONDS = 12;

function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function roundChannel(channel: NumericChannel, value: number): number {
  if (channel === "heartrate" || channel === "watts") return Math.round(value);
  if (channel === "speed") return roundTo(value, 3);
  return roundTo(value, 1);
}

function finiteOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function isSuspectReading(channel: NumericChannel, value: number | null): boolean {
  if (value === null) return true;
  if (channel === "heartrate") return value < 30 || value > 250;
  if (channel === "watts") return value === 0;
  return false;
}

/** Fill short gaps of zero or missing readings in one channel. */
function repairChannel(
  channel: NumericChannel,
  times: readonly number[],
  values: (number | null)[],
): { dropouts: number; zeros: number } {
  const count = values.length;
  let dropouts = 0;
  let zeros = 0;
  let index = 0;

  while (index < count) {
    if (!isSuspectReading(channel, values[index] ?? null)) {
      index += 1;
      continue;
    }
    const start = index;
    while (index < count && isSuspectReading(channel, values[index] ?? null)) {
      index += 1;
    }
    const end = index - 1;
    const previous = start - 1;
    const next = end + 1;
    if (previous < 0 || next >= count) continue;

    const previousValue = values[previous] ?? null;
    const nextValue = values[next] ?? null;
    if (previousValue === null || nextValue === null) continue;
    // A zero that sits at the edge of a stop is a real zero (coasting or
    // standing still), not a sensor dropout.
    if (channel === "watts" && (previousValue <= 0 || nextValue <= 0)) continue;
    if (channel === "heartrate" && (previousValue < 30 || nextValue < 30)) continue;

    const previousTime = times[previous] ?? previous;
    const nextTime = times[next] ?? next;
    const gapSeconds = nextTime - previousTime;
    if (!(gapSeconds > 0) || gapSeconds > MAX_DROPOUT_SECONDS) continue;

    for (let cursor = start; cursor <= end; cursor += 1) {
      const time = times[cursor] ?? cursor;
      const fraction = Math.min(
        1,
        Math.max(0, (time - previousTime) / gapSeconds),
      );
      const filled = previousValue + (nextValue - previousValue) * fraction;
      if (values[cursor] === null) dropouts += 1;
      else zeros += 1;
      values[cursor] = roundChannel(channel, filled);
    }
  }

  return { dropouts, zeros };
}

/**
 * Replace single-sample spikes with the average of the nearest samples on
 * each side. A value only counts as a spike when it jumps beyond BOTH
 * neighbours in the same direction, so real step changes (starting a hard
 * effort, rolling to a stop) are left alone.
 */
function smoothChannelSpikes(
  channel: NumericChannel,
  times: readonly number[],
  values: (number | null)[],
): { values: (number | null)[]; spikes: number } {
  const count = values.length;
  const result = [...values];
  let spikes = 0;
  const minMargin = SPIKE_MIN_MARGIN[channel];
  const relativeMargin = SPIKE_RELATIVE_MARGIN[channel];

  const neighbour = (index: number, direction: -1 | 1): number | null => {
    const time = times[index] ?? index;
    for (
      let cursor = index + direction;
      cursor >= 0 && cursor < count;
      cursor += direction
    ) {
      const neighbourTime = times[cursor] ?? cursor;
      if (Math.abs(neighbourTime - time) > SPIKE_WINDOW_SECONDS) return null;
      const value = values[cursor] ?? null;
      if (value !== null) return value;
    }
    return null;
  };

  for (let index = 0; index < count; index += 1) {
    const value = values[index] ?? null;
    if (value === null) continue;
    const previous = neighbour(index, -1);
    const next = neighbour(index, 1);
    if (previous === null || next === null) continue;
    const lower = Math.min(previous, next);
    const upper = Math.max(previous, next);
    const local = (previous + next) / 2;
    const margin = Math.max(minMargin, Math.abs(local) * relativeMargin);
    if (value > upper + margin || value < lower - margin) {
      result[index] = roundChannel(channel, local);
      spikes += 1;
    }
  }

  return { values: result, spikes };
}

function copySeries(
  streams: ActivityStreams,
  channel: keyof ActivityStreams,
): (number | null)[] {
  const source = streams[channel];
  return Array.isArray(source) ? [...source] : [];
}

/**
 * Mark intervals between two samples that look stopped: slow speed for at
 * least MIN_STOP_SECONDS. Short pauses (a brake tap at a corner) stay in.
 */
function detectStoppedIntervals(streams: ActivityStreams): boolean[] {
  const count = streams.time.length;
  const intervalCount = Math.max(0, count - 1);
  const stopped = new Array<boolean>(intervalCount).fill(false);
  if (intervalCount === 0) return stopped;

  const hasSpeed = streams.speed.some((value) => finiteOrNull(value) !== null);
  const hasDistance = streams.distance.some((value) => finiteOrNull(value) !== null);
  const hasCadence = streams.cadence.some((value) => finiteOrNull(value) !== null);
  const hasPower = streams.watts.some((value) => finiteOrNull(value) !== null);
  const nonMoving = new Array<boolean>(intervalCount).fill(false);

  for (let index = 0; index < intervalCount; index += 1) {
    const deltaSeconds =
      (streams.time[index + 1] ?? 0) - (streams.time[index] ?? 0);
    if (!(deltaSeconds > 0)) continue;
    let moving: boolean | null = null;

    if (hasSpeed) {
      const speed =
        finiteOrNull(streams.speed[index + 1]) ?? finiteOrNull(streams.speed[index]);
      if (speed !== null) moving = speed >= MOVING_SPEED_MPS;
    }
    if (moving === null && hasDistance && deltaSeconds <= 30) {
      const before = finiteOrNull(streams.distance[index]);
      const after = finiteOrNull(streams.distance[index + 1]);
      if (before !== null && after !== null) {
        moving = Math.max(0, after - before) / deltaSeconds >= MOVING_SPEED_MPS;
      }
    }
    if (moving === null && (hasCadence || hasPower)) {
      const cadence =
        finiteOrNull(streams.cadence[index + 1]) ?? finiteOrNull(streams.cadence[index]);
      const power =
        finiteOrNull(streams.watts[index + 1]) ?? finiteOrNull(streams.watts[index]);
      moving = (cadence !== null && cadence > 0) || (power !== null && power > 15);
    }
    if (moving === null) moving = true;
    nonMoving[index] = !moving;
  }

  let index = 0;
  while (index < intervalCount) {
    if (!nonMoving[index]) {
      index += 1;
      continue;
    }
    const start = index;
    while (index < intervalCount && nonMoving[index]) index += 1;
    const end = index - 1;
    const startTime = streams.time[start] ?? 0;
    const endTime = streams.time[end + 1] ?? startTime;
    if (endTime - startTime >= MIN_STOP_SECONDS) {
      for (let cursor = start; cursor <= end; cursor += 1) stopped[cursor] = true;
    }
  }

  return stopped;
}

type Averages = {
  averageHeartRate: number | null;
  averagePowerWatts: number | null;
  averageSpeedMps: number | null;
};

function computeAverages(
  streams: ActivityStreams,
  stopped: readonly boolean[],
  excludeStoppedTime: boolean,
): Averages {
  const count = streams.time.length;
  let hrSum = 0;
  let hrSeconds = 0;
  let powerSum = 0;
  let powerSeconds = 0;
  let speedSum = 0;
  let speedSeconds = 0;
  let distanceMeters = 0;
  let distanceSeconds = 0;

  for (let index = 0; index < count - 1; index += 1) {
    if (excludeStoppedTime && stopped[index]) continue;
    const deltaSeconds =
      (streams.time[index + 1] ?? 0) - (streams.time[index] ?? 0);
    if (!(deltaSeconds > 0)) continue;

    const hr =
      finiteOrNull(streams.heartrate[index + 1]) ?? finiteOrNull(streams.heartrate[index]);
    if (hr !== null && hr >= 30 && hr <= 250) {
      hrSum += hr * deltaSeconds;
      hrSeconds += deltaSeconds;
    }
    const power =
      finiteOrNull(streams.watts[index + 1]) ?? finiteOrNull(streams.watts[index]);
    if (power !== null && power > 0) {
      powerSum += power * deltaSeconds;
      powerSeconds += deltaSeconds;
    }
    const before = finiteOrNull(streams.distance[index]);
    const after = finiteOrNull(streams.distance[index + 1]);
    if (before !== null && after !== null) {
      distanceMeters += Math.max(0, after - before);
      distanceSeconds += deltaSeconds;
    }
    const speed =
      finiteOrNull(streams.speed[index + 1]) ?? finiteOrNull(streams.speed[index]);
    if (speed !== null) {
      speedSum += speed * deltaSeconds;
      speedSeconds += deltaSeconds;
    }
  }

  const averageSpeedMps =
    distanceSeconds > 0 && distanceMeters > 0
      ? roundTo(distanceMeters / distanceSeconds, 2)
      : speedSeconds > 0
        ? roundTo(speedSum / speedSeconds, 2)
        : null;

  return {
    averageHeartRate: hrSeconds > 0 ? roundTo(hrSum / hrSeconds, 1) : null,
    averagePowerWatts: powerSeconds > 0 ? roundTo(powerSum / powerSeconds, 1) : null,
    averageSpeedMps,
  };
}

/**
 * Produce corrected streams and a report of what changed. The input streams
 * are never mutated; the returned streams are new arrays with the same shape.
 */
export function cleanActivityStreams(
  streams: ActivityStreams,
  options: ActivityCleanOptions = DEFAULT_ACTIVITY_CLEAN_OPTIONS,
): CleanedActivityStreams {
  const count = streams.time.length;
  const time = [...streams.time];
  const next: ActivityStreams = {
    ...streams,
    time,
    distance: copySeries(streams, "distance"),
    watts: copySeries(streams, "watts"),
    heartrate: copySeries(streams, "heartrate"),
    speed: copySeries(streams, "speed"),
    cadence: copySeries(streams, "cadence"),
    altitude: copySeries(streams, "altitude"),
    temp: copySeries(streams, "temp"),
    latitude: copySeries(streams, "latitude"),
    longitude: copySeries(streams, "longitude"),
  };

  const stopped = detectStoppedIntervals(streams);
  let stoppedSeconds = 0;
  let totalSeconds = 0;
  for (let index = 0; index < count - 1; index += 1) {
    const deltaSeconds = (time[index + 1] ?? 0) - (time[index] ?? 0);
    if (!(deltaSeconds > 0)) continue;
    totalSeconds += deltaSeconds;
    if (stopped[index]) stoppedSeconds += deltaSeconds;
  }
  const rawAverages = computeAverages(streams, stopped, false);

  let dropoutsFilled = 0;
  let zeroReadingsFixed = 0;
  let spikesSmoothed = 0;

  if (count >= 2 && options.fixZeros) {
    for (const channel of REPAIR_CHANNELS) {
      const repaired = repairChannel(channel, time, next[channel]);
      dropoutsFilled += repaired.dropouts;
      zeroReadingsFixed += repaired.zeros;
    }
  }

  if (count >= 2 && options.smoothSpikes) {
    for (const channel of SPIKE_CHANNELS) {
      const smoothed = smoothChannelSpikes(channel, time, next[channel]);
      (next[channel] as (number | null)[]) = smoothed.values;
      spikesSmoothed += smoothed.spikes;
    }
  }

  const correctedAverages = computeAverages(
    next,
    stopped,
    options.excludeStoppedTime,
  );
  const removedStoppedSeconds = options.excludeStoppedTime ? stoppedSeconds : 0;
  const movingSeconds = Math.max(0, totalSeconds - removedStoppedSeconds);

  return {
    streams: next,
    report: {
      dropoutsFilled,
      zeroReadingsFixed,
      spikesSmoothed,
      stoppedSeconds,
      movingSeconds,
      totalSeconds,
      averageHeartRate: {
        raw: rawAverages.averageHeartRate,
        corrected: correctedAverages.averageHeartRate,
      },
      averagePowerWatts: {
        raw: rawAverages.averagePowerWatts,
        corrected: correctedAverages.averagePowerWatts,
      },
      averageSpeedMps: {
        raw: rawAverages.averageSpeedMps,
        corrected: correctedAverages.averageSpeedMps,
      },
    },
  };
}
