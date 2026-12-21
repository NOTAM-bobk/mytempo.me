import type {
  StravaActivity,
  StravaAthlete,
  StravaGear,
  StravaTokens,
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

function clip(value: string | null, maxLength: number): string | null {
  if (value === null) return null;
  return value.length > maxLength ? value.slice(0, maxLength) : value;
}

function asIdText(value: unknown): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return /^\d{1,20}$/.test(trimmed) && Number(trimmed) > 0 ? trimmed : null;
  }
  if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) {
    return String(value);
  }
  return null;
}

const ACCESS_TOKEN_PATTERN = /^[\x21-\x7E]{8,512}$/;
const SCOPE_PATTERN = /^[A-Za-z0-9_:, ]{0,200}$/;
const GEAR_ID_PATTERN = /^[A-Za-z0-9_-]{1,40}$/;

function parseTokens(raw: unknown, fallbackRefresh?: string): StravaTokens | null {
  if (!isRecord(raw)) return null;
  const accessToken = asText(raw.access_token);
  const refreshToken = asText(raw.refresh_token) ?? fallbackRefresh ?? null;
  const expiresAt = asNumber(raw.expires_at);
  if (
    !accessToken ||
    !ACCESS_TOKEN_PATTERN.test(accessToken) ||
    !refreshToken ||
    !ACCESS_TOKEN_PATTERN.test(refreshToken) ||
    expiresAt === null ||
    !Number.isFinite(expiresAt) ||
    expiresAt <= 0
  ) {
    return null;
  }
  const scopeRaw = asText(raw.scope);
  const scope =
    scopeRaw && SCOPE_PATTERN.test(scopeRaw) ? scopeRaw.slice(0, 200) : null;
  return {
    accessToken,
    refreshToken,
    expiresAt: Math.floor(expiresAt),
    scope,
  };
}

/** Parse a token exchange reply, including the athlete summary. */
export function toStravaTokenExchange(
  raw: unknown,
): { tokens: StravaTokens; athleteId: string; athleteName: string | null } | null {
  const tokens = parseTokens(raw);
  if (!tokens || !isRecord(raw)) return null;
  const athlete = isRecord(raw.athlete) ? raw.athlete : null;
  const athleteId = athlete ? asIdText(athlete.id) : null;
  if (!athleteId) return null;
  const first = clip(asText(athlete?.firstname), 60);
  const last = clip(asText(athlete?.lastname), 60);
  const combined = [first, last].filter(Boolean).join(" ");
  const athleteName = combined.length > 0 ? combined.slice(0, 120) : null;
  return { tokens, athleteId, athleteName };
}

/** Parse a refresh reply. Keeps the old refresh token when Strava omits it. */
export function toStravaRefreshedTokens(
  raw: unknown,
  fallbackRefreshToken: string,
): StravaTokens | null {
  return parseTokens(raw, fallbackRefreshToken);
}

export function toStravaGear(raw: unknown): StravaGear | null {
  if (!isRecord(raw)) return null;
  const id = asText(raw.id);
  if (!id || !GEAR_ID_PATTERN.test(id)) return null;
  const name = clip(asText(raw.name), 80) ?? id;
  return {
    id,
    name,
    primary: raw.primary === true,
    distanceMeters: asNonNegative(raw.distance),
  };
}

function toStravaGearList(raw: unknown): StravaGear[] {
  if (!Array.isArray(raw)) return [];
  const gear: StravaGear[] = [];
  const seen = new Set<string>();
  for (const item of raw.slice(0, 200)) {
    const parsed = toStravaGear(item);
    if (!parsed || seen.has(parsed.id)) continue;
    seen.add(parsed.id);
    gear.push(parsed);
  }
  return gear.sort(
    (a, b) => Number(b.primary) - Number(a.primary) || a.name.localeCompare(b.name),
  );
}

/** Build an allowlisted athlete profile with shoes and bikes. */
export function toStravaAthlete(raw: unknown): StravaAthlete | null {
  if (!isRecord(raw)) return null;
  const id = asIdText(raw.id);
  if (!id) return null;
  const first = clip(asText(raw.firstname), 60);
  const last = clip(asText(raw.lastname), 60);
  const combined = [first, last].filter(Boolean).join(" ");
  return {
    id,
    name: combined.length > 0 ? combined.slice(0, 120) : "Strava athlete",
    shoes: toStravaGearList(raw.shoes),
    bikes: toStravaGearList(raw.bikes),
  };
}

export function toStravaActivity(raw: unknown): StravaActivity | null {
  if (!isRecord(raw)) return null;
  const id = asIdText(raw.id);
  if (!id) return null;

  const startDate = clip(asText(raw.start_date), 40);
  const startDateLocal = clip(asText(raw.start_date_local), 40);
  const startMs = startDate ? Date.parse(startDate) : Number.NaN;
  const startEpoch = Number.isFinite(startMs) && startMs > 0
    ? Math.floor(startMs / 1_000)
    : null;
  const sportType = clip(asText(raw.sport_type), 60) ?? clip(asText(raw.type), 60);
  const type = clip(asText(raw.type), 60);
  const description = clip(asText(raw.description), 1000);
  const gearRaw = asText(raw.gear_id);
  const gearId = gearRaw && GEAR_ID_PATTERN.test(gearRaw) ? gearRaw : null;

  return {
    id,
    name: clip(asText(raw.name), 160) ?? "Untitled activity",
    description,
    sportType,
    type,
    startDate,
    startDateLocal,
    startEpoch,
    distanceMeters: asPositive(raw.distance),
    movingTimeSeconds: asNonNegative(raw.moving_time),
    elapsedTimeSeconds: asNonNegative(raw.elapsed_time),
    averageSpeedMps: asPositive(raw.average_speed),
    averageHeartRate: asPositive(raw.average_heartrate),
    maxHeartRate: asPositive(raw.max_heartrate),
    averageWatts: asPositive(raw.average_watts),
    trainingLoad: asNonNegative(raw.suffer_score),
    gearId,
    manual: raw.manual === true,
    isPrivate: raw.private === true,
    trainer: raw.trainer === true,
    commute: raw.commute === true,
  };
}

/** Returns null when the upstream payload is not an array. */
export function toStravaActivities(raw: unknown): StravaActivity[] | null {
  if (!Array.isArray(raw)) return null;
  const activities: StravaActivity[] = [];
  for (const item of raw.slice(0, 500)) {
    const activity = toStravaActivity(item);
    if (activity) activities.push(activity);
  }
  return activities;
}
