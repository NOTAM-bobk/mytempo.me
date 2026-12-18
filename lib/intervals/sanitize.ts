import { computeSplits } from "./splits";
import {
  ACTIVITY_STREAM_TYPES,
  type ActivityDetail,
  type ActivityInterval,
  type ActivityStreamsResponse,
  type ActivityStreamType,
  type ActivitySummary,
  type AthleteProfile,
  type CalendarEventSummary,
  type SanitizedActivityStream,
  type WellnessDay,
} from "./types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function asText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asPositive(value: unknown): number | null {
  const number = asNumber(value);
  return number !== null && number > 0 ? number : null;
}

function asNonNegative(value: unknown): number | null {
  const number = asNumber(value);
  return number !== null && number >= 0 ? number : null;
}

function asBoolean(value: unknown): boolean | null {
  return typeof value === "boolean" ? value : null;
}

function asId(value: unknown): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed.slice(0, 80) : null;
  }
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

function clip(value: string | null, maxLength: number): string | null {
  if (value === null) return null;
  return value.length > maxLength ? value.slice(0, maxLength) : value;
}

/**
 * Build a fresh object from an explicit allowlist of fields. Anything else
 * on the upstream athlete object (including `icu_api_key`, email, tokens, or
 * fields added in the future) is dropped here.
 */
export function toPublicAthlete(raw: unknown): AthleteProfile | null {
  if (!isRecord(raw)) return null;

  const record = raw;
  const id = asText(record.id);
  if (!id) return null;

  const firstName = asText(record.firstname);
  const lastName = asText(record.lastname);
  const combinedName = [firstName, lastName].filter(Boolean).join(" ");
  const name = asText(record.name) ?? (combinedName || "Athlete");
  const weight = asNumber(record.weight);

  return {
    id,
    name,
    firstName,
    lastName,
    measurementPreference: asText(record.measurement_preference),
    weightKg: weight !== null && weight > 0 ? weight : null,
    weightPrefLb: asBoolean(record.weight_pref_lb),
    fahrenheit: asBoolean(record.fahrenheit),
    timezone: asText(record.timezone),
  };
}

/**
 * Build an allowlisted activity summary. Strava-sourced items often arrive as
 * near-empty stubs from intervals.icu (with a `_note` field); mark those as
 * limited so the UI can show a clear label instead of broken stats.
 */
export function toPublicActivity(raw: unknown): ActivitySummary | null {
  if (!isRecord(raw)) return null;
  const id = asId(raw.id);
  if (!id) return null;

  const source = asText(raw.source)?.toUpperCase() ?? null;
  const note = asText(raw._note);
  const rawName = asText(raw.name);
  const rawType = asText(raw.type);

  const distanceMeters =
    asPositive(raw.distance) ?? asPositive(raw.icu_distance);
  const movingTimeSeconds = asNonNegative(raw.moving_time);
  const elevationGainMeters = asNonNegative(raw.total_elevation_gain);
  const averageSpeedMps = asPositive(raw.average_speed);
  const averageHeartRate = asPositive(raw.average_heartrate);
  const averageWatts = asPositive(raw.icu_average_watts);
  const trainingLoad = asNonNegative(raw.icu_training_load);

  const hasMetrics = [
    distanceMeters,
    movingTimeSeconds,
    elevationGainMeters,
    averageSpeedMps,
    averageHeartRate,
    averageWatts,
    trainingLoad,
  ].some((value) => value !== null && value > 0);
  const limited =
    source === "STRAVA" && (Boolean(note) || !hasMetrics);

  return {
    id,
    name:
      clip(rawName, 160) ?? (limited ? "Limited activity" : "Untitled activity"),
    startDateLocal: clip(asText(raw.start_date_local), 40),
    startDate: clip(asText(raw.start_date), 40),
    type: clip(rawType, 60),
    distanceMeters,
    movingTimeSeconds,
    elevationGainMeters,
    averageSpeedMps,
    averageHeartRate,
    averageWatts,
    trainingLoad,
    limited,
  };
}

