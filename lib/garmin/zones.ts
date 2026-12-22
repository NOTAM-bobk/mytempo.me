/**
 * Heart-rate zones from Garmin Connect. Garmin keeps one zone set per sport
 * on /biometric-service/heartRateZones/v2. When a key cannot read those zones
 * we calculate a standard set from the athlete's recent max heart rate.
 */
import { addDays } from "@/lib/date-keys";
import { getZoneSportGroup, standardHrZoneUpper } from "@/lib/hr-zones";
import type { SportZoneGroup, TrainingZone } from "@/lib/intervals/types";
import { getSportGroup, type SportGroupId } from "@/lib/sports";
import { GarminRequestError, garminGet, type GarminGetOptions } from "./server";

const HEART_RATE_ZONES_PATH = "/biometric-service/heartRateZones/v2";
const ZONES_CACHE_TTL_MS = 10 * 60 * 1_000;
const ZONES_CACHE_MAX_ENTRIES = 200;
const DEFAULT_MAX_HR = 190;
const ZONE_COUNT = 5;
const ESTIMATE_DAYS = 14;

export type ZoneBoundsMap = Partial<
  Record<number, { lower: number | null; upper: number | null }>
>;

type CachedSettings = { expiresAtMs: number; groups: SportZoneGroup[] };
const settingsCache = new Map<string, CachedSettings>();

