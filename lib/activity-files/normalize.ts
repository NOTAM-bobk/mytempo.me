import { isValidDateKey } from "@/lib/date-keys";
import type {
  ActivityFileFormat,
  ActivityFileStreams,
  TrainingLoadSource,
} from "@/lib/activity-files/types";

/** A user-facing problem found while reading an activity file. */
export class ActivityFileParseError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ActivityFileParseError";
  }
}

/** One raw sample from a FIT record, GPX track point, or TCX trackpoint. */
export type RawSample = {
  /** Unix epoch milliseconds, or null when the point has no timestamp. */
  t: number | null;
  lat: number | null;
  lon: number | null;
  distance: number | null;
  hr: number | null;
  power: number | null;
  speed: number | null;
  cadence: number | null;
  altitude: number | null;
  temp: number | null;
};

export type RawTotals = {
  elapsedSeconds: number | null;
  movingSeconds: number | null;
  distanceMeters: number | null;
  calories: number | null;
  elevationGainMeters: number | null;
  averageHeartRate: number | null;
  maxHeartRate: number | null;
  averagePowerWatts: number | null;
  maxPowerWatts: number | null;
  trainingLoad: number | null;
};

export type RawActivity = {
  format: ActivityFileFormat;
  compressed: boolean;
  sport: string | null;
  title: string | null;
  startMs: number | null;
  /** Local wall-clock start in YYYY-MM-DDTHH:mm:ss form, when the file has it. */
  localStart: string | null;
  samples: RawSample[];
  totals: RawTotals;
};

export type ParsedActivityFile = {
  format: ActivityFileFormat;
  compressed: boolean;
  title: string;
  sport: string;
  startedAt: string;
  startedAtLocal: string;
  durationSeconds: number;
  movingTimeSeconds: number;
  distanceMeters: number | null;
  averageHeartRate: number | null;
  maxHeartRate: number | null;
  averagePowerWatts: number | null;
  maxPowerWatts: number | null;
  averageSpeedMps: number | null;
  elevationGainMeters: number | null;
  calories: number | null;
  trainingLoad: number | null;
  trainingLoadSource: TrainingLoadSource | null;
  sampleCount: number;
  streams: ActivityFileStreams;
};

export const EMPTY_RAW_TOTALS: RawTotals = {
  elapsedSeconds: null,
  movingSeconds: null,
  distanceMeters: null,
  calories: null,
  elevationGainMeters: null,
  averageHeartRate: null,
  maxHeartRate: null,
  averagePowerWatts: null,
  maxPowerWatts: null,
  trainingLoad: null,
};

/** Cap on stored samples per file. Longer recordings are decimated evenly. */
export const MAX_STORED_SAMPLES = 100_000;
const MAX_DURATION_SECONDS = 7 * 86_400;
const EARTH_RADIUS_METERS = 6_371_008.8;
const MOVING_SPEED_MPS = 0.5;

/**
 * Default thresholds for estimated training load when a file has no device
 * value. Load follows the familiar intensity-squared hours formula.
 */
export const DEFAULT_THRESHOLD_HEART_RATE = 160;
export const DEFAULT_THRESHOLD_POWER_WATTS = 250;

const SPORT_TITLE_LABELS: Record<string, string> = {
  Run: "Run",
  TrailRun: "Trail Run",
  Ride: "Ride",
  VirtualRide: "Virtual Ride",
  Swim: "Swim",
  WeightTraining: "Strength",
  Hike: "Hike",
  Walk: "Walk",
  Other: "Workout",
};

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function finiteOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function ranged(value: unknown, min: number, max: number): number | null {
  const number = finiteOrNull(value);
  return number !== null && number >= min && number <= max ? number : null;
}

/** Great-circle distance between two WGS84 points in metres. */
export function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = Math.PI / 180;
  const dLat = (lat2 - lat1) * toRad;
  const dLon = (lon2 - lon1) * toRad;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Map the many device sport names into the app's activity types. */