/** Returns null when the upstream payload is not an array. */
export function toPublicActivities(raw: unknown): ActivitySummary[] | null {
  if (!Array.isArray(raw)) return null;
  const activities: ActivitySummary[] = [];
  for (const item of raw) {
    const activity = toPublicActivity(item);
    if (activity) activities.push(activity);
  }
  return activities;
}

function fallbackEventName(category: string): string {
  if (category === "NOTE") return "Note";
  if (category.startsWith("RACE")) return "Race";
  if (category === "GOAL") return "Goal";
  return "Planned workout";
}

/** Returns null for malformed entries and events the athlete cannot see. */
export function toPublicEvent(raw: unknown): CalendarEventSummary | null {
  if (!isRecord(raw)) return null;
  if (raw.hide_from_athlete === true) return null;

  const id = asId(raw.id);
  const startDateLocal = asText(raw.start_date_local);
  if (!id || !startDateLocal) return null;

  const category = clip(asText(raw.category)?.toUpperCase() ?? "OTHER", 40) ?? "OTHER";
  const description = asText(raw.description);

  return {
    id,
    startDateLocal: clip(startDateLocal, 40),
    endDateLocal: clip(asText(raw.end_date_local), 40),
    category,
    type: clip(asText(raw.type), 60),
    name: clip(asText(raw.name), 160) ?? fallbackEventName(category),
    description: clip(description, 1000),
    plannedTimeSeconds:
      asPositive(raw.time_target) ?? asPositive(raw.moving_time),
    plannedDistanceMeters:
      asPositive(raw.distance_target) ?? asPositive(raw.distance),
    plannedLoad:
      asNonNegative(raw.icu_training_load) ?? asNonNegative(raw.load_target),
  };
}

/** Returns null when the upstream payload is not an array. */
export function toPublicEvents(raw: unknown): CalendarEventSummary[] | null {
  if (!Array.isArray(raw)) return null;
  const events: CalendarEventSummary[] = [];
  for (const item of raw) {
    const event = toPublicEvent(item);
    if (event) events.push(event);
  }
  return events;
}

export function toPublicWellness(raw: unknown): WellnessDay | null {
  if (!isRecord(raw)) return null;
  const id = asText(raw.id);
  if (!id) return null;

  return {
    date: id.slice(0, 10),
    restingHeartRate: asPositive(raw.restingHR),
    hrv: asPositive(raw.hrv),
    sleepSeconds: asPositive(raw.sleepSecs),
    sleepScore: asNonNegative(raw.sleepScore),
    weightKg: asPositive(raw.weight),
    ctl: asNumber(raw.ctl),
    atl: asNumber(raw.atl),
    readiness: asNumber(raw.readiness),
  };
}

const MAX_ZONES = 12;
const MAX_STREAM_POINTS = 1500;
const MAX_SOURCE_SAMPLES = 200_000;

function asNonNegativeArray(
  value: unknown,
  maxLength = MAX_ZONES,
): number[] | null {
  if (!Array.isArray(value) || value.length === 0) return null;
  if (value.length > maxLength) return null;
  const out: number[] = [];
  for (const item of value) {
    const number = asNumber(item);
    if (number === null) return null;
    out.push(number);
  }
  return out;
}

function asNumberArray(value: unknown, maxLength = MAX_ZONES): number[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > maxLength) {
    return null;
  }
  const out: number[] = [];
  for (const item of value) {
    const number = asNumber(item);
    if (number === null) return null;
    out.push(number);
  }
  return out;
}

function asZoneTimeArray(value: unknown): { id: string; secs: number }[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_ZONES) {
    return null;
  }
  const out: { id: string; secs: number }[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    const id = clip(asText(item.id), 8);
    const secs = asNonNegative(item.secs);
    if (!id || secs === null) continue;
    out.push({ id, secs });
  }
  return out.length > 0 ? out : null;
}

