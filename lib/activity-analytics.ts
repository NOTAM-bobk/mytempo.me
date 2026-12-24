import { buildDistanceAxis, STREAM_MIN_POINTS } from "@/lib/activity-analysis";
import type {
  ActivityDetail,
  ActivityStreams,
} from "@/lib/intervals/types";

/**
 * Aerobic decoupling from streams: the percentage change in efficiency
 * (power per heartbeat, or speed per heartbeat without power) from the first
 * half of the session to the second half. Returns null when the stream is too
 * short or lacks heart rate and effort data.
 */
export function computeAerobicDecoupling(
  streams: ActivityStreams | null | undefined,
): number | null {
  if (!streams) return null;
  const count = streams.time.length;
  if (count < 4) return null;

  const times = streams.time;
  const validTime = (index: number): number | null => {
    const time = times[index];
    return typeof time === "number" && Number.isFinite(time) && time >= 0
      ? time
      : null;
  };
  const heartRateAt = (index: number): number | null => {
    const value = streams.heartrate[index];
    return typeof value === "number" && Number.isFinite(value) && value > 0
      ? value
      : null;
  };
  const wattsAt = (index: number): number | null => {
    const value = streams.watts[index];
    return typeof value === "number" && Number.isFinite(value) && value > 0
      ? value
      : null;
  };
  const speedAt = (index: number): number | null => {
    const value = streams.speed[index];
    return typeof value === "number" && Number.isFinite(value) && value > 0
      ? value
      : null;
  };

  let powerSamples = 0;
  let speedSamples = 0;
  for (let index = 0; index < count; index += 1) {
    if (validTime(index) === null || heartRateAt(index) === null) continue;
    if (wattsAt(index) !== null) powerSamples += 1;
    if (speedAt(index) !== null) speedSamples += 1;
  }
  const usePower = powerSamples >= 4;
  const effortAt = usePower ? wattsAt : speedAt;
  if ((usePower ? powerSamples : speedSamples) < 4) return null;

  let firstTime: number | null = null;
  let lastTime: number | null = null;
  for (let index = 0; index < count; index += 1) {
    const time = validTime(index);
    if (time === null || effortAt(index) === null || heartRateAt(index) === null) {
      continue;
    }
    if (firstTime === null) firstTime = time;
    lastTime = time;
  }
  if (firstTime === null || lastTime === null) return null;
  if (lastTime - firstTime < 300) return null;
  const midpoint = (firstTime + lastTime) / 2;

  let effortFirst = 0;
  let effortSecond = 0;
  let hrFirst = 0;
  let hrSecond = 0;
  let durationFirst = 0;
  let durationSecond = 0;

  for (let index = 0; index < count - 1; index += 1) {
    const start = validTime(index);
    const end = validTime(index + 1);
    const effort = effortAt(index);
    const hr = heartRateAt(index);
    if (
      start === null ||
      end === null ||
      end <= start ||
      effort === null ||
      hr === null
    ) {
      continue;
    }
    const firstPart = Math.max(0, Math.min(end, midpoint) - start);
    const secondPart = Math.max(0, end - Math.max(start, midpoint));
    if (firstPart > 0) {
      effortFirst += effort * firstPart;
      hrFirst += hr * firstPart;
      durationFirst += firstPart;
    }
    if (secondPart > 0) {
      effortSecond += effort * secondPart;
      hrSecond += hr * secondPart;
      durationSecond += secondPart;
    }
  }

  if (durationFirst < 60 || durationSecond < 60) return null;
  const efficiencyFirst =
    effortFirst / durationFirst / (hrFirst / durationFirst);
  const efficiencySecond =
    effortSecond / durationSecond / (hrSecond / durationSecond);
  if (!(efficiencyFirst > 0) || !(efficiencySecond > 0)) return null;
  const decoupling =
    ((efficiencyFirst - efficiencySecond) / efficiencyFirst) * 100;
  if (!Number.isFinite(decoupling)) return null;
  return Math.round(decoupling * 10) / 10;
}
import type { SportGroupId } from "@/lib/sports";
import {
  formatDistanceShort,
  formatDuration,
  formatPace,
  formatSpeed,
  formatSwimPace,
  METERS_PER_MILE,
  type UnitSystem,
} from "@/lib/units";

const METERS_PER_KM = 1_000;
const FEET_PER_METER = 3.280_839_895;

export type ActivityHighlight = {
  id: string;
  label: string;
  value: string;
  hint: string;
};

export type ActivityBestEffort = {
  id: string;
  label: string;
  value: string;
  hint: string;
};

function positiveOrNull(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : null;
}

/**
 * Sport-aware analytics that work from the activity summary alone. Each card
 * only appears when the activity has the needed data, so strength sessions get
 * load and energy rates while runs, rides, and swims also get efficiency and
 * climbing metrics.
 */
