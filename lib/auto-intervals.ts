/**
 * Auto intervals group a recorded activity stream into warm up, workout,
 * recovery, and cooldown blocks. Power is the first choice; speed and heart
 * rate are fallbacks for sessions without power. The function is pure so the
 * same grouping works for intervals.icu and Garmin-only streams.
 */
import type { ActivityInterval, ActivityStreams } from "@/lib/intervals/types";
import type { SportGroupId } from "@/lib/sports";

export type AutoIntervalInput = {
  streams: ActivityStreams;
  sportGroup: SportGroupId;
  ftpWatts?: number | null;
  weightedAverageWatts?: number | null;
  maxHeartRate?: number | null;
};

const MIN_SAMPLES = 4;
const MIN_ACTIVITY_SECONDS = 120;
const SMOOTH_WINDOW_SECONDS = 20;
const MIN_WORK_SECONDS = 20;
const MIN_GAP_SECONDS = 15;
const MIN_SEGMENT_SECONDS = 8;

type IndexedSample = { time: number; index: number };

type Signal = {
  raw: (number | null)[];
  values: (number | null)[];
  cut: number;
};

type Run = { value: boolean; start: number; end: number };

function positiveOrNull(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : null;
}

function finiteNonNegative(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : null;
}

function round(value: number | null, digits = 0): number | null {
  if (value === null) return null;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function percentile(values: readonly number[], fraction: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.round((sorted.length - 1) * fraction)),
  );
  return sorted[index] ?? null;
}

function collectSamples(streams: ActivityStreams): IndexedSample[] {
  const samples: IndexedSample[] = [];
  let last = -Infinity;
  for (let index = 0; index < streams.time.length; index += 1) {
    const time = streams.time[index];
    if (
      typeof time !== "number" ||
      !Number.isFinite(time) ||
      time < 0 ||
      time <= last
    ) {
      continue;
    }
    samples.push({ time, index });
    last = time;
  }
  return samples;
}

function smoothByTime(
  times: readonly number[],
  values: readonly (number | null)[],
  windowSeconds: number,
): (number | null)[] {
  const count = times.length;
  const result: (number | null)[] = new Array<number | null>(count).fill(null);
  let start = 0;
  let sum = 0;
  let weight = 0;

  for (let index = 0; index < count; index += 1) {
    const value = values[index] ?? null;
    if (value !== null && Number.isFinite(value)) {
      sum += value;
      weight += 1;
    }
    while (
      start <= index &&
      times[index]! - (times[start] ?? 0) > windowSeconds
    ) {
      const leaving = values[start] ?? null;
      if (leaving !== null && Number.isFinite(leaving)) {
        sum -= leaving;
        weight -= 1;
      }
      start += 1;
    }
    result[index] = weight > 0 ? sum / weight : null;
  }

  // Carry a value across missing samples so short gaps do not split blocks.
  let last: number | null = null;
  for (let index = 0; index < count; index += 1) {
    const value = result[index] ?? null;
    if (value !== null) last = value;
    else if (last !== null) result[index] = last;
  }
  const first = result.find((value) => value !== null) ?? null;
  if (first !== null) {
    for (let index = 0; index < count && result[index] === null; index += 1) {
      result[index] = first;
    }
  }
  return result;
}

function speedSeries(
  streams: ActivityStreams,
  samples: readonly IndexedSample[],
): (number | null)[] {
  const direct = samples.map(({ index }) =>
    positiveOrNull(streams.speed[index]),
  );
  if (direct.filter((value) => value !== null).length >= MIN_SAMPLES) {
    return direct;
  }

  // No speed stream: derive speed from the distance stream.
  const derived: (number | null)[] = new Array<number | null>(
    samples.length,
  ).fill(null);
  let previousDistance: number | null = null;
  let previousTime: number | null = null;
  for (let index = 0; index < samples.length; index += 1) {
    const sample = samples[index]!;
    const distance = finiteNonNegative(streams.distance[sample.index]);
    if (
      distance !== null &&
      previousDistance !== null &&
      previousTime !== null
    ) {
      const dt = sample.time - previousTime;
      if (dt > 0 && distance > previousDistance) {
        derived[index] = (distance - previousDistance) / dt;
      }
    }
    if (distance !== null) {
      previousDistance = distance;
      previousTime = sample.time;
    }
  }
  return derived;
}

