import type {
  ActivitySummary,
  AthleteProfile,
  CalendarEventSummary,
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
    source === "STRAVA" &&
    (Boolean(note) || (!hasMetrics && (!rawName || !rawType)));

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