export function buildActivityHighlights(
  detail: ActivityDetail,
  unitSystem: UnitSystem,
): ActivityHighlight[] {
  const highlights: ActivityHighlight[] = [];
  const heartRate = positiveOrNull(detail.averageHeartRate);
  const watts = positiveOrNull(detail.averageWatts);
  const speed = positiveOrNull(detail.averageSpeedMps);
  const movingTime = positiveOrNull(detail.movingTimeSeconds);

  if (watts !== null && heartRate !== null) {
    highlights.push({
      id: "efficiency",
      label: "Power per heartbeat",
      value: `${(watts / heartRate).toFixed(2)} W/bpm`,
      hint: "Aerobic efficiency",
    });
  } else if (speed !== null && heartRate !== null) {
    highlights.push({
      id: "efficiency",
      label: "Speed per heartbeat",
      value: `${((speed * 60) / heartRate).toFixed(2)} m/beat`,
      hint: "Aerobic efficiency",
    });
  }

  const elevation = positiveOrNull(detail.elevationGainMeters);
  const distance = positiveOrNull(detail.distanceMeters);
  if (elevation !== null && distance !== null) {
    if (unitSystem === "imperial") {
      const feet = elevation * FEET_PER_METER;
      const miles = distance / METERS_PER_MILE;
      highlights.push({
        id: "climb",
        label: "Climb per mile",
        value: `${(feet / miles).toFixed(1)} ft/mi`,
        hint: "Elevation gain per mile",
      });
    } else {
      const km = distance / METERS_PER_KM;
      highlights.push({
        id: "climb",
        label: "Climb per km",
        value: `${(elevation / km).toFixed(1)} m/km`,
        hint: "Elevation gain per km",
      });
    }
  }

  const load = positiveOrNull(detail.trainingLoad);
  if (load !== null && movingTime !== null) {
    const hours = movingTime / 3_600;
    highlights.push({
      id: "load-rate",
      label: "Load per hour",
      value: `${(load / hours).toFixed(1)} /h`,
      hint: "Training load per hour",
    });
  }

  const calories = positiveOrNull(detail.calories);
  if (calories !== null && movingTime !== null) {
    const hours = movingTime / 3_600;
    highlights.push({
      id: "energy-rate",
      label: "Energy per hour",
      value: `${Math.round(calories / hours)} kcal/h`,
      hint: "Calories burned per hour",
    });
  }

  return highlights;
}

/**
 * Fastest time to cover a target distance from the distance and time streams.
 * Distance decreases from GPS noise are held flat, and the finish time is
 * interpolated inside its sample segment. Returns null when the stream is too
 * short or the activity did not cover the distance.
 */
export function findFastestDistanceWindow(
  streams: ActivityStreams,
  targetMeters: number,
): number | null {
  if (!(targetMeters > 0)) return null;
  const axis = buildDistanceAxis(streams);
  if (!axis) return null;
  const times = streams.time;
  const count = Math.min(axis.length, times.length);
  if (count < STREAM_MIN_POINTS) return null;

  let best: number | null = null;
  let end = 1;
  for (let start = 0; start < count - 1; start += 1) {
    const startDistance = axis[start];
    const startTime = times[start];
    if (
      startDistance === undefined ||
      typeof startTime !== "number" ||
      !Number.isFinite(startTime)
    ) {
      continue;
    }
    if (end <= start) end = start + 1;
    while (end < count && (axis[end] ?? 0) - startDistance < targetMeters) {
      end += 1;
    }
    if (end >= count) break;
    const endTime = times[end];
    const endDistance = axis[end];
    const previousDistance = axis[end - 1];
    const previousTime = times[end - 1];
    if (
      typeof endTime !== "number" ||
      !Number.isFinite(endTime) ||
      endDistance === undefined ||
      previousDistance === undefined ||
      typeof previousTime !== "number" ||
      !Number.isFinite(previousTime)
    ) {
      continue;
    }
    const segment = endDistance - previousDistance;
    const targetEnd = startDistance + targetMeters;
    const fraction =
      segment > 0 ? (targetEnd - previousDistance) / segment : 1;
    const finishTime =
      previousTime +
      (endTime - previousTime) * Math.min(1, Math.max(0, fraction));
    const duration = finishTime - startTime;
    if (duration > 0 && Number.isFinite(duration)) {
      if (best === null || duration < best) best = duration;
    }
  }
  return best;
}

/**
 * Highest mean power over any window of the given length. Every sample time
 * starts a window, and samples with a timestamp inside the window are averaged.
 * Missing power samples are skipped. Returns null when the stream is shorter
 * than the window or has no power data.
 */