export function normalizeActivitySport(raw: string | null | undefined): string {
  const value = (raw ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!value) return "Other";
  if (value.includes("swim")) return "Swim";
  if (value.includes("trail") && value.includes("run")) return "TrailRun";
  if (value.includes("run") || value.includes("jog")) return "Run";
  if (
    value.includes("virtual") &&
    (value.includes("ride") || value.includes("cycl") || value.includes("bike"))
  ) {
    return "VirtualRide";
  }
  if (
    value.includes("cycl") ||
    value.includes("bik") ||
    value.includes("ride")
  ) {
    return "Ride";
  }
  if (value.includes("hik") || value.includes("trek")) return "Hike";
  if (value.includes("walk")) return "Walk";
  if (
    value.includes("weight") ||
    value.includes("strength") ||
    value.includes("training") ||
    value.includes("fitnessequipment") ||
    value.includes("yoga") ||
    value.includes("pilates") ||
    value.includes("elliptical") ||
    value.includes("crosstrainer") ||
    value.includes("hiit")
  ) {
    return "WeightTraining";
  }
  return "Other";
}

function average(values: readonly (number | null)[]): number | null {
  let sum = 0;
  let count = 0;
  for (const value of values) {
    if (value === null) continue;
    sum += value;
    count += 1;
  }
  return count > 0 ? sum / count : null;
}

function maximum(values: readonly (number | null)[]): number | null {
  let max: number | null = null;
  for (const value of values) {
    if (value === null) continue;
    if (max === null || value > max) max = value;
  }
  return max;
}

/**
 * Estimate training load from heart rate (threshold 160 bpm) or power
 * (threshold 250 W). Used only when the file has no device value.
 */
export function estimateTrainingLoad(input: {
  durationSeconds: number;
  averageHeartRate: number | null;
  averagePowerWatts: number | null;
}): { load: number; source: "heart_rate" | "power" } | null {
  if (!(input.durationSeconds > 0)) return null;
  const hours = input.durationSeconds / 3_600;
  if (input.averageHeartRate !== null && input.averageHeartRate >= 60) {
    const intensity = input.averageHeartRate / DEFAULT_THRESHOLD_HEART_RATE;
    const load = round(hours * intensity * intensity * 100, 1);
    return load > 0 ? { load, source: "heart_rate" } : null;
  }
  if (input.averagePowerWatts !== null && input.averagePowerWatts > 0) {
    const intensity = input.averagePowerWatts / DEFAULT_THRESHOLD_POWER_WATTS;
    const load = round(hours * intensity * intensity * 100, 1);
    return load > 0 ? { load, source: "power" } : null;
  }
  return null;
}

/** Local wall-clock start from a file, when it is a valid date-time. */
export function normalizeLocalStart(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const date = match[1]!;
  if (!isValidDateKey(date)) return null;
  if (Number(match[2]) > 23 || Number(match[3]) > 59 || Number(match[4]) > 59) {
    return null;
  }
  return value.trim();
}

function utcLocalStart(ms: number): string {
  return new Date(ms).toISOString().slice(0, 19);
}

/** Time-of-day title for files without a workout name, like "Morning Run". */
export function defaultActivityTitle(localStart: string, sport: string): string {
  const hour = Number(localStart.slice(11, 13));
  let period = "Night";
  if (Number.isFinite(hour)) {
    if (hour >= 5 && hour < 12) period = "Morning";
    else if (hour >= 12 && hour < 17) period = "Afternoon";
    else if (hour >= 17 && hour < 21) period = "Evening";
  }
  const label = SPORT_TITLE_LABELS[sport] ?? "Workout";
  return `${period} ${label}`;
}

function computeElevationGain(altitude: readonly (number | null)[]): number | null {
  let gain = 0;
  let count = 0;
  let previous: number | null = null;
  for (const value of altitude) {
    if (value === null) continue;
    count += 1;
    if (previous !== null) {
      const delta = value - previous;
      if (delta > 0.2) gain += delta;
    }
    previous = value;
  }
  return count >= 2 ? Math.round(gain) : null;
}

