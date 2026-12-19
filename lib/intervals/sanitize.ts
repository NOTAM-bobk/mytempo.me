import {
  dateKeyFromDateTime,
  isValidDateKey,
} from "@/lib/date-keys";
import type {
  ActivityDetail,
  ActivityInterval,
  ActivityStreams,
  ActivitySummary,
  ActivityZoneBucket,
  ActivityZoneSet,
  ActivityZoneSummary,
  AthleteCurve,
  AthleteProfile,
  CalendarEventSummary,
  CurveKind,
  CurvePoint,
  SportZoneGroup,
  TrainingZone,
  WellnessDay,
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
  const pairedEventId = asId(raw.paired_event_id);
  const compliance = asNumber(raw.compliance);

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
    pairedEventId,
    compliance,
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
    // Workout plans use moving_time/distance/icu_training_load. TARGET events
    // use time_target/distance_target/load_target instead, so keep both as fallbacks.
    plannedTimeSeconds:
      asPositive(raw.moving_time) ?? asPositive(raw.time_target),
    plannedDistanceMeters:
      asPositive(raw.distance) ?? asPositive(raw.distance_target),
    plannedLoad:
      asPositive(raw.icu_training_load) ?? asPositive(raw.load_target),
    canEdit: raw.athlete_cannot_edit !== true,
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
  const date = id.slice(0, 10);
  if (!isValidDateKey(date)) return null;

  return {
    date,
    restingHeartRate: asPositive(raw.restingHR),
    hrv: asPositive(raw.hrv),
    sleepSeconds: asPositive(raw.sleepSecs),
    sleepScore: asNonNegative(raw.sleepScore),
    steps: asNonNegative(raw.steps),
    weightKg: asPositive(raw.weight),
    ctl: asNumber(raw.ctl),
    atl: asNumber(raw.atl),
    rampRate: asNumber(raw.rampRate),
    readiness: asNumber(raw.readiness),
  };
}

function hasWellnessValue(record: WellnessDay): boolean {
  return (
    record.restingHeartRate !== null ||
    record.hrv !== null ||
    record.sleepSeconds !== null ||
    record.sleepScore !== null ||
    record.steps !== null ||
    record.weightKg !== null ||
    record.ctl !== null ||
    record.atl !== null ||
    record.rampRate !== null ||
    record.readiness !== null
  );
}

/**
 * Build an allowlisted, date-sorted wellness range. Duplicate days keep the
 * last record, empty records are dropped, and raw extras never pass through.
 */