function toAvailableStreams(value: unknown): ActivityStreamType[] {
  if (!Array.isArray(value)) return [...ACTIVITY_STREAM_TYPES];
  const present = new Set<string>();
  for (const item of value) {
    if (typeof item === "string") present.add(item.trim().toLowerCase());
  }
  const result: ActivityStreamType[] = [];
  for (const type of ACTIVITY_STREAM_TYPES) {
    if (present.has(type)) {
      result.push(type);
      continue;
    }
    // Compute-on-demand variants intervals.icu can provide for stored streams.
    if (
      type === "watts" &&
      (present.has("raw_watts") || present.has("fixed_watts"))
    ) {
      result.push(type);
    } else if (
      type === "heartrate" &&
      (present.has("raw_heartrate") || present.has("fixed_heartrate"))
    ) {
      result.push(type);
    } else if (type === "altitude" && present.has("fixed_altitude")) {
      result.push(type);
    }
  }
  return result;
}

/**
 * Build an allowlisted activity detail. Hidden or Strava-sourced stubs become
 * a limited entry with no metrics, matching the activity list behaviour.
 */
export function toPublicActivityDetail(raw: unknown): ActivityDetail | null {
  if (!isRecord(raw)) return null;
  const id = asId(raw.id);
  if (!id) return null;

  const startDateLocal = clip(asText(raw.start_date_local), 40);
  const startDate = clip(asText(raw.start_date), 40);
  const rawName = clip(asText(raw.name), 160);
  const rawType = clip(asText(raw.type), 60);
  const source = asText(raw.source)?.toUpperCase() ?? null;
  const note = asText(raw._note);

  const distanceMeters =
    asPositive(raw.distance) ?? asPositive(raw.icu_distance);
  const movingTimeSeconds = asNonNegative(raw.moving_time);
  const elapsedTimeSeconds = asNonNegative(raw.elapsed_time);
  const averageSpeedMps = asPositive(raw.average_speed);
  const maxSpeedMps = asPositive(raw.max_speed);
  const averageHeartRate = asPositive(raw.average_heartrate);
  const averageWatts = asPositive(raw.icu_average_watts);
  const hasMetrics = [
    distanceMeters,
    movingTimeSeconds,
    averageSpeedMps,
    averageHeartRate,
    averageWatts,
    asPositive(raw.icu_training_load),
    asPositive(raw.calories),
    asPositive(raw.max_heartrate),
  ].some((value) => value !== null && value > 0);
  const limited =
    source === "STRAVA" &&
    (Boolean(note) || !hasMetrics || (!rawName && !rawType));

  if (limited) {
    return {
      id,
      name: rawName ?? "Limited activity",
      type: rawType,
      startDateLocal,
      startDate,
      limited: true,
      distanceMeters: null,
      movingTimeSeconds: null,
      elapsedTimeSeconds: null,
      averageSpeedMps: null,
      maxSpeedMps: null,
      elevationGainMeters: null,
      elevationLossMeters: null,
      calories: null,
      averageAltitudeMeters: null,
      minAltitudeMeters: null,
      maxAltitudeMeters: null,
      averageHeartRate: null,
      maxHeartRate: null,
      restingHeartRate: null,
      lthr: null,
      decouplingPercent: null,
      averageWatts: null,
      normalizedPowerWatts: null,
      intensityPercent: null,
      variabilityIndex: null,
      ftpWatts: null,
      workKj: null,
      wattsPerKg: null,
      efficiencyFactor: null,
      averageCadence: null,
      averageStrideMeters: null,
      groundContactTimeMs: null,
      verticalOscillationMm: null,
      verticalRatioPercent: null,
      stanceTimeBalancePercent: null,
      lrBalancePercent: null,
      averageTempC: null,
      minTempC: null,
      maxTempC: null,
      averageWeatherTempC: null,
      averageFeelsLikeC: null,
      averageWindSpeedMps: null,
      averageWindGustMps: null,
      prevailingWindDeg: null,
      headwindPercent: null,
      tailwindPercent: null,
      averageCloudsPercent: null,
      trainingLoad: null,
      perceivedExertion: null,
      feel: null,
      compliance: null,
      polarizationIndex: null,
      strainScore: null,
      trimp: null,
      weightKg: null,
      hrZoneTimes: null,
      powerZoneTimes: null,
      paceZoneTimes: null,
      hrZones: null,
      powerZones: null,
      paceZones: null,
      thresholdPaceMps: null,
      useGapZoneTimes: false,
      availableStreams: [],
    };
  }

  const weightKg = asPositive(raw.icu_weight);
  const joules = asNonNegative(raw.icu_joules);
  const workKj = joules === null ? null : joules / 1000;
  const wattsPerKg =
    averageWatts !== null && weightKg !== null ? averageWatts / weightKg : null;
  const averageStrideMeters =
    asPositive(raw.average_stride) ?? asPositive(raw.average_step_length);

  return {
    id,
    name: rawName ?? "Untitled activity",
    type: rawType,
    startDateLocal,
    startDate,
    limited: false,

    distanceMeters,
    movingTimeSeconds,
    elapsedTimeSeconds,
    averageSpeedMps,
    maxSpeedMps,
    elevationGainMeters: asNonNegative(raw.total_elevation_gain),
    elevationLossMeters: asNonNegative(raw.total_elevation_loss),
    calories: asPositive(raw.calories),
    averageAltitudeMeters: asNumber(raw.average_altitude),
    minAltitudeMeters: asNumber(raw.min_altitude),
    maxAltitudeMeters: asNumber(raw.max_altitude),

    averageHeartRate,
    maxHeartRate: asPositive(raw.max_heartrate),
    restingHeartRate: asPositive(raw.icu_resting_hr),
    lthr: asPositive(raw.lthr),
    decouplingPercent: asNumber(raw.decoupling),

    averageWatts,
    normalizedPowerWatts: asPositive(raw.icu_weighted_avg_watts),
    intensityPercent: asPositive(raw.icu_intensity),
    variabilityIndex: asPositive(raw.icu_variability_index),
    ftpWatts: asPositive(raw.icu_ftp),
    workKj,
    wattsPerKg,
    efficiencyFactor: asPositive(raw.icu_efficiency_factor),

    averageCadence: asPositive(raw.average_cadence),
    averageStrideMeters,
    groundContactTimeMs: asPositive(raw.average_stance_time),
    verticalOscillationMm: asPositive(raw.average_vertical_oscillation),
    verticalRatioPercent: asPositive(raw.average_vertical_ratio),
    stanceTimeBalancePercent: asNumber(raw.average_stance_time_balance),
    lrBalancePercent: asNumber(raw.avg_lr_balance),

    averageTempC: asNumber(raw.average_temp),
    minTempC: asNumber(raw.min_temp),
    maxTempC: asNumber(raw.max_temp),
    averageWeatherTempC: asNumber(raw.average_weather_temp),
    averageFeelsLikeC: asNumber(raw.average_feels_like),
    averageWindSpeedMps: asPositive(raw.average_wind_speed),
    averageWindGustMps: asPositive(raw.average_wind_gust),
    prevailingWindDeg: asNumber(raw.prevailing_wind_deg),
    headwindPercent: asNonNegative(raw.headwind_percent),
    tailwindPercent: asNonNegative(raw.tailwind_percent),
    averageCloudsPercent: asNonNegative(raw.average_clouds),

    trainingLoad: asNonNegative(raw.icu_training_load),
    perceivedExertion:
      asNonNegative(raw.perceived_exertion) ?? asNonNegative(raw.icu_rpe),
    feel: asNumber(raw.feel),
    compliance: asNumber(raw.compliance),
    polarizationIndex: asPositive(raw.polarization_index),
    strainScore: asPositive(raw.strain_score),
    trimp: asPositive(raw.trimp),
    weightKg,

    hrZoneTimes: asNonNegativeArray(raw.icu_hr_zone_times),
    powerZoneTimes: asZoneTimeArray(raw.icu_zone_times),
    paceZoneTimes: asNonNegativeArray(raw.pace_zone_times),
    hrZones: asNumberArray(raw.icu_hr_zones),
    powerZones: asNumberArray(raw.icu_power_zones),
    paceZones: asNumberArray(raw.pace_zones),
    thresholdPaceMps: asPositive(raw.threshold_pace),
    useGapZoneTimes: asBoolean(raw.use_gap_zone_times) === true,

    availableStreams: toAvailableStreams(raw.stream_types),
  };
}