function chooseSignal(
  streams: ActivityStreams,
  samples: readonly IndexedSample[],
  input: AutoIntervalInput,
): Signal | null {
  const times = samples.map((sample) => sample.time);

  const powerRaw = samples.map(({ index }) =>
    finiteNonNegative(streams.watts[index]),
  );
  const power = smoothByTime(times, powerRaw, SMOOTH_WINDOW_SECONDS);
  const powerValues = power.filter(
    (value): value is number => value !== null && value > 0,
  );
  if (powerValues.length >= MIN_SAMPLES) {
    const p95 = percentile(powerValues, 0.95) ?? 0;
    const ftp = positiveOrNull(input.ftpWatts);
    const weighted = positiveOrNull(input.weightedAverageWatts);
    const cut =
      ftp !== null
        ? ftp * 0.85
        : weighted !== null
          ? weighted * 0.92
          : p95 * 0.85;
    if (cut > 0) return { raw: powerRaw, values: power, cut };
  }

  const speedRaw = speedSeries(streams, samples);
  const speed = smoothByTime(times, speedRaw, SMOOTH_WINDOW_SECONDS);
  const speedValues = speed.filter(
    (value): value is number => value !== null && value > 0,
  );
  if (speedValues.length >= MIN_SAMPLES) {
    const p95 = percentile(speedValues, 0.95) ?? 0;
    if (p95 > 0) return { raw: speedRaw, values: speed, cut: p95 * 0.92 };
  }

  const hrRaw = samples.map(({ index }) =>
    positiveOrNull(streams.heartrate[index]),
  );
  const hr = smoothByTime(times, hrRaw, SMOOTH_WINDOW_SECONDS);
  const hrValues = hr.filter(
    (value): value is number => value !== null && value > 0,
  );
  if (hrValues.length >= MIN_SAMPLES) {
    const maxHr = positiveOrNull(input.maxHeartRate);
    const p95 = percentile(hrValues, 0.95) ?? 0;
    const cut =
      maxHr !== null && maxHr > p95 * 0.7 ? maxHr * 0.85 : p95 * 0.92;
    if (cut > 0) return { raw: hrRaw, values: hr, cut };
  }

  return null;
}

function segmentEndTime(
  samples: readonly IndexedSample[],
  run: Run,
): number {
  if (run.end + 1 < samples.length) return samples[run.end + 1]!.time;
  return samples[run.end]!.time;
}

function segmentDuration(
  samples: readonly IndexedSample[],
  run: Run,
): number {
  return segmentEndTime(samples, run) - samples[run.start]!.time;
}

function buildRuns(work: readonly boolean[]): Run[] {
  const runs: Run[] = [];
  for (let index = 0; index < work.length; index += 1) {
    const value = work[index] ?? false;
    const last = runs[runs.length - 1];
    if (last && last.value === value) last.end = index;
    else runs.push({ value, start: index, end: index });
  }
  return runs;
}

function mergeRuns(runs: readonly Run[]): Run[] {
  const merged: Run[] = [];
  for (const run of runs) {
    const last = merged[merged.length - 1];
    if (last && last.value === run.value) last.end = run.end;
    else merged.push({ ...run });
  }
  return merged;
}

function cleanRuns(samples: readonly IndexedSample[], runs: Run[]): Run[] {
  // Fill short dips between work blocks so a brief hesitation stays work.
  const filled = runs.map((run, index) => {
    if (run.value) return { ...run };
    const previous = runs[index - 1];
    const next = runs[index + 1];
    if (previous?.value && next?.value) {
      const gap =
        samples[next.start]!.time - samples[previous.end]!.time;
      if (gap <= MIN_GAP_SECONDS) return { ...run, value: true };
    }
    return { ...run };
  });
  let result = mergeRuns(filled);

  // Ignore short power spikes that are not a real effort.
  result = mergeRuns(
    result.map((run) => {
      if (!run.value) return { ...run };
      return segmentDuration(samples, run) < MIN_WORK_SECONDS
        ? { ...run, value: false }
        : { ...run };
    }),
  );

  // Merge tiny false slivers into the work block next to them.
  result = mergeRuns(
    result.map((run, index) => {
      if (run.value) return { ...run };
      const previous = result[index - 1];
      const next = result[index + 1];
      if (
        segmentDuration(samples, run) < MIN_SEGMENT_SECONDS &&
        (previous?.value || next?.value)
      ) {
        return { ...run, value: true };
      }
      return { ...run };
    }),
  );
  return result;
}

/**
 * Move work block edges back onto the raw threshold crossing. Smoothing
 * delays the edges, so this keeps interval averages and boundaries honest.
 */
function snapWorkEdges(
  samples: readonly IndexedSample[],
  raw: readonly (number | null)[],
  cut: number,
  runs: readonly Run[],
): Run[] {
  const flipped = raw.map((value) => value !== null && value >= cut);
  const work = runs
    .filter((run) => run.value)
    .map((run) => {
      let start = run.start;
      let end = run.end;
      let bestStartDistance = Infinity;
      let bestEndDistance = Infinity;
      for (let index = 0; index < samples.length; index += 1) {
        const sample = samples[index]!;
        if (!flipped[index]) continue;
        const startDistance = Math.abs(sample.time - samples[run.start]!.time);
        if (
          startDistance <= SMOOTH_WINDOW_SECONDS &&
          (index === 0 || !flipped[index - 1]) &&
          startDistance < bestStartDistance
        ) {
          start = index;
          bestStartDistance = startDistance;
        }
        const endDistance = Math.abs(sample.time - samples[run.end]!.time);
        if (
          endDistance <= SMOOTH_WINDOW_SECONDS &&
          (index === samples.length - 1 || !flipped[index + 1]) &&
          endDistance < bestEndDistance
        ) {
          end = index;
          bestEndDistance = endDistance;
        }
      }
      return { value: true, start, end: Math.max(start, end) };
    });

  const flags = new Array<boolean>(samples.length).fill(false);
  for (const run of work) {
    for (let index = run.start; index <= run.end; index += 1) {
      flags[index] = true;
    }
  }
  return buildRuns(flags);
}