export function clearGarminZoneCache(): void {
  settingsCache.clear();
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function pos(value: unknown): number | null {
  const n = num(value);
  return n !== null && n > 0 ? n : null;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

type GarminZoneMeta = {
  id: string;
  label: string;
  types: string[];
  other: boolean;
};

const SPORT_META: Record<string, GarminZoneMeta> = {
  RUNNING: { id: "run", label: "Run", types: ["Run"], other: false },
  TRAIL_RUNNING: { id: "run", label: "Run", types: ["Run"], other: false },
  TRACK_RUNNING: { id: "run", label: "Run", types: ["Run"], other: false },
  TREADMILL_RUNNING: { id: "run", label: "Run", types: ["Run"], other: false },
  INDOOR_RUNNING: { id: "run", label: "Run", types: ["Run"], other: false },
  CYCLING: { id: "ride", label: "Ride", types: ["Ride"], other: false },
  ROAD_BIKING: { id: "ride", label: "Ride", types: ["Ride"], other: false },
  MOUNTAIN_BIKING: { id: "ride", label: "Ride", types: ["Ride"], other: false },
  GRAVEL_CYCLING: { id: "ride", label: "Ride", types: ["Ride"], other: false },
  INDOOR_CYCLING: { id: "ride", label: "Ride", types: ["Ride"], other: false },
  SWIMMING: { id: "swim", label: "Swim", types: ["Swim"], other: false },
  LAP_SWIMMING: { id: "swim", label: "Swim", types: ["Swim"], other: false },
  OPEN_WATER_SWIMMING: { id: "swim", label: "Swim", types: ["Swim"], other: false },
  STRENGTH_TRAINING: {
    id: "strength",
    label: "Strength",
    types: ["WeightTraining"],
    other: false,
  },
  WALKING: { id: "walk", label: "Walk", types: ["Walk"], other: false },
  HIKING: { id: "walk", label: "Walk", types: ["Walk"], other: false },
};

function zoneSportMeta(sport: string): GarminZoneMeta {
  const key = sport.toUpperCase();
  if (key === "" || key === "DEFAULT" || key === "ALL" || key === "OTHER") {
    return { id: "all", label: "All sports", types: [], other: true };
  }
  const known = SPORT_META[key];
  if (known) return known;
  const label = key
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
  const id = key.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "other";
  return { id, label, types: [], other: false };
}

/**
 * Turn Garmin zone floors into five inclusive zones. Garmin stores the
 * lowest bpm of each zone; a zone ends where the next zone starts.
 */
export function garminZonesFromFloors(
  floors: readonly (number | null)[],
  maxHeartRate: number | null,
): TrainingZone[] | null {
  if (floors.length < ZONE_COUNT) return null;
  const values = floors.slice(0, ZONE_COUNT);
  if (values.some((value) => value === null)) return null;
  const numbers = values.map((value) => Math.round(value!));
  if (numbers.some((value) => value < 40 || value > 250)) return null;
  for (let index = 1; index < numbers.length; index += 1) {
    if (numbers[index]! <= numbers[index - 1]!) return null;
  }
  const maxHr =
    maxHeartRate !== null && maxHeartRate > numbers[ZONE_COUNT - 1]!
      ? Math.round(maxHeartRate)
      : null;
  const zones: TrainingZone[] = [];
  for (let index = 0; index < ZONE_COUNT; index += 1) {
    const lower = numbers[index]!;
    const upper =
      index < ZONE_COUNT - 1 ? numbers[index + 1]! - 1 : maxHr;
    if (upper !== null && upper < lower) return null;
    zones.push({ zone: index + 1, name: null, lower, upper });
  }
  return zones;
}

/** Normalize GET /biometric-service/heartRateZones/v2 into sport groups. */
export function normalizeGarminHeartRateZones(raw: unknown): SportZoneGroup[] {
  if (!Array.isArray(raw)) return [];
  const byId = new Map<string, SportZoneGroup>();
  let defaultGroup: SportZoneGroup | null = null;

  for (const item of raw) {
    const record = asRecord(item);
    if (!record) continue;
    const zones = garminZonesFromFloors(
      [
        num(record.zone1Floor),
        num(record.zone2Floor),
        num(record.zone3Floor),
        num(record.zone4Floor),
        num(record.zone5Floor),
      ],
      pos(record.maxHeartRateUsed),
    );
    if (!zones) continue;
    const meta = zoneSportMeta(text(record.sport) ?? "DEFAULT");
    const group: SportZoneGroup = {
      id: `garmin-${meta.id}`,
      label: meta.label,
      types: meta.types,
      other: meta.other,
      ftpWatts: null,
      indoorFtpWatts: null,
      lthr: pos(record.lactateThresholdHeartRateUsed),
      maxHeartRate: pos(record.maxHeartRateUsed),
      thresholdPaceMps: null,
      heartRateZones: zones,
      powerZones: [],
      paceZones: [],
    };
    if (meta.other) {
      defaultGroup ??= group;
      continue;
    }
    if (!byId.has(group.id)) byId.set(group.id, group);
  }

  const groups = [...byId.values()].sort((a, b) => a.label.localeCompare(b.label));
  if (defaultGroup) groups.push(defaultGroup);
  return groups;
}

/** Standard five zones from max heart rate, used when Garmin has no zones. */
export function calculateGarminHeartRateZones(maxHr: number): TrainingZone[] {
  const safeMax = Number.isFinite(maxHr)
    ? Math.min(230, Math.max(120, Math.round(maxHr)))
    : DEFAULT_MAX_HR;
  const upper = standardHrZoneUpper(safeMax);
  return Array.from({ length: ZONE_COUNT }, (_, index) => {
    const zone = index + 1;
    const lower = index === 0 ? null : upper[index - 1]! + 1;
    const zoneUpper = index < ZONE_COUNT - 1 ? upper[index]! : safeMax;
    return {
      zone,
      name: null,
      lower,
      upper: zoneUpper > (lower ?? 0) ? zoneUpper : null,
    };
  });
}

function calculatedGroup(maxHeartRate: number): SportZoneGroup {
  return {
    id: "garmin-all",
    label: "All sports",
    types: [],
    other: true,
    ftpWatts: null,
    indoorFtpWatts: null,
    lthr: null,
    maxHeartRate,
    thresholdPaceMps: null,
    heartRateZones: calculateGarminHeartRateZones(maxHeartRate),
    powerZones: [],
    paceZones: [],
  };
}

async function estimateMaxHeartRate(
  apiKey: string,
  options: GarminGetOptions,
): Promise<number> {
  let best: number | null = null;
  try {
    const today = new Date().toISOString().slice(0, 10);
    const raw = await garminGet("/usersummary-service/v2/dailysummaries", apiKey, {
      ...options,
      query: { startDate: addDays(today, -(ESTIMATE_DAYS - 1)), endDate: today },
    });
    const record = asRecord(raw);
    const items = Array.isArray(raw) ? raw : Array.isArray(record?.data) ? record.data : [];
    for (const item of items) {
      const day = asRecord(item);
      const heartRate = asRecord(day?.heartRate);
      const max = num(heartRate?.maxValue);
      if (max !== null && max >= 160 && max <= 225) {
        best = best === null ? max : Math.max(best, max);
      }
    }
  } catch (error) {
    if (
      error instanceof GarminRequestError &&
      (error.kind === "unauthorized" || error.kind === "rate_limited")
    ) {
      throw error;
    }
  }
  return best === null ? DEFAULT_MAX_HR : Math.round(best);
}

/**
 * Garmin heart-rate zones shaped as sport settings for the Zones tool and
 * zone charts. Falls back to calculated zones when Garmin has none.
 */
export async function fetchGarminSportSettings(
  apiKey: string,
  options: GarminGetOptions = {},
): Promise<SportZoneGroup[]> {
  const cacheable = options.fetchImpl === undefined;
  if (cacheable) {
    const cached = settingsCache.get(apiKey);
    if (cached && cached.expiresAtMs > Date.now()) return cached.groups;
  }

  let groups: SportZoneGroup[] = [];
  try {
    const raw = await garminGet(HEART_RATE_ZONES_PATH, apiKey, options);
    groups = normalizeGarminHeartRateZones(raw);
  } catch (error) {
    if (
      error instanceof GarminRequestError &&
      (error.kind === "unauthorized" || error.kind === "rate_limited")
    ) {
      throw error;
    }
  }

  if (groups.length === 0) {
    groups = [calculatedGroup(await estimateMaxHeartRate(apiKey, options))];
  }

  if (cacheable) {
    if (settingsCache.size >= ZONES_CACHE_MAX_ENTRIES) {
      const oldest = settingsCache.keys().next().value;
      if (oldest !== undefined) settingsCache.delete(oldest);
    }
    settingsCache.set(apiKey, {
      expiresAtMs: Date.now() + ZONES_CACHE_TTL_MS,
      groups,
    });
  }
  return groups;
}

/** Pick the heart-rate zones that apply to one sport. */
export function findGarminHrZones(
  groups: readonly SportZoneGroup[],
  sport: SportGroupId | null,
): TrainingZone[] {
  if (sport && sport !== "other") {
    const match = groups.find(
      (group) =>
        !group.other &&
        group.heartRateZones.length > 0 &&
        getZoneSportGroup(group) === sport,
    );
    if (match) return match.heartRateZones;
  }
  const fallback =
    groups.find((group) => group.other && group.heartRateZones.length > 0) ??
    groups.find((group) => group.heartRateZones.length > 0);
  return fallback?.heartRateZones ?? [];
}

export function zoneBoundsFromZones(zones: readonly TrainingZone[]): ZoneBoundsMap {
  const bounds: ZoneBoundsMap = {};
  for (const zone of zones) {
    bounds[zone.zone] = { lower: zone.lower, upper: zone.upper };
  }
  return bounds;
}

/**
 * Zone bounds for an activity type, for example "Run" or "Ride". Returns an
 * empty map when zones cannot be read so zone times still show without ranges.
 */
export async function fetchGarminZoneBounds(
  apiKey: string,
  sportType: string | null,
  options: GarminGetOptions = {},
): Promise<ZoneBoundsMap> {
  try {
    const groups = await fetchGarminSportSettings(apiKey, options);
    const sport = sportType ? getSportGroup(sportType) : null;
    return zoneBoundsFromZones(findGarminHrZones(groups, sport));
  } catch (error) {
    if (
      error instanceof GarminRequestError &&
      (error.kind === "unauthorized" || error.kind === "rate_limited")
    ) {
      throw error;
    }
    return {};
  }
}