export function toPublicWellnessList(raw: unknown): WellnessDay[] | null {
  if (!Array.isArray(raw)) return null;
  const byDate = new Map<string, WellnessDay>();
  for (const item of raw.slice(0, 20_000)) {
    const record = toPublicWellness(item);
    if (!record || !hasWellnessValue(record)) continue;
    byDate.set(record.date, record);
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

function zoneNamesFrom(value: unknown, count: number): (string | null)[] {
  const names = Array.isArray(value) ? value : [];
  return Array.from({ length: count }, (_, index) =>
    clip(asText(names[index]), 80),
  );
}

function buildSportHeartRateZones(
  raw: Record<string, unknown>,
): TrainingZone[] {
  const bounds = numberList(raw.hr_zones);
  if (!bounds || bounds.length === 0 || bounds.length > 30) return [];
  for (let index = 0; index < bounds.length; index += 1) {
    const bound = bounds[index]!;
    if (bound <= 0) return [];
    if (index > 0 && bound <= bounds[index - 1]!) return [];
  }
  const names = zoneNamesFrom(raw.hr_zone_names, bounds.length);
  return bounds.map((bound, index) => {
    const previous = index === 0 ? null : bounds[index - 1]!;
    return {
      zone: index + 1,
      name: names[index] ?? null,
      // intervals.icu heart-rate zone upper bounds are inclusive.
      lower: previous === null ? null : Math.round(previous) + 1,
      upper: bound >= 999 ? null : Math.round(bound),
    };
  });
}

function buildSportPercentZones(
  rawValues: unknown,
  rawNames: unknown,
): TrainingZone[] {
  const percents = numberList(rawValues);
  if (!percents || percents.length === 0 || percents.length > 30) return [];
  for (let index = 0; index < percents.length; index += 1) {
    const percent = percents[index]!;
    if (percent <= 0) return [];
    if (index > 0 && percent <= percents[index - 1]!) return [];
  }
  const names = zoneNamesFrom(rawNames, percents.length);
  return percents.map((percent, index) => ({
    zone: index + 1,
    name: names[index] ?? null,
    lower: index === 0 ? null : percents[index - 1]!,
    // 999 marks the open top zone in intervals.icu zone arrays.
    upper: percent >= 999 ? null : percent,
  }));
}

function sportGroupLabel(types: readonly string[], other: boolean): string {
  if (types.length === 0) return other ? "Other" : "Sport";
  if (types.length === 1) return types[0]!;
  if (types.length === 2) return `${types[0]} & ${types[1]}`;
  return `${types[0]} +${types.length - 1} more`;
}

/**
 * Build allowlisted athlete sport settings and zones for the zones viewer.
 * Returns null when the upstream payload is not an array. Raw extras such as
 * athlete ids, custom field values, and API keys never pass through.
 */
export function toPublicSportSettings(raw: unknown): SportZoneGroup[] | null {
  if (!Array.isArray(raw)) return null;
  const groups: SportZoneGroup[] = [];

  raw.slice(0, 100).forEach((item, index) => {
    if (!isRecord(item)) return;
    const rawTypes = Array.isArray(item.types) ? item.types : [];
    const types: string[] = [];
    for (const entry of rawTypes.slice(0, 30)) {
      const text = clip(asText(entry), 60);
      if (text && !types.includes(text)) types.push(text);
    }
    const other = item.other === true;
    const heartRateZones = buildSportHeartRateZones(item);
    const powerZones = buildSportPercentZones(
      item.power_zones,
      item.power_zone_names,
    );
    const paceZones = buildSportPercentZones(
      item.pace_zones,
      item.pace_zone_names,
    );
    if (
      heartRateZones.length === 0 &&
      powerZones.length === 0 &&
      paceZones.length === 0
    ) {
      return;
    }

    const id = clip(asId(item.id), 40) ?? `group-${index + 1}`;
    const label = clip(sportGroupLabel(types, other), 120) ?? "Sport";
    groups.push({
      id,
      label,
      types,
      other,
      ftpWatts: asPositive(item.ftp),
      indoorFtpWatts: asPositive(item.indoor_ftp),
      lthr: asPositive(item.lthr),
      maxHeartRate: asPositive(item.max_hr),
      thresholdPaceMps: asPositive(item.threshold_pace),
      heartRateZones,
      powerZones,
      paceZones,
    });
  });

  return groups.sort(
    (a, b) => Number(a.other) - Number(b.other) || a.label.localeCompare(b.label),
  );
}

/**
 * Build allowlisted athlete power or pace curves. Only the curve id, window
 * metadata, and aligned points with an optional activity id leave the server.
 * The upstream activities map, filters, models, ranks, and extras are dropped.
 */
export function toPublicAthleteCurves(
  raw: unknown,
  kind: CurveKind,
): AthleteCurve[] | null {
  if (!isRecord(raw) || !Array.isArray(raw.list)) return null;
  const curves: AthleteCurve[] = [];

  for (const item of raw.list.slice(0, 12)) {
    if (!isRecord(item)) continue;
    const label = clip(asText(item.label), 120);
    const id = clip(asText(item.id), 100) ?? label;
    if (!id) continue;

    const xs = kind === "power" ? item.secs : item.distance;
    const ys = item.values;
    if (!Array.isArray(xs) || !Array.isArray(ys)) continue;
    const ids = Array.isArray(item.activity_id) ? item.activity_id : [];
    const available = Math.min(xs.length, ys.length);
    if (available === 0) continue;
    // Evenly sample dense curves so the long-duration and long-distance ends
    // survive the cap instead of being cut off.
    const indices = sampleIndices(available, 1000);
    const points: CurvePoint[] = [];
    for (const index of indices) {
      const x = asNumber(xs[index]);
      const y = asNumber(ys[index]);
      if (x === null || y === null || x <= 0 || y <= 0) continue;
      const activityId = asId(ids[index]);
      points.push({
        x,
        y,
        activityId: activityId ? activityId.slice(0, 64) : null,
      });
    }
    if (points.length === 0) continue;
    points.sort((a, b) => a.x - b.x);

    curves.push({
      id,
      label: label ?? id,
      startDateLocal: clip(asText(item.start_date_local), 40),
      endDateLocal: clip(asText(item.end_date_local), 40),
      days: asNonNegative(item.days),
      movingTimeSeconds: asNonNegative(item.moving_time),
      trainingLoad: asNonNegative(item.training_load),
      points,
    });
  }

  return curves;
}

/**
 * Build allowlisted per-activity zone summaries for range aggregation. The
 * upstream activity list is requested with a fixed server-side field list.
 * Entries without zone data (including Strava stubs) are dropped.
 */
export function toPublicActivityZoneSummaries(
  raw: unknown,
): ActivityZoneSummary[] | null {
  if (!Array.isArray(raw)) return null;
  const summaries: ActivityZoneSummary[] = [];
  for (const item of raw.slice(0, 5_000)) {
    if (!isRecord(item)) continue;
    const id = asId(item.id);
    if (!id) continue;
    const date =
      dateKeyFromDateTime(asText(item.start_date_local)) ??
      dateKeyFromDateTime(asText(item.start_date));
    if (!date) continue;
    const zoneSets = buildActivityZoneSets(item);
    if (zoneSets.length === 0) continue;
    summaries.push({
      id,
      date,
      type: clip(asText(item.type), 60),
      zoneSets,
    });
  }
  return summaries.sort(
    (a, b) =>
      (a.date ?? "").localeCompare(b.date ?? "") || a.id.localeCompare(b.id),
  );
}

/** Largest number of stream samples sent to the browser. */
export const MAX_STREAM_POINTS = 1500;

function asIndex(value: unknown): number | null {
  const number = asNumber(value);
  if (number === null || number < 0) return null;
  return Math.min(Math.floor(number), 10_000_000);
}

function numberList(value: unknown): number[] | null {
  if (!Array.isArray(value)) return null;
  const numbers: number[] = [];
  for (const item of value) {
    if (typeof item !== "number" || !Number.isFinite(item)) return null;
    numbers.push(item);
  }
  return numbers;
}

function isAscendingPositive(values: readonly number[]): boolean {
  return values.every(
    (value, index) => value > 0 && (index === 0 || value > (values[index - 1] ?? 0)),
  );
}

function buildHeartRateZoneSet(raw: Record<string, unknown>): ActivityZoneSet | null {
  const bounds = numberList(raw.icu_hr_zones);
  const times = numberList(raw.icu_hr_zone_times);
  if (
    !bounds ||
    !times ||
    bounds.length === 0 ||
    bounds.length !== times.length ||
    !isAscendingPositive(bounds)
  ) {
    return null;
  }

  const clean = times.map((seconds) => Math.max(0, seconds));
  const totalSeconds = clean.reduce((sum, seconds) => sum + seconds, 0);
  if (totalSeconds <= 0) return null;

  const buckets: ActivityZoneBucket[] = bounds.map((upper, index) => ({
    zone: index + 1,
    seconds: clean[index] ?? 0,
    lower: index === 0 ? null : (bounds[index - 1] ?? 0) + 1,
    upper,
  }));
  return { kind: "heartRate", totalSeconds, buckets };
}

function parsePowerZoneTimes(value: unknown): Map<number, number> | null {
  if (!Array.isArray(value)) return null;
  const map = new Map<number, number>();
  for (const item of value) {
    if (!isRecord(item)) continue;
    const id = asText(item.id)?.toUpperCase();
    const match = id ? /^Z0*([1-9]\d*)$/.exec(id) : null;
    if (!match) continue;
    const zone = Number(match[1]);
    if (!Number.isFinite(zone) || zone < 1 || zone > 12) continue;
    const seconds = asNonNegative(item.secs);
    if (seconds === null) continue;
    map.set(zone, (map.get(zone) ?? 0) + seconds);
  }
  return map.size > 0 ? map : null;
}

function buildPowerZoneSet(raw: Record<string, unknown>): ActivityZoneSet | null {
  const zoneTimes = parsePowerZoneTimes(raw.icu_zone_times);
  if (!zoneTimes) return null;

  const zones = [...zoneTimes.keys()].sort((a, b) => a - b);
  const totalSeconds = zones.reduce(
    (sum, zone) => sum + Math.max(0, zoneTimes.get(zone) ?? 0),
    0,
  );
  if (totalSeconds <= 0) return null;

  // icu_power_zones holds percentage-of-FTP upper bounds. Convert them to
  // watts only when the activity recorded the FTP and has an entry per zone.
  // An open top (999%) or missing FTP simply leaves the range label blank.
  const ftp = asPositive(raw.icu_ftp);
  const percents = numberList(raw.icu_power_zones);
  const maxZone = Math.max(...zones);
  let uppers: (number | null)[] | null = null;
  if (ftp !== null && percents && percents.length >= maxZone) {
    const converted = zones.map((zone) => {
      const percent = percents[zone - 1];
      if (percent === undefined || percent <= 0 || percent >= 999) return null;
      return Math.round((ftp * percent) / 100);
    });
    if (converted.some((value) => value !== null)) uppers = converted;
  }

  const buckets: ActivityZoneBucket[] = zones.map((zone, index) => ({
    zone,
    seconds: Math.max(0, zoneTimes.get(zone) ?? 0),
    lower: uppers ? (index === 0 ? null : (uppers[index - 1] ?? null)) : null,
    upper: uppers ? (uppers[index] ?? null) : null,
  }));
  return { kind: "power", totalSeconds, buckets };
}

function buildPaceZoneSet(raw: Record<string, unknown>): ActivityZoneSet | null {
  const threshold = asPositive(raw.threshold_pace);
  const percents = numberList(raw.pace_zones);
  if (
    !threshold ||
    !percents ||
    percents.length === 0 ||
    !isAscendingPositive(percents)
  ) {
    return null;
  }

  const paceTimes = numberList(raw.pace_zone_times);
  const gapTimes = numberList(raw.gap_zone_times);
  const paceValid = Boolean(paceTimes && paceTimes.length === percents.length);
  const gapValid = Boolean(gapTimes && gapTimes.length === percents.length);
  let times: number[] | null = null;
  let basis: "pace" | "gap" = "pace";
  if (raw.use_gap_zone_times === true && gapValid) {
    times = gapTimes;
    basis = "gap";
  } else if (paceValid) {
    times = paceTimes;
  } else if (gapValid) {
    times = gapTimes;
    basis = "gap";
  }
  if (!times) return null;

  const clean = times.map((seconds) => Math.max(0, seconds));
  const totalSeconds = clean.reduce((sum, seconds) => sum + seconds, 0);
  if (totalSeconds <= 0) return null;

  const speeds = percents.map((percent) =>
    percent >= 999 ? null : (threshold * percent) / 100,
  );
  const buckets: ActivityZoneBucket[] = percents.map((_, index) => ({
    zone: index + 1,
    seconds: clean[index] ?? 0,
    lower: index === 0 ? null : (speeds[index - 1] ?? null),
    upper: speeds[index] ?? null,
  }));
  return { kind: "pace", totalSeconds, buckets, basis };
}

function buildActivityZoneSets(raw: Record<string, unknown>): ActivityZoneSet[] {
  const sets: ActivityZoneSet[] = [];
  const heartRate = buildHeartRateZoneSet(raw);
  if (heartRate) sets.push(heartRate);
  const power = buildPowerZoneSet(raw);
  if (power) sets.push(power);
  const pace = buildPaceZoneSet(raw);
  if (pace) sets.push(pace);
  return sets;
}

/**
 * Build an allowlisted activity detail record. Strava stubs stay a limited
 * entry instead of failing, and every upstream extra (API keys, external
 * ids, source ids, weather raw objects) is dropped.
 */
export function toPublicActivityDetail(
  raw: unknown,
  fallbackId?: string | null,
): ActivityDetail | null {
  if (!isRecord(raw)) return null;
  const id = asId(raw.id) ?? asId(fallbackId);
  if (!id) return null;

  const source = asText(raw.source)?.toUpperCase() ?? null;
  const note = asText(raw._note);

  const distanceMeters = asPositive(raw.distance) ?? asPositive(raw.icu_distance);
  const movingTimeSeconds = asNonNegative(raw.moving_time);
  const elapsedTimeSeconds = asNonNegative(raw.elapsed_time);
  const elevationGainMeters = asNonNegative(raw.total_elevation_gain);
  const elevationLossMeters = asNonNegative(raw.total_elevation_loss);
  const averageSpeedMps = asPositive(raw.average_speed);
  const maxSpeedMps = asPositive(raw.max_speed);
  const averageHeartRate = asPositive(raw.average_heartrate);
  const maxHeartRate = asPositive(raw.max_heartrate);
  const averageCadence = asNonNegative(raw.average_cadence);
  const maxCadence = asPositive(raw.max_cadence);
  const calories = asPositive(raw.calories);
  const averageWatts = asPositive(raw.icu_average_watts);
  const trainingLoad = asNonNegative(raw.icu_training_load);

  const hasMetrics = [
    distanceMeters,
    movingTimeSeconds,
    elapsedTimeSeconds,
    elevationGainMeters,
    averageSpeedMps,
    averageHeartRate,
    maxHeartRate,
    averageWatts,
    trainingLoad,
    calories,
  ].some((value) => value !== null && value > 0);
  const limited = source === "STRAVA" && (Boolean(note) || !hasMetrics);

  const strideMeters =
    asPositive(raw.average_stride) ??
    (() => {
      const stepMillimeters = asPositive(raw.average_step_length);
      return stepMillimeters !== null ? stepMillimeters / 1000 : null;
    })();

  return {
    id,
    name:
      clip(asText(raw.name), 160) ??
      (limited ? "Limited activity" : "Untitled activity"),
    description: limited ? null : clip(asText(raw.description), 2000),
    startDateLocal: clip(asText(raw.start_date_local), 40),
    startDate: clip(asText(raw.start_date), 40),
    type: clip(asText(raw.type), 60),
    subType: clip(asText(raw.sub_type), 40),
    trainer: raw.trainer === true,
    commute: raw.commute === true,
    race: raw.race === true,
    limited,
    deviceName: limited ? null : clip(asText(raw.device_name), 80),

    distanceMeters,
    movingTimeSeconds,
    elapsedTimeSeconds,
    elevationGainMeters,
    elevationLossMeters,
    averageSpeedMps,
    maxSpeedMps,
    averageHeartRate,
    maxHeartRate,
    averageCadence,
    maxCadence,
    calories,
    averageTempC: asNumber(raw.average_temp),

    hasWeather: raw.has_weather === true,
    averageWeatherTempC: asNumber(raw.average_weather_temp),
    averageFeelsLikeC: asNumber(raw.average_feels_like),
    averageWindSpeedMps: asNumber(raw.average_wind_speed),
    averageWindGustMps: asNumber(raw.average_wind_gust),
    prevailingWindDeg: asNumber(raw.prevailing_wind_deg),
    averageClouds: asNonNegative(raw.average_clouds),
    headwindPercent: asNumber(raw.headwind_percent),
    tailwindPercent: asNumber(raw.tailwind_percent),
    maxRain: asNonNegative(raw.max_rain),
    maxSnow: asNonNegative(raw.max_snow),

    averageWatts,
    weightedAverageWatts: asPositive(raw.icu_weighted_avg_watts),
    maxWatts: asPositive(raw.max_watts) ?? asPositive(raw.icu_max_watts),
    trainingLoad,
    intensityPercent: asPositive(raw.icu_intensity),
    variabilityIndex: asPositive(raw.icu_variability_index),
    ftpWatts: asPositive(raw.icu_ftp),
    joules: asNonNegative(raw.icu_joules),
    weightKg: asPositive(raw.icu_weight),

    decouplingPercent: asNumber(raw.decoupling),
    efficiencyFactor: asPositive(raw.icu_efficiency_factor),
    trimp: asNonNegative(raw.trimp),
    strainScore: asNonNegative(raw.strain_score),
    powerLoad: asNonNegative(raw.power_load),
    hrLoad: asNonNegative(raw.hr_load),
    paceLoad: asNonNegative(raw.pace_load),

    stanceTimeMs: asPositive(raw.average_stance_time),
    verticalOscillationMm: asPositive(raw.average_vertical_oscillation),
    verticalRatio: asPositive(raw.average_vertical_ratio),
    strideLengthMeters: strideMeters,
    stanceBalancePercent: asPositive(raw.average_stance_time_balance),
    legSpringStiffness: asPositive(raw.average_leg_spring_stiffness),
    impactLoadingRate: asPositive(raw.average_impact_loading_rate),

    zoneSets: limited ? [] : buildActivityZoneSets(raw),
  };
}

function emptyStreams(): ActivityStreams {
  return {
    originalLength: 0,
    time: [],
    distance: [],
    watts: [],
    heartrate: [],
    speed: [],
    cadence: [],
    altitude: [],
    temp: [],
    latitude: [],
    longitude: [],
  };
}

function sampleIndices(length: number, maxPoints: number): number[] {
  if (length <= maxPoints) {
    return Array.from({ length }, (_, index) => index);
  }
  const indices = new Array<number>(maxPoints);
  for (let index = 0; index < maxPoints; index += 1) {
    indices[index] = Math.round((index * (length - 1)) / (maxPoints - 1));
  }
  return indices;
}

/**
 * Build aligned, downsampled streams. Unknown stream types are ignored,
 * leading/non-monotonic time samples are dropped, heart-rate dropout zeros
 * become gaps, and only the allowlisted stream types leave the server.
 * Returns null when the upstream payload is not an array.
 */
export function toPublicActivityStreams(raw: unknown): ActivityStreams | null {
  if (!Array.isArray(raw)) return null;

  type RawStream = { data: unknown[]; data2: unknown[] | null };
  const streams = new Map<string, RawStream>();
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const type = asText(item.type)?.toLowerCase();
    if (!type || !Array.isArray(item.data)) continue;
    if (streams.has(type)) continue;
    streams.set(type, {
      data: item.data,
      data2: Array.isArray(item.data2) ? item.data2 : null,
    });
  }

  const timeStream = streams.get("time");
  if (!timeStream) return emptyStreams();

  const times: number[] = [];
  const keep: number[] = [];
  let lastTime = -Infinity;
  for (let index = 0; index < timeStream.data.length; index += 1) {
    const value = asNonNegative(timeStream.data[index]);
    if (value === null) continue;
    if (times.length > 0 && value <= lastTime) continue;
    times.push(value);
    keep.push(index);
    lastTime = value;
    if (times.length >= 500_000) break;
  }
  if (times.length === 0) return emptyStreams();

  const distanceStream = streams.get("distance");
  const wattsStream = streams.get("watts");
  const heartRateStream = streams.get("heartrate");
  const speedStream = streams.get("velocity_smooth") ?? streams.get("speed");
  const cadenceStream = streams.get("cadence");
  const tempStream = streams.get("temp");
  const altitudeStream = streams.get("altitude");
  const fixedAltitudeStream = streams.get("fixed_altitude");
  const latlngStream = streams.get("latlng");

  const full: Omit<ActivityStreams, "originalLength"> = {
    time: times,
    distance: [],
    watts: [],
    heartrate: [],
    speed: [],
    cadence: [],
    altitude: [],
    temp: [],
    latitude: [],
    longitude: [],
  };

  const fixedAltitude = keep.map((rawIndex) =>
    asNumber(fixedAltitudeStream?.data[rawIndex]),
  );
  const rawAltitude = keep.map((rawIndex) =>
    asNumber(altitudeStream?.data[rawIndex]),
  );
  const hasFixedAltitude = fixedAltitude.some((value) => value !== null);

  for (let sample = 0; sample < keep.length; sample += 1) {
    const rawIndex = keep[sample]!;
    full.distance.push(asNonNegative(distanceStream?.data[rawIndex]));
    full.watts.push(asNonNegative(wattsStream?.data[rawIndex]));
    // intervals.icu writes 0 for a heart-rate sensor dropout.
    full.heartrate.push(asPositive(heartRateStream?.data[rawIndex]));
    full.speed.push(asNonNegative(speedStream?.data[rawIndex]));
    full.cadence.push(asNonNegative(cadenceStream?.data[rawIndex]));
    full.temp.push(asNumber(tempStream?.data[rawIndex]));
    full.altitude.push(
      hasFixedAltitude
        ? (fixedAltitude[sample] ?? rawAltitude[sample] ?? null)
        : (rawAltitude[sample] ?? null),
    );

    const cell = latlngStream?.data[rawIndex];
    let latValue: unknown = cell;
    let lngValue: unknown = latlngStream?.data2?.[rawIndex];
    if (Array.isArray(cell) && cell.length >= 2) {
      latValue = cell[0];
      lngValue = cell[1];
    }
    const lat = asNumber(latValue);
    const lng = asNumber(lngValue);
    const validLatLng =
      lat !== null &&
      lng !== null &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180;
    full.latitude.push(validLatLng ? lat : null);
    full.longitude.push(validLatLng ? lng : null);
  }

  const originalLength = times.length;
  const indices = sampleIndices(originalLength, MAX_STREAM_POINTS);
  const pick = (values: (number | null)[]): (number | null)[] =>
    indices.map((index) => values[index] ?? null);
  const pickNumbers = (values: number[]): number[] =>
    indices.map((index) => values[index] ?? 0);

  return {
    originalLength,
    time: pickNumbers(full.time),
    distance: pick(full.distance),
    watts: pick(full.watts),
    heartrate: pick(full.heartrate),
    speed: pick(full.speed),
    cadence: pick(full.cadence),
    altitude: pick(full.altitude),
    temp: pick(full.temp),
    latitude: pick(full.latitude),
    longitude: pick(full.longitude),
  };
}

/** Returns null when the upstream payload is not an intervals object. */
export function toPublicIntervals(raw: unknown): ActivityInterval[] | null {
  if (!isRecord(raw)) return null;
  const list = raw.icu_intervals;
  if (list === undefined || list === null) return [];
  if (!Array.isArray(list)) return null;

  const intervals: ActivityInterval[] = [];
  for (const item of list.slice(0, 200)) {
    if (!isRecord(item)) continue;
    const interval: ActivityInterval = {
      id: asId(item.id),
      type: clip(asText(item.type)?.toUpperCase() ?? null, 30),
      label: clip(asText(item.label), 80),
      startIndex: asIndex(item.start_index),
      endIndex: asIndex(item.end_index),
      startTimeSeconds: asNonNegative(item.start_time),
      endTimeSeconds: asNonNegative(item.end_time),
      movingTimeSeconds: asNonNegative(item.moving_time),
      elapsedTimeSeconds: asNonNegative(item.elapsed_time),
      distanceMeters: asNonNegative(item.distance),
      averageSpeedMps: asPositive(item.average_speed),
      averageWatts: asPositive(item.average_watts),
      weightedAverageWatts: asPositive(item.weighted_average_watts),
      averageHeartRate: asPositive(item.average_heartrate),
      maxHeartRate: asPositive(item.max_heartrate),
      averageCadence: asNonNegative(item.average_cadence),
    };
    const useful =
      interval.startIndex !== null ||
      interval.endIndex !== null ||
      interval.movingTimeSeconds !== null ||
      interval.elapsedTimeSeconds !== null ||
      interval.distanceMeters !== null ||
      interval.averageSpeedMps !== null ||
      interval.averageWatts !== null ||
      interval.averageHeartRate !== null;
    if (useful) intervals.push(interval);
  }
  return intervals;
}