function buildStreams(
  samples: readonly { t: number; sample: RawSample }[],
  times: readonly number[],
): ActivityFileStreams {
  const length = samples.length;
  const createNullable = () => new Array<number | null>(length).fill(null);

  const heartrate = createNullable();
  const watts = createNullable();
  const cadence = createNullable();
  const altitude = createNullable();
  const temp = createNullable();
  const latitude = createNullable();
  const longitude = createNullable();
  let hasPower = false;

  for (let index = 0; index < length; index += 1) {
    const sample = samples[index]!.sample;
    const hr = ranged(sample.hr, 30, 250);
    if (hr !== null) heartrate[index] = Math.round(hr);
    const power = ranged(sample.power, 0, 2_500);
    if (power !== null) {
      watts[index] = Math.round(power);
      if (power > 0) hasPower = true;
    }
    const cad = ranged(sample.cadence, 0, 300);
    if (cad !== null) cadence[index] = Math.round(cad);
    const alt = ranged(sample.altitude, -500, 9_000);
    if (alt !== null) altitude[index] = round(alt, 1);
    const temperature = ranged(sample.temp, -60, 60);
    if (temperature !== null) temp[index] = round(temperature, 1);
    const lat = ranged(sample.lat, -90, 90);
    if (lat !== null) latitude[index] = round(lat, 6);
    const lon = ranged(sample.lon, -180, 180);
    if (lon !== null) longitude[index] = round(lon, 6);
  }

  // A power channel that only ever reads zero means no power sensor.
  if (!hasPower) watts.fill(null);

  // Distance: use the device's cumulative distance when present; otherwise
  // integrate the GPS track and ignore jumps no athlete could make.
  const distance = createNullable();
  const hasDeviceDistance = samples.some(({ sample }) => {
    const value = finiteOrNull(sample.distance);
    return value !== null && value >= 0;
  });
  if (hasDeviceDistance) {
    let running = 0;
    for (let index = 0; index < length; index += 1) {
      const value = finiteOrNull(samples[index]!.sample.distance);
      if (value !== null && value >= running) running = value;
      distance[index] = round(running, 2);
    }
  } else {
    let hasGps = false;
    let running = 0;
    let previous: { lat: number; lon: number; time: number } | null = null;
    for (let index = 0; index < length; index += 1) {
      const lat = latitude[index] ?? null;
      const lon = longitude[index] ?? null;
      const time = times[index];
      if (lat === null || lon === null || time === undefined) continue;
      if (!previous) {
        hasGps = true;
        previous = { lat, lon, time };
        distance[index] = 0;
        continue;
      }
      const delta = haversineMeters(previous.lat, previous.lon, lat, lon);
      const dt = time - previous.time;
      if (delta < 5_000 && (dt <= 0 || delta / dt <= 50)) running += delta;
      previous = { lat, lon, time };
      distance[index] = round(running, 2);
    }
    if (!hasGps) distance.fill(null);
  }

  // Speed: use the recorded speed, or derive it from distance over time.
  const speed = createNullable();
  for (let index = 0; index < length; index += 1) {
    const given = ranged(samples[index]!.sample.speed, 0, 150);
    if (given !== null) {
      speed[index] = round(given, 3);
      continue;
    }
    if (index === 0) continue;
    const before = distance[index - 1] ?? null;
    const after = distance[index] ?? null;
    const dt = (times[index] ?? 0) - (times[index - 1] ?? 0);
    if (before === null || after === null || !(dt > 0) || dt > 30) continue;
    const computed = (after - before) / dt;
    if (computed >= 0 && computed <= 150) speed[index] = round(computed, 3);
  }

  return {
    time: [...times],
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

/**
 * Turn raw parser output into clean, index-aligned JSON arrays and a
 * summary. Throws ActivityFileParseError when the file cannot make a workout.
 */
export function normalizeActivity(raw: RawActivity): ParsedActivityFile {
  const timed: { t: number; sample: RawSample }[] = [];
  for (const sample of raw.samples) {
    const t = finiteOrNull(sample.t);
    if (t !== null) timed.push({ t, sample });
  }
  timed.sort((a, b) => a.t - b.t);

  const deduped: { t: number; sample: RawSample }[] = [];
  for (const entry of timed) {
    if (deduped.length > 0 && deduped[deduped.length - 1]!.t === entry.t) {
      continue;
    }
    deduped.push(entry);
  }
  if (deduped.length === 0) {
    throw new ActivityFileParseError(
      "no_time",
      "This file has no time stamps. Export it again with time data, then upload it.",
    );
  }
  if (deduped.length < 2) {
    throw new ActivityFileParseError(
      "too_few_points",
      "This file has too few recorded points to build a workout.",
    );
  }

  let picked = deduped;
  if (picked.length > MAX_STORED_SAMPLES) {
    const stride = Math.ceil(picked.length / MAX_STORED_SAMPLES);
    const reduced: { t: number; sample: RawSample }[] = [];
    for (let index = 0; index < picked.length; index += stride) {
      reduced.push(picked[index]!);
    }
    const last = picked[picked.length - 1]!;
    if (reduced[reduced.length - 1] !== last) {
      // Stride picks can already fill the cap; drop the penultimate sample so
      // the stored count never exceeds MAX_STORED_SAMPLES.
      if (reduced.length >= MAX_STORED_SAMPLES) reduced.pop();
      reduced.push(last);
    }
    picked = reduced;
  }

  const firstT = picked[0]!.t;
  const lastT = picked[picked.length - 1]!.t;
  const rawStart = finiteOrNull(raw.startMs);
  const startMs =
    rawStart !== null && rawStart <= firstT && firstT - rawStart <= 3_600_000
      ? rawStart
      : firstT;
  const durationSeconds = Math.round((lastT - startMs) / 1_000);
  if (!(durationSeconds > 0)) {
    throw new ActivityFileParseError(
      "too_few_points",
      "This file has too few recorded points to build a workout.",
    );
  }
  if (durationSeconds > MAX_DURATION_SECONDS) {
    throw new ActivityFileParseError(
      "too_long",
      "This activity is longer than 7 days, which is not supported.",
    );
  }

  const times = picked.map((entry) =>
    round((entry.t - startMs) / 1_000, 3),
  );
  const streams = buildStreams(picked, times);
  const length = picked.length;

  /* ------------------------------ summary ------------------------------ */

  let lastDistance: number | null = null;
  for (let index = length - 1; index >= 0; index -= 1) {
    const value = streams.distance[index] ?? null;
    if (value !== null) {
      lastDistance = value;
      break;
    }
  }
  const rawDistance = finiteOrNull(raw.totals.distanceMeters);
  const distanceMeters =
    lastDistance !== null && lastDistance > 0
      ? round(lastDistance, 1)
      : rawDistance !== null && rawDistance > 0
        ? round(rawDistance, 1)
        : null;

  let computedMoving = 0;
  let hasSpeed = false;
  for (let index = 0; index < length; index += 1) {
    if (streams.speed[index] !== null) hasSpeed = true;
  }
  if (hasSpeed) {
    for (let index = 0; index < length - 1; index += 1) {
      // The speed sample at the end of each interval describes that interval
      // best, whether it was recorded or derived from distance.
      const speed = streams.speed[index + 1] ?? streams.speed[index] ?? null;
      if (speed !== null && speed >= MOVING_SPEED_MPS) {
        computedMoving += (times[index + 1] ?? 0) - (times[index] ?? 0);
      }
    }
  }
  const rawMoving = finiteOrNull(raw.totals.movingSeconds);
  let movingTimeSeconds: number;
  if (hasSpeed && computedMoving >= 1) {
    movingTimeSeconds = Math.min(
      durationSeconds,
      Math.max(1, Math.round(computedMoving)),
    );
  } else if (rawMoving !== null && rawMoving > 0) {
    movingTimeSeconds = Math.min(
      durationSeconds,
      Math.max(1, Math.round(rawMoving)),
    );
  } else {
    movingTimeSeconds = durationSeconds;
  }

  const meanHr = average(streams.heartrate);
  const rawAvgHr = finiteOrNull(raw.totals.averageHeartRate);
  const averageHeartRate =
    meanHr !== null
      ? round(meanHr, 1)
      : rawAvgHr !== null && rawAvgHr > 0
        ? round(rawAvgHr, 1)
        : null;
  const streamMaxHr = maximum(streams.heartrate);
  const rawMaxHr = finiteOrNull(raw.totals.maxHeartRate);
  const maxHeartRate =
    streamMaxHr !== null
      ? Math.round(streamMaxHr)
      : rawMaxHr !== null && rawMaxHr > 0
        ? Math.round(rawMaxHr)
        : null;

  const meanPower = average(streams.watts);
  const rawAvgPower = finiteOrNull(raw.totals.averagePowerWatts);
  const averagePowerWatts =
    meanPower !== null && meanPower > 0
      ? round(meanPower, 1)
      : rawAvgPower !== null && rawAvgPower > 0
        ? round(rawAvgPower, 1)
        : null;
  const streamMaxPower = maximum(streams.watts);
  const rawMaxPower = finiteOrNull(raw.totals.maxPowerWatts);
  const maxPowerWatts =
    streamMaxPower !== null && streamMaxPower > 0
      ? Math.round(streamMaxPower)
      : rawMaxPower !== null && rawMaxPower > 0
        ? Math.round(rawMaxPower)
        : null;

  const meanSpeed = average(streams.speed);
  const averageSpeedMps =
    distanceMeters !== null && movingTimeSeconds > 0
      ? round(distanceMeters / movingTimeSeconds, 2)
      : meanSpeed !== null
        ? round(meanSpeed, 2)
        : null;

  const rawGain = finiteOrNull(raw.totals.elevationGainMeters);
  const elevationGainMeters =
    rawGain !== null && rawGain > 0
      ? Math.round(rawGain)
      : computeElevationGain(streams.altitude);

  const rawCalories = finiteOrNull(raw.totals.calories);
  const calories =
    rawCalories !== null && rawCalories > 0 ? Math.round(rawCalories) : null;

  const deviceLoad = finiteOrNull(raw.totals.trainingLoad);
  let trainingLoad: number | null = null;
  let trainingLoadSource: TrainingLoadSource | null = null;
  if (deviceLoad !== null && deviceLoad > 0) {
    const rounded = round(deviceLoad, 1);
    if (rounded > 0) {
      trainingLoad = rounded;
      trainingLoadSource = "device";
    }
  } else {
    const estimated = estimateTrainingLoad({
      durationSeconds: movingTimeSeconds,
      averageHeartRate,
      averagePowerWatts,
    });
    if (estimated) {
      trainingLoad = estimated.load;
      trainingLoadSource = estimated.source;
    }
  }

  const startedAt = new Date(startMs).toISOString();
  const startedAtLocal =
    normalizeLocalStart(raw.localStart) ?? utcLocalStart(startMs);
  const sport = normalizeActivitySport(raw.sport);
  const embeddedTitle = raw.title
    ?.replace(/\s+/g, " ")
    .trim()
    .slice(0, 160);
  const title =
    embeddedTitle && embeddedTitle.length > 0
      ? embeddedTitle
      : defaultActivityTitle(startedAtLocal, sport);

  return {
    format: raw.format,
    compressed: raw.compressed,
    title,
    sport,
    startedAt,
    startedAtLocal,
    durationSeconds,
    movingTimeSeconds,
    distanceMeters,
    averageHeartRate,
    maxHeartRate,
    averagePowerWatts,
    maxPowerWatts,
    averageSpeedMps,
    elevationGainMeters,
    calories,
    trainingLoad,
    trainingLoadSource,
    sampleCount: length,
    streams,
  };
}