function buildInterval(
  streams: ActivityStreams,
  samples: readonly IndexedSample[],
  run: Run,
  label: string,
  index: number,
): ActivityInterval | null {
  const startTime = samples[run.start]!.time;
  const endTime = segmentEndTime(samples, run);
  const duration = endTime - startTime;
  if (!(duration > 0)) return null;

  let wattsSum = 0;
  let wattsCount = 0;
  let hrSum = 0;
  let hrCount = 0;
  let maxHeartRate: number | null = null;
  let cadenceSum = 0;
  let cadenceCount = 0;
  let speedSum = 0;
  let speedCount = 0;
  let firstDistance: number | null = null;
  let lastDistance: number | null = null;

  for (let cursor = run.start; cursor <= run.end; cursor += 1) {
    const position = samples[cursor]!.index;
    const watts = finiteNonNegative(streams.watts[position]);
    if (watts !== null) {
      wattsSum += watts;
      wattsCount += 1;
    }
    const heartRate = positiveOrNull(streams.heartrate[position]);
    if (heartRate !== null) {
      hrSum += heartRate;
      hrCount += 1;
      if (maxHeartRate === null || heartRate > maxHeartRate) {
        maxHeartRate = heartRate;
      }
    }
    const cadence = positiveOrNull(streams.cadence[position]);
    if (cadence !== null) {
      cadenceSum += cadence;
      cadenceCount += 1;
    }
    const speed = positiveOrNull(streams.speed[position]);
    if (speed !== null) {
      speedSum += speed;
      speedCount += 1;
    }
    const distance = finiteNonNegative(streams.distance[position]);
    if (distance !== null) {
      if (firstDistance === null) firstDistance = distance;
      lastDistance = distance;
    }
  }

  const distanceMeters =
    firstDistance !== null &&
    lastDistance !== null &&
    lastDistance > firstDistance
      ? lastDistance - firstDistance
      : null;
  const averageSpeedMps =
    speedCount > 0
      ? speedSum / speedCount
      : distanceMeters !== null
        ? distanceMeters / duration
        : null;

  return {
    id: `auto-${index + 1}`,
    type: null,
    label,
    startIndex: null,
    endIndex: null,
    startTimeSeconds: round(startTime),
    endTimeSeconds: round(endTime),
    movingTimeSeconds: round(duration),
    elapsedTimeSeconds: round(duration),
    distanceMeters: round(distanceMeters, 1),
    averageSpeedMps: round(averageSpeedMps, 2),
    averageWatts: wattsCount > 0 ? Math.round(wattsSum / wattsCount) : null,
    weightedAverageWatts: null,
    averageHeartRate: hrCount > 0 ? Math.round(hrSum / hrCount) : null,
    maxHeartRate: maxHeartRate !== null ? Math.round(maxHeartRate) : null,
    averageCadence: cadenceCount > 0 ? Math.round(cadenceSum / cadenceCount) : null,
  };
}

/**
 * Detect auto intervals from activity streams. Returns an empty list when the
 * streams have no usable power, speed, or heart-rate data.
 */
export function detectAutoIntervals(
  input: AutoIntervalInput,
): ActivityInterval[] {
  const { streams } = input;
  const samples = collectSamples(streams);
  if (samples.length < MIN_SAMPLES) return [];
  const totalSeconds =
    samples[samples.length - 1]!.time - samples[0]!.time;
  if (totalSeconds < MIN_ACTIVITY_SECONDS) return [];

  const signal = chooseSignal(streams, samples, input);
  if (!signal) return [];

  const work = signal.values.map(
    (value) => value !== null && value >= signal.cut,
  );
  const runs = snapWorkEdges(
    samples,
    signal.raw,
    signal.cut,
    cleanRuns(samples, buildRuns(work)),
  );
  const firstWorkIndex = runs.findIndex((run) => run.value);
  const lastWorkIndex = runs.findLastIndex((run) => run.value);

  const intervals: ActivityInterval[] = [];
  runs.forEach((run, runIndex) => {
    let label = "Workout";
    if (firstWorkIndex !== -1) {
      if (!run.value) {
        if (runIndex < firstWorkIndex) label = "Warm up";
        else if (runIndex > lastWorkIndex) label = "Cooldown";
        else label = "Recovery";
      }
    }
    const interval = buildInterval(
      streams,
      samples,
      run,
      label,
      intervals.length,
    );
    if (interval) intervals.push(interval);
  });
  return intervals;
}