/** Returns null when the upstream payload is not an intervals object. */
export function toPublicIntervals(raw: unknown): ActivityInterval[] | null {
  if (!isRecord(raw)) return null;
  const list = raw.icu_intervals;
  if (list === null || list === undefined) return [];
  if (!Array.isArray(list)) return null;

  const intervals: ActivityInterval[] = [];
  list.slice(0, 500).forEach((item, index) => {
    if (!isRecord(item)) return;
    intervals.push({
      id: asId(item.id) ?? String(index + 1),
      type: clip(asText(item.type), 30),
      label: clip(asText(item.label), 80),
      startIndex: asNonNegative(item.start_index),
      endIndex: asNonNegative(item.end_index),
      startTimeSeconds: asNonNegative(item.start_time),
      movingTimeSeconds: asNonNegative(item.moving_time),
      elapsedTimeSeconds: asNonNegative(item.elapsed_time),
      distanceMeters: asNonNegative(item.distance),
      averageWatts: asPositive(item.average_watts),
      weightedAverageWatts: asPositive(item.weighted_average_watts),
      maxWatts: asPositive(item.max_watts),
      averageHeartRate: asPositive(item.average_heartrate),
      maxHeartRate: asPositive(item.max_heartrate),
      averageSpeedMps: asPositive(item.average_speed),
      averageCadence: asPositive(item.average_cadence),
      gapMps: asPositive(item.gap),
      elevationGainMeters: asNonNegative(item.total_elevation_gain),
      zone: asNumber(item.zone),
    });
  });
  return intervals;
}