export function findBestPowerWindow(
  streams: ActivityStreams,
  windowSeconds: number,
): number | null {
  if (!(windowSeconds > 0)) return null;
  const count = Math.min(streams.time.length, streams.watts.length);
  if (count < 1) return null;
  const first = streams.time[0];
  const last = streams.time[count - 1];
  if (
    typeof first !== "number" ||
    !Number.isFinite(first) ||
    typeof last !== "number" ||
    !Number.isFinite(last) ||
    last - first < windowSeconds
  ) {
    return null;
  }

  const sums = new Float64Array(count + 1);
  const counts = new Int32Array(count + 1);
  for (let index = 0; index < count; index += 1) {
    const value = streams.watts[index];
    const valid =
      typeof value === "number" && Number.isFinite(value) && value >= 0;
    sums[index + 1] = (sums[index] ?? 0) + (valid ? value : 0);
    counts[index + 1] = (counts[index] ?? 0) + (valid ? 1 : 0);
  }

  let best: number | null = null;
  let end = 0;
  for (let start = 0; start < count; start += 1) {
    const startTime = streams.time[start];
    if (typeof startTime !== "number" || !Number.isFinite(startTime)) continue;
    if (startTime + windowSeconds > last + 1e-6) break;
    if (end < start) end = start;
    while (end + 1 < count) {
      const nextTime = streams.time[end + 1];
      if (typeof nextTime !== "number" || !Number.isFinite(nextTime)) break;
      if (nextTime - startTime > windowSeconds) break;
      end += 1;
    }
    const samples = (counts[end + 1] ?? 0) - (counts[start] ?? 0);
    if (samples <= 0) continue;
    const average =
      ((sums[end + 1] ?? 0) - (sums[start] ?? 0)) / samples;
    if (best === null || average > best) best = average;
  }
  return best;
}

const POWER_EFFORTS: readonly { seconds: number; label: string }[] = [
  { seconds: 5, label: "5-sec power" },
  { seconds: 60, label: "1-min power" },
  { seconds: 300, label: "5-min power" },
  { seconds: 1_200, label: "20-min power" },
];

function distanceTargets(
  group: SportGroupId,
  unitSystem: UnitSystem,
): number[] {
  const km = METERS_PER_KM;
  const mi = METERS_PER_MILE;
  if (group === "run" || group === "walk") {
    return unitSystem === "imperial"
      ? [mi, 5 * mi, 10 * mi, 21.0975 * km]
      : [km, 5 * km, 10 * km, 21.0975 * km];
  }
  if (group === "swim") return [100, 400, 1_000, 1_500];
  if (group === "ride") {
    return unitSystem === "imperial"
      ? [5 * mi, 10 * mi, 20 * mi, 50 * mi]
      : [5 * km, 10 * km, 20 * km, 50 * km];
  }
  return unitSystem === "imperial"
    ? [mi, 5 * mi, 10 * mi]
    : [km, 5 * km, 10 * km];
}

function distanceEffortLabel(
  group: SportGroupId,
  targetMeters: number,
  unitSystem: UnitSystem,
): string {
  if (group === "swim") {
    return targetMeters >= 1_000
      ? `${targetMeters / 1_000} km`
      : `${Math.round(targetMeters)} m`;
  }
  return formatDistanceShort(targetMeters, unitSystem);
}

function distanceEffortHint(
  group: SportGroupId,
  targetMeters: number,
  seconds: number,
  unitSystem: UnitSystem,
): string {
  if (group === "run" || group === "walk") {
    return formatPace(seconds / (targetMeters / METERS_PER_KM), unitSystem);
  }
  if (group === "swim") {
    return formatSwimPace(seconds / (targetMeters / 100), unitSystem);
  }
  return formatSpeed(targetMeters / seconds, unitSystem);
}

/**
 * Best efforts from the activity streams. Power sports get peak average power
 * for standard windows; activities with GPS distance get fastest times for
 * sport-specific distances. Rides use power and distance, runs and walks use
 * pace distances, swims use swim distances, and strength sessions get none.
 */
export function buildBestEfforts(
  detail: ActivityDetail,
  streams: ActivityStreams | null | undefined,
  group: SportGroupId,
  unitSystem: UnitSystem,
): ActivityBestEffort[] {
  if (!streams || streams.time.length < STREAM_MIN_POINTS) return [];
  const efforts: ActivityBestEffort[] = [];
  const weight = positiveOrNull(detail.weightKg);

  if (streams.watts.some((value) => typeof value === "number" && value > 0)) {
    for (const window of POWER_EFFORTS) {
      const average = findBestPowerWindow(streams, window.seconds);
      if (average === null) continue;
      efforts.push({
        id: `power-${window.seconds}`,
        label: window.label,
        value: `${Math.round(average)} W`,
        hint: weight !== null ? `${(average / weight).toFixed(1)} W/kg` : "Peak average",
      });
    }
  }

  const axis = buildDistanceAxis(streams);
  const totalDistance = axis ? (axis[axis.length - 1] ?? 0) : 0;
  if (totalDistance > 0) {
    for (const target of distanceTargets(group, unitSystem)) {
      if (target > totalDistance + 1) continue;
      const seconds = findFastestDistanceWindow(streams, target);
      if (seconds === null) continue;
      efforts.push({
        id: `distance-${Math.round(target)}`,
        label: `Fastest ${distanceEffortLabel(group, target, unitSystem)}`,
        value: formatDuration(seconds),
        hint: distanceEffortHint(group, target, seconds, unitSystem),
      });
    }
  }

  return efforts;
}