type NormalizedStream = {
  values?: (number | null)[];
  latitudes?: (number | null)[];
  longitudes?: (number | null)[];
};

function asStreamNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function normalizeActivityStream(
  type: ActivityStreamType,
  data: unknown,
  data2: unknown,
): NormalizedStream | null {
  if (!Array.isArray(data)) return null;
  const limit = Math.min(data.length, MAX_SOURCE_SAMPLES);

  if (type === "latlng") {
    let any = false;
    // shape 1: data = [[lat, lng], ...]
    const firstValue = data.find((item) => item !== null && item !== undefined);
    if (Array.isArray(firstValue)) {
      const latitudes = new Array<number | null>(limit).fill(null);
      const longitudes = new Array<number | null>(limit).fill(null);
      for (let index = 0; index < limit; index += 1) {
        const pair = data[index];
        if (!Array.isArray(pair)) continue;
        const lat = asStreamNumber(pair[0]);
        const lng = asStreamNumber(pair[1]);
        if (
          lat !== null &&
          lng !== null &&
          lat >= -90 &&
          lat <= 90 &&
          lng >= -180 &&
          lng <= 180
        ) {
          latitudes[index] = lat;
          longitudes[index] = lng;
          any = true;
        }
      }
      return any ? { latitudes, longitudes } : null;
    }
    // shape 2: data = latitudes, data2 = longitudes
    if (Array.isArray(data2)) {
      const count = Math.min(limit, data2.length);
      const latitudes = new Array<number | null>(count).fill(null);
      const longitudes = new Array<number | null>(count).fill(null);
      for (let index = 0; index < count; index += 1) {
        const lat = asStreamNumber(data[index]);
        const lng = asStreamNumber(data2[index]);
        if (
          lat !== null &&
          lng !== null &&
          lat >= -90 &&
          lat <= 90 &&
          lng >= -180 &&
          lng <= 180
        ) {
          latitudes[index] = lat;
          longitudes[index] = lng;
          any = true;
        }
      }
      return any ? { latitudes, longitudes } : null;
    }
    return null;
  }

  const values = new Array<number | null>(limit).fill(null);
  let any = false;
  for (let index = 0; index < limit; index += 1) {
    const value = asStreamNumber(data[index]);
    if (value !== null) any = true;
    values[index] = value;
  }
  return any ? { values } : null;
}

function collectRawStreamEntries(raw: unknown): unknown[] | null {
  if (Array.isArray(raw)) return raw;
  if (!isRecord(raw)) return null;
  if (Array.isArray(raw.streams)) return raw.streams;
  // Tolerate an object keyed by stream type.
  const entries: unknown[] = [];
  for (const [type, value] of Object.entries(raw)) {
    if (isRecord(value)) {
      entries.push({ type, data: value.data, data2: value.data2 });
    }
  }
  return entries;
}

/**
 * Build allowlisted, downsampled streams (~1500 points) plus per-km and
 * per-mile splits computed from the full-resolution streams first.
 */
export function toPublicActivityStreams(
  raw: unknown,
): ActivityStreamsResponse | null {
  const entries = collectRawStreamEntries(raw);
  if (!entries) return null;

  const collected = new Map<ActivityStreamType, NormalizedStream>();
  for (const entry of entries) {
    if (!isRecord(entry)) continue;
    const rawType = asText(entry.type)?.toLowerCase() ?? null;
    if (!rawType) continue;
    if (!(ACTIVITY_STREAM_TYPES as readonly string[]).includes(rawType)) {
      continue;
    }
    const type = rawType as ActivityStreamType;
    if (collected.has(type)) continue;
    const normalized = normalizeActivityStream(type, entry.data, entry.data2);
    if (normalized) collected.set(type, normalized);
  }

  let length = 0;
  for (const stream of collected.values()) {
    const streamLength =
      stream.latitudes?.length ?? stream.values?.length ?? 0;
    if (streamLength > length) length = streamLength;
  }

  if (length === 0) {
    return {
      streams: [],
      indices: [],
      length: 0,
      splits: { km: null, mile: null },
    };
  }

  const aligned = new Map<ActivityStreamType, (number | null)[]>();
  for (const [type, stream] of collected) {
    if (type === "latlng" || !stream.values) continue;
    const values = new Array<number | null>(length).fill(null);
    for (let index = 0; index < stream.values.length; index += 1) {
      values[index] = stream.values[index] ?? null;
    }
    aligned.set(type, values);
  }

  const latStream = collected.get("latlng");
  let alignedLat: (number | null)[] | null = null;
  let alignedLng: (number | null)[] | null = null;
  if (latStream?.latitudes && latStream.longitudes) {
    alignedLat = new Array<number | null>(length).fill(null);
    alignedLng = new Array<number | null>(length).fill(null);
    const count = Math.min(
      latStream.latitudes.length,
      latStream.longitudes.length,
    );
    for (let index = 0; index < count; index += 1) {
      alignedLat[index] = latStream.latitudes[index] ?? null;
      alignedLng[index] = latStream.longitudes[index] ?? null;
    }
  }

  const splitInput = {
    time: aligned.get("time") ?? null,
    distance: aligned.get("distance") ?? null,
    altitude: aligned.get("altitude") ?? null,
    heartrate: aligned.get("heartrate") ?? null,
  };
  const splits = {
    km: computeSplits(splitInput, 1000),
    mile: computeSplits(splitInput, 1609.344),
  };

  const indices: number[] = [];
  if (length <= MAX_STREAM_POINTS) {
    for (let index = 0; index < length; index += 1) indices.push(index);
  } else {
    const step = (length - 1) / (MAX_STREAM_POINTS - 1);
    for (let index = 0; index < MAX_STREAM_POINTS; index += 1) {
      let sample = Math.round(index * step);
      if (sample >= length) sample = length - 1;
      const previous = indices[indices.length - 1];
      if (previous !== undefined && sample <= previous) {
        sample = Math.min(length - 1, previous + 1);
      }
      if (previous !== undefined && sample <= previous) continue;
      indices.push(sample);
    }
  }

  const streams: SanitizedActivityStream[] = [];
  for (const type of ACTIVITY_STREAM_TYPES) {
    if (type === "latlng") {
      if (!alignedLat || !alignedLng) continue;
      const data = indices.map((index) => alignedLat![index] ?? null);
      const data2 = indices.map((index) => alignedLng![index] ?? null);
      if (data.some((value) => value !== null)) {
        streams.push({ type, data, data2 });
      }
      continue;
    }
    const values = aligned.get(type);
    if (!values) continue;
    const data = indices.map((index) => values[index] ?? null);
    if (data.some((value) => value !== null)) {
      streams.push({ type, data });
    }
  }

  return { streams, indices, length, splits };
}
