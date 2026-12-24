/**
 * Garmin-backed answers for the intervals.icu proxy routes. When a session has
 * Garmin but not intervals.icu, the Calendar, Activities, Activity detail and
 * Fitness pages read the same allowlisted shapes, built from Garmin data.
 */
import type { CalendarEventSummary } from "@/lib/intervals/types";
import type {
  ActivityDetail,
  ActivityInterval,
  ActivityStreams,
  ActivitySummary,
  ActivityZoneSet,
  ActivityZoneSummary,
  AthleteCurve,
  AthleteProfile,
  CurveKind,
  CurvePoint,
  SportZoneGroup,
  WellnessDay,
} from "@/lib/intervals/types";
import type { ProxyTarget } from "@/lib/intervals/proxy-policy";
import { addDays, isValidDateKey } from "@/lib/date-keys";
import {
  buildAthleteCurve,
  computePaceCurvePoints,
  computePowerCurvePoints,
  curveLabel,
  curveSpecRange,
  daysBetweenKeys,
} from "@/lib/curves";
import { TtlCache } from "@/lib/server-cache";
import { getSportGroup } from "@/lib/sports";
import { GarminRequestError, garminGet } from "./server";
import {
  GARMIN_MAX_RANGE_DAYS,
  normalizeGarminHrv,
  normalizeGarminSleep,
  normalizeGarminSummary,
} from "./insights";
import type { GarminDay } from "./types";
import {
  fetchGarminSportSettings,
  fetchGarminZoneBounds,
  findGarminHrZones,
  zoneBoundsFromZones,
  type ZoneBoundsMap,
} from "./zones";

const PAGE_SIZE = 100;
const MAX_ACTIVITY_PAGES = 20;
/** Daily Garmin health data is read for at most the last year of a range. */
const MAX_WELLNESS_DAYS = 366;
/** Days of activities read before a range so fitness and fatigue warm up. */
const LOAD_WARMUP_DAYS = 84;
/** Chunks load one at a time so Garmin requests stay spaced out. */
const CHUNK_CONCURRENCY = 1;
const GARMIN_ACTIVITY_ID = /^g(\d{1,20})$/;
/**
 * Stream reads for one curve request, shared across the requested periods.
 * Garmin requests are spaced about one second apart, so one request reads a
 * paced batch of sessions. Per-activity points are cached and later requests
 * read the next batch, so coverage widens without slowing each page load.
 */
const MAX_CURVE_STREAMS = 8;
/** More samples than charts need, so short best efforts stay close to real. */
const CURVE_STREAM_CHART_SIZE = 5000;
/** "All time" for Garmin looks back ten years to cover an athlete's history. */
const GARMIN_ALL_CURVE_DAYS = 3650;
/** Runs shorter than this have no useful curve points beyond the easy end. */
const CURVE_RUN_MIN_METERS = 400;
/** Finished activity streams do not change, so their points stay cached. */
const CURVE_POINTS_TTL_MS = 12 * 60 * 60 * 1_000;
/** Empty streams get a short cache so a late sync can still fill them in. */
const CURVE_EMPTY_TTL_MS = 30 * 60 * 1_000;
const CURVE_CACHE_MAX_ENTRIES = 2_000;
const curvePointsCache = new TtlCache<CurvePoint[]>({
  maxEntries: CURVE_CACHE_MAX_ENTRIES,
});

/** Clear cached per-activity curve points. Tests call this between cases. */
export function clearGarminCurveCache(): void {
  curvePointsCache.clear();
}

type Options = { signal?: AbortSignal };

export type GarminProxyContext = {
  apiKey: string;
  accountName?: string | null;
  loadAccountEvents?: () => Promise<CalendarEventSummary[]>;
};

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

function round(value: number | null, digits = 0): number | null {
  if (value === null) return null;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/** Garmin uses "2024-05-01 07:12:33" or "2024-05-01T07:12:33.0". */
function toLocalIso(value: unknown): string | null {
  const raw = text(value);
  if (!raw) return null;
  const match = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})/.exec(raw);
  return match ? `${match[1]}T${match[2]}` : null;
}

function toUtcIso(value: unknown): string | null {
  const local = toLocalIso(value);
  return local ? `${local}Z` : null;
}

function dateOf(value: string | null): string | null {
  return value ? value.slice(0, 10) : null;
}

/** Map Garmin activity type keys to the intervals.icu type names the app uses. */
export function garminTypeToIntervals(typeKey: string | null): string {
  const key = (typeKey ?? "").toLowerCase();
  const exact: Record<string, string> = {
    running: "Run",
    street_running: "Run",
    track_running: "Run",
    treadmill_running: "Run",
    indoor_running: "Run",
    trail_running: "TrailRun",
    ultra_run: "Run",
    virtual_run: "VirtualRun",
    cycling: "Ride",
    road_biking: "Ride",
    gravel_cycling: "GravelRide",
    mountain_biking: "MountainBikeRide",
    indoor_cycling: "VirtualRide",
    virtual_ride: "VirtualRide",
    e_bike_fitness: "EBikeRide",
    e_bike_mountain: "EMountainBikeRide",
    lap_swimming: "Swim",
    open_water_swimming: "OpenWaterSwim",
    swimming: "Swim",
    walking: "Walk",
    casual_walking: "Walk",
    speed_walking: "Walk",
    hiking: "Hike",
    strength_training: "WeightTraining",
    yoga: "Yoga",
    pilates: "Pilates",
    rowing: "Rowing",
    indoor_rowing: "Rowing",
    elliptical: "Elliptical",
    stair_climbing: "StairStepper",
    resort_skiing_snowboarding_ws: "AlpineSki",
    backcountry_skiing: "BackcountrySki",
    cross_country_skiing_ws: "NordicSki",
    skate_skiing_ws: "NordicSki",
    hiit: "HighIntensityIntervalTraining",
    cardio: "Workout",
    fitness_equipment: "Workout",
  };
  if (exact[key]) return exact[key]!;
  if (key.includes("run")) return "Run";
  if (key.includes("bik") || key.includes("cycl") || key.includes("ride")) {
    return "Ride";
  }
  if (key.includes("swim")) return "Swim";
  if (key.includes("walk")) return "Walk";
  if (key.includes("hik")) return "Hike";
  if (key.includes("strength")) return "WeightTraining";
  return "Workout";
}

function fallbackName(typeKey: string | null): string {
  return (typeKey ?? "activity")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function rawId(record: Record<string, unknown>): string | null {
  const id = record.activityId;
  if (typeof id === "number" && Number.isSafeInteger(id) && id > 0) {
    return String(id);
  }
  return typeof id === "string" && /^\d{1,20}$/.test(id) ? id : null;
}

export function toGarminActivitySummary(raw: unknown): ActivitySummary | null {
  const record = asRecord(raw);
  if (!record) return null;
  const id = rawId(record);
  const startDateLocal = toLocalIso(record.startTimeLocal);
  if (!id || !startDateLocal) return null;
  const typeKey = text(asRecord(record.activityType)?.typeKey);
  const distance = pos(record.distance);
  const moving = pos(record.movingDuration) ?? pos(record.duration);
  return {
    id: `g${id}`,
    name: text(record.activityName) ?? fallbackName(typeKey),
    startDateLocal,
    startDate: toUtcIso(record.startTimeGMT),
    type: garminTypeToIntervals(typeKey),
    distanceMeters: distance,
    movingTimeSeconds: round(moving),
    elevationGainMeters: pos(record.elevationGain),
    averageSpeedMps:
      pos(record.averageSpeed) ??
      (distance && moving ? distance / moving : null),
    averageHeartRate: pos(record.averageHR),
    averageWatts: pos(record.avgPower),
    trainingLoad: round(pos(record.activityTrainingLoad)),
    limited: false,
  };
}

function heartRateZoneSet(
  values: (zone: number) => number | null,
  bounds: ZoneBoundsMap,
): ActivityZoneSet[] {
  const buckets = [1, 2, 3, 4, 5].map((zone) => ({
    zone,
    seconds: Math.round(values(zone) ?? 0),
    lower: bounds[zone]?.lower ?? null,
    upper: bounds[zone]?.upper ?? null,
  }));
  const totalSeconds = buckets.reduce((sum, bucket) => sum + bucket.seconds, 0);
  return totalSeconds > 0 ? [{ kind: "heartRate", totalSeconds, buckets }] : [];
}

function zoneSummary(raw: unknown, bounds: ZoneBoundsMap = {}): ActivityZoneSummary | null {
  const record = asRecord(raw);
  const summary = toGarminActivitySummary(raw);
  if (!record || !summary) return null;
  return {
    id: summary.id,
    date: dateOf(summary.startDateLocal),
    type: summary.type,
    zoneSets: heartRateZoneSet(
      (zone) => num(record[`hrTimeInZone_${zone}`]),
      bounds,
    ),
  };
}

function extractArray(raw: unknown, key?: string): unknown[] {
  if (Array.isArray(raw)) return raw;
  const record = asRecord(raw);
  if (!record) return [];
  const value = key ? record[key] : record.data;
  return Array.isArray(value) ? value : [];
}

/** Today in UTC as YYYY-MM-DD. */
function utcTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Raw Garmin activities between two local dates, newest first. Garmin's
 * activity search returns an empty list when endDate is later than today, and
 * the Calendar asks for a window that reaches into next week. When the range
 * reaches past today, ask with startDate only: no activity starts in the
 * future, and callers trim the result to the range they asked for.
 */
async function searchActivities(
  apiKey: string,
  oldest: string,
  newest: string,
  options: Options,
): Promise<unknown[]> {
  const futureEnd = newest > utcTodayKey();
  const items: unknown[] = [];
  for (let page = 0; page < MAX_ACTIVITY_PAGES; page += 1) {
    const raw = await garminGet(
      "/activitylist-service/activities/search/activities",
      apiKey,
      {
        signal: options.signal,
        query: {
          start: String(page * PAGE_SIZE),
          limit: String(PAGE_SIZE),
          startDate: oldest,
          ...(futureEnd ? {} : { endDate: newest }),
        },
      },
    );
    const batch = extractArray(raw);
    items.push(...batch);
    if (batch.length < PAGE_SIZE) break;
  }
  return items;
}

function summariesFrom(raw: unknown[]): ActivitySummary[] {
  const seen = new Set<string>();
  const result: ActivitySummary[] = [];
  for (const item of raw) {
    const summary = toGarminActivitySummary(item);
    if (!summary || seen.has(summary.id)) continue;
    seen.add(summary.id);
    result.push(summary);
  }
  return result.sort((a, b) =>
    (a.startDateLocal ?? "").localeCompare(b.startDateLocal ?? ""),
  );
}

function clampStart(oldest: string, newest: string, maxDays: number): string {
  const earliest = addDays(newest, -(maxDays - 1));
  return oldest < earliest ? earliest : oldest;
}

function chunkRange(oldest: string, newest: string): [string, string][] {
  const chunks: [string, string][] = [];
  let start = oldest;
  while (start <= newest) {
    const candidate = addDays(start, GARMIN_MAX_RANGE_DAYS - 1);
    const end = candidate > newest ? newest : candidate;
    chunks.push([start, end]);
    start = addDays(end, 1);
  }
  return chunks;
}

async function mapLimited<T, R>(
  items: T[],
  limit: number,
  run: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await run(items[index]!);
    }
  });
  await Promise.all(workers);
  return results;
}

async function settled(promise: Promise<unknown>): Promise<unknown> {
  try {
    return await promise;
  } catch (error) {
    if (error instanceof GarminRequestError && error.kind === "not_found") {
      return null;
    }
    throw error;
  }
}

async function garminDays(
  apiKey: string,
  oldest: string,
  newest: string,
  options: Options,
): Promise<Map<string, Partial<GarminDay>>> {
  const days = new Map<string, Partial<GarminDay>>();
  const merge = (partial: Partial<GarminDay> | null) => {
    if (!partial?.date || partial.date < oldest || partial.date > newest) return;
    days.set(partial.date, { ...days.get(partial.date), ...partial });
  };
  // The Calendar asks for a window that includes next week. Stop daily health
  // requests at tomorrow (UTC) so Garmin never gets a far-future end date.
  const utcTomorrow = addDays(utcTodayKey(), 1);
  const requestEnd = newest > utcTomorrow ? utcTomorrow : newest;
  if (oldest > requestEnd) return days;
  await mapLimited(chunkRange(oldest, requestEnd), CHUNK_CONCURRENCY, async ([start, end]) => {
    const query = { startDate: start, endDate: end };
    const summary = await settled(
      garminGet("/usersummary-service/v2/dailysummaries", apiKey, {
        signal: options.signal,
        query,
      }),
    );
    const sleep = await settled(
      garminGet("/sleep-service/sleep/dailySleepSummariesByDate", apiKey, {
        signal: options.signal,
        query,
      }),
    );
    const hrv = await settled(
      garminGet(`/hrv-service/hrv/daily/${start}/${end}`, apiKey, {
        signal: options.signal,
      }),
    );
    for (const item of extractArray(summary)) merge(normalizeGarminSummary(item));
    for (const item of extractArray(sleep)) merge(normalizeGarminSleep(item));
    for (const item of extractArray(hrv, "hrvSummaries")) merge(normalizeGarminHrv(item));
  });
  return days;
}

/**
 * Fitness (42-day) and fatigue (7-day) load averages from Garmin training
 * load, the same exponential model intervals.icu uses for CTL and ATL.
 */
function loadSeries(
  activities: ActivitySummary[],
  oldest: string,
  newest: string,
): Map<string, { ctl: number; atl: number; rampRate: number | null }> {
  const daily = new Map<string, number>();
  let first: string | null = null;
  for (const activity of activities) {
    const date = dateOf(activity.startDateLocal);
    if (!date || date > newest || !activity.trainingLoad) continue;
    daily.set(date, (daily.get(date) ?? 0) + activity.trainingLoad);
    if (!first || date < first) first = date;
  }
  const result = new Map<string, { ctl: number; atl: number; rampRate: number | null }>();
  if (!first) return result;
  const history: number[] = [];
  let ctl = 0;
  let atl = 0;
  for (let day = first < oldest ? first : oldest; day <= newest; day = addDays(day, 1)) {
    const load = daily.get(day) ?? 0;
    ctl += (load - ctl) / 42;
    atl += (load - atl) / 7;
    history.push(ctl);
    if (day >= oldest) {
      const weekAgo = history.length > 7 ? history[history.length - 8]! : null;
      result.set(day, {
        ctl: round(ctl, 1)!,
        atl: round(atl, 1)!,
        rampRate: weekAgo === null ? null : round(ctl - weekAgo, 1),
      });
    }
  }
  return result;
}

async function wellnessRange(
  apiKey: string,
  oldest: string,
  newest: string,
  options: Options,
): Promise<WellnessDay[]> {
  const start = clampStart(oldest, newest, MAX_WELLNESS_DAYS);
  const days = await garminDays(apiKey, start, newest, options);
  const activities = await searchActivities(
    apiKey,
    addDays(start, -LOAD_WARMUP_DAYS),
    newest,
    options,
  )
    .then(summariesFrom)
    .catch(() => [] as ActivitySummary[]);
  const loads = loadSeries(activities, start, newest);
  const result: WellnessDay[] = [];
  for (let day = start; day <= newest; day = addDays(day, 1)) {
    const garmin = days.get(day);
    const load = loads.get(day);
    if (!garmin && !load) continue;
    result.push({
      date: day,
      restingHeartRate: garmin?.restingHeartRate ?? null,
      hrv: garmin?.hrv ?? null,
      sleepSeconds: garmin?.sleepSeconds ?? null,
      sleepScore: garmin?.sleepScore ?? null,
      steps: garmin?.steps ?? null,
      weightKg: null,
      ctl: load?.ctl ?? null,
      atl: load?.atl ?? null,
      rampRate: load?.rampRate ?? null,
      readiness: garmin?.bodyBattery ?? null,
    });
  }
  return result;
}

async function athleteProfile(
  context: GarminProxyContext,
  options: Options,
): Promise<AthleteProfile> {
  const raw = asRecord(
    await settled(
      garminGet("/userprofile-service/userprofile/settings", context.apiKey, options),
    ),
  );
  const userData = asRecord(raw?.userData);
  const grams = pos(userData?.weight);
  const system = text(userData?.measurementSystem)?.toLowerCase() ?? null;
  const imperial = system ? system.includes("statute") : false;
  const name =
    context.accountName?.trim() || text(raw?.displayName) || "Garmin athlete";
  const [firstName, ...rest] = name.split(/\s+/);
  return {
    id: "garmin",
    name,
    firstName: firstName ?? null,
    lastName: rest.length > 0 ? rest.join(" ") : null,
    measurementPreference: system ? (imperial ? "feet" : "meters") : null,
    weightKg: grams ? round(grams / 1000, 1) : null,
    weightPrefLb: system ? imperial : null,
    fahrenheit: system ? imperial : null,
    timezone: null,
  };
}

function parseGarminActivityId(id: string | undefined): string | null {
  const match = id ? GARMIN_ACTIVITY_ID.exec(id) : null;
  return match ? match[1]! : null;
}

async function activityDetail(
  apiKey: string,
  garminId: string,
  options: Options,
): Promise<ActivityDetail | null> {
  const raw = asRecord(
    await settled(garminGet(`/activity-service/activity/${garminId}`, apiKey, options)),
  );
  if (!raw) return null;
  const s = asRecord(raw.summaryDTO) ?? {};
  const typeKey = text(asRecord(raw.activityTypeDTO)?.typeKey);
  const device = asRecord(asRecord(raw.metadataDTO)?.deviceMetaDataDTO);
  const distance = pos(s.distance);
  const moving = pos(s.movingDuration) ?? pos(s.duration);
  const cm = (value: unknown) => {
    const n = pos(value);
    return n === null ? null : n;
  };
  const stride = cm(s.strideLength);
  const oscillation = cm(s.verticalOscillation);
  const type = garminTypeToIntervals(typeKey);
  const zoneBounds = await fetchGarminZoneBounds(apiKey, type, options).catch(
    () => ({} as ZoneBoundsMap),
  );
  const zoneSets = heartRateZoneSet((zone) => {
    const key = `hrTimeInZone_${zone}`;
    return num(s[key]) ?? num(raw[key]);
  }, zoneBounds);
  return {
    id: `g${garminId}`,
    name: text(raw.activityName) ?? fallbackName(typeKey),
    description: text(raw.description),
    startDateLocal: toLocalIso(s.startTimeLocal),
    startDate: toUtcIso(s.startTimeGMT),
    type,
    subType: null,
    trainer: typeKey ? /indoor|treadmill|virtual/.test(typeKey) : false,
    commute: false,
    race: false,
    limited: false,
    deviceName: text(device?.productName) ?? text(device?.deviceName),

    distanceMeters: distance,
    movingTimeSeconds: round(moving),
    elapsedTimeSeconds: round(pos(s.elapsedDuration) ?? pos(s.duration)),
    elevationGainMeters: pos(s.elevationGain),
    elevationLossMeters: pos(s.elevationLoss),
    averageSpeedMps:
      pos(s.averageSpeed) ?? (distance && moving ? distance / moving : null),
    maxSpeedMps: pos(s.maxSpeed),
    averageHeartRate: pos(s.averageHR),
    maxHeartRate: pos(s.maxHR),
    averageCadence:
      pos(s.averageRunCadence) ?? pos(s.averageBikeCadence) ?? pos(s.averageSwimCadence),
    maxCadence: pos(s.maxRunCadence) ?? pos(s.maxBikeCadence),
    calories: pos(s.calories),
    averageTempC: num(s.averageTemperature),

    hasWeather: false,
    averageWeatherTempC: null,
    averageFeelsLikeC: null,
    averageWindSpeedMps: null,
    averageWindGustMps: null,
    prevailingWindDeg: null,
    averageClouds: null,
    headwindPercent: null,
    tailwindPercent: null,
    maxRain: null,
    maxSnow: null,

    averageWatts: pos(s.averagePower),
    weightedAverageWatts: pos(s.normalizedPower),
    maxWatts: pos(s.maxPower),
    trainingLoad: round(pos(s.activityTrainingLoad) ?? pos(s.trainingStressScore)),
    intensityPercent: (() => {
      const factor = pos(s.intensityFactor);
      return factor === null ? null : round(factor * 100, 1);
    })(),
    variabilityIndex: null,
    ftpWatts: pos(s.functionalThresholdPower),
    joules: null,
    weightKg: null,

    decouplingPercent: null,
    efficiencyFactor: null,
    trimp: null,
    strainScore: null,
    powerLoad: null,
    hrLoad: null,
    paceLoad: null,

    stanceTimeMs: pos(s.groundContactTime),
    // Garmin reports vertical oscillation and stride length in centimetres.
    verticalOscillationMm: oscillation === null ? null : round(oscillation * 10, 1),
    verticalRatio: pos(s.verticalRatio),
    strideLengthMeters: stride === null ? null : round(stride / 100, 2),
    stanceBalancePercent: pos(s.groundContactBalanceLeft),
    legSpringStiffness: null,
    impactLoadingRate: null,

    zoneSets,
  };
}

async function activityIntervals(
  apiKey: string,
  garminId: string,
  options: Options,
): Promise<ActivityInterval[]> {
  const raw = asRecord(
    await settled(
      garminGet(`/activity-service/activity/${garminId}/splits`, apiKey, options),
    ),
  );
  const laps = extractArray(raw, "lapDTOs");
  const intervals: ActivityInterval[] = [];
  let elapsed = 0;
  laps.forEach((item, index) => {
    const lap = asRecord(item);
    if (!lap) return;
    const duration = pos(lap.elapsedDuration) ?? pos(lap.duration) ?? 0;
    const start = elapsed;
    elapsed += duration;
    intervals.push({
      id: String(index + 1),
      type: "WORK",
      label: `Interval ${index + 1}`,
      startIndex: null,
      endIndex: null,
      startTimeSeconds: round(start),
      endTimeSeconds: round(elapsed),
      movingTimeSeconds: round(pos(lap.movingDuration) ?? pos(lap.duration)),
      elapsedTimeSeconds: round(duration),
      distanceMeters: pos(lap.distance),
      averageSpeedMps: pos(lap.averageSpeed),
      averageWatts: pos(lap.averagePower),
      weightedAverageWatts: pos(lap.normalizedPower) ?? pos(lap.normPower),
      averageHeartRate: pos(lap.averageHR),
      maxHeartRate: pos(lap.maxHR),
      averageCadence: pos(lap.averageRunCadence) ?? pos(lap.averageBikeCadence),
    });
  });
  return intervals;
}

type GarminDetailSeries = {
  rows: number;
  /** Seconds from the start, kept as floats for curve math. */
  time: (number | null)[];
  distance: (number | null)[];
  watts: (number | null)[];
  heartrate: (number | null)[];
  speed: (number | null)[];
  cadence: (number | null)[];
  altitude: (number | null)[];
  temp: (number | null)[];
  latitude: (number | null)[];
  longitude: (number | null)[];
};

async function activityDetailSeries(
  apiKey: string,
  garminId: string,
  options: Options,
  maxChartSize: number,
): Promise<GarminDetailSeries | null> {
  const raw = asRecord(
    await settled(
      garminGet(`/activity-service/activity/${garminId}/details`, apiKey, {
        signal: options.signal,
        query: { maxChartSize: String(maxChartSize), maxPolylineSize: "0" },
      }),
    ),
  );
  if (!raw) return null;
  const descriptors = extractArray(raw, "metricDescriptors");
  const rows = extractArray(raw, "activityDetailMetrics");
  if (rows.length === 0) return null;
  const indexOf = new Map<string, number>();
  for (const item of descriptors) {
    const descriptor = asRecord(item);
    const key = text(descriptor?.key);
    const index = num(descriptor?.metricsIndex);
    if (key && index !== null) indexOf.set(key, index);
  }
  const column = (...keys: string[]): (number | null)[] => {
    const key = keys.find((candidate) => indexOf.has(candidate));
    const index = key === undefined ? undefined : indexOf.get(key);
    return rows.map((row) => {
      if (index === undefined) return null;
      const metrics = asRecord(row)?.metrics;
      return Array.isArray(metrics) ? num(metrics[index]) : null;
    });
  };
  const durations = column("sumDuration", "sumElapsedDuration");
  const stamps = column("directTimestamp");
  const firstStamp = stamps.find((value) => value !== null) ?? null;
  const time = rows.map((_row, index) => {
    const duration = durations[index];
    if (typeof duration === "number" && Number.isFinite(duration)) return duration;
    const stamp = stamps[index];
    if (
      typeof stamp === "number" &&
      Number.isFinite(stamp) &&
      firstStamp !== null
    ) {
      return (stamp - firstStamp) / 1000;
    }
    return null;
  });
  return {
    rows: rows.length,
    time,
    distance: column("sumDistance"),
    watts: column("directPower"),
    heartrate: column("directHeartRate"),
    speed: column("directSpeed", "directEnhancedSpeed"),
    cadence: column("directRunCadence", "directBikeCadence", "directDoubleCadence"),
    altitude: column("directElevation", "directCorrectedElevation"),
    temp: column("directAirTemperature"),
    latitude: column("directLatitude"),
    longitude: column("directLongitude"),
  };
}

async function activityStreams(
  apiKey: string,
  garminId: string,
  options: Options,
): Promise<ActivityStreams | null> {
  const series = await activityDetailSeries(apiKey, garminId, options, 2000);
  if (!series) return null;
  const time = series.time.map((value, index) =>
    value === null ? index : Math.round(value),
  );
  return {
    originalLength: series.rows,
    time,
    distance: series.distance,
    watts: series.watts,
    heartrate: series.heartrate,
    speed: series.speed,
    cadence: series.cadence,
    altitude: series.altitude,
    temp: series.temp,
    latitude: series.latitude,
    longitude: series.longitude,
  };
}

type CurveWindow = {
  spec: string;
  oldest: string;
  newest: string;
  allTime: boolean;
};

function newestFirst(a: ActivitySummary, b: ActivitySummary): number {
  return (
    (b.startDateLocal ?? "").localeCompare(a.startDateLocal ?? "") ||
    b.id.localeCompare(a.id)
  );
}

/** Likely effort quality: average watts for rides, average speed for runs. */
function curveStrength(kind: CurveKind, activity: ActivitySummary): number {
  return kind === "power"
    ? (activity.averageWatts ?? 0)
    : (activity.averageSpeedMps ?? 0);
}

/** Longest sessions cover the long end of the curve. */
function curveLength(kind: CurveKind, activity: ActivitySummary): number {
  return kind === "power"
    ? (activity.movingTimeSeconds ?? 0)
    : (activity.distanceMeters ?? 0);
}

/**
 * Newest first, then midpoints of the remaining dates, so a few reads are
 * spread across the whole period instead of only its newest end.
 */
function spreadAcrossDates(
  newestFirstActivities: readonly ActivitySummary[],
): ActivitySummary[] {
  if (newestFirstActivities.length === 0) return [];
  const spread: ActivitySummary[] = [newestFirstActivities[0]!];
  const ranges: [number, number][] = [
    [1, newestFirstActivities.length - 1],
  ];
  for (let head = 0; head < ranges.length; head += 1) {
    const [start, end] = ranges[head]!;
    if (start > end) continue;
    const middle = Math.floor((start + end) / 2);
    spread.push(newestFirstActivities[middle]!);
    ranges.push([start, middle - 1], [middle + 1, end]);
  }
  return spread;
}

/**
 * Order sessions so the next batch is likely to hold best efforts and still
 * covers the whole period: interleave top average power or speed, longest
 * sessions, and sessions spread across the dates.
 */
function orderCurveCandidates(
  kind: CurveKind,
  candidates: readonly ActivitySummary[],
): ActivitySummary[] {
  const byStrength = [...candidates].sort(
    (a, b) =>
      curveStrength(kind, b) - curveStrength(kind, a) || newestFirst(a, b),
  );
  const byLength = [...candidates].sort(
    (a, b) => curveLength(kind, b) - curveLength(kind, a) || newestFirst(a, b),
  );
  const byDate = spreadAcrossDates([...candidates].sort(newestFirst));
  const lanes = [byStrength, byLength, byDate];
  const seen = new Set<string>();
  const ordered: ActivitySummary[] = [];
  for (let round = 0; round < candidates.length; round += 1) {
    for (const lane of lanes) {
      const activity = lane[round];
      if (!activity || seen.has(activity.id)) continue;
      seen.add(activity.id);
      ordered.push(activity);
    }
  }
  return ordered;
}

function curvePointsKey(
  apiKey: string,
  kind: CurveKind,
  activityId: string,
): string {
  return `${apiKey}\0${kind}\0${activityId}\0${CURVE_STREAM_CHART_SIZE}`;
}

/**
 * Compute power or pace curves from Garmin activity streams for one or two
 * periods. Every qualifying session in a period is a candidate. Each request
 * reads the next paced batch, chosen from likely best efforts across the whole
 * period, and caches each session's points. The curve merges every cached
 * session, so later requests keep widening coverage without reading the same
 * streams again.
 */
async function garminCurves(
  kind: CurveKind,
  specs: readonly string[],
  apiKey: string,
  options: Options,
): Promise<AthleteCurve[]> {
  if (specs.length === 0 || specs.length > 2) return [];
  const today = utcTodayKey();
  const windows: CurveWindow[] = [];
  for (const spec of specs) {
    if (spec === "all") {
      windows.push({
        spec,
        oldest: addDays(today, -(GARMIN_ALL_CURVE_DAYS - 1)),
        newest: today,
        allTime: true,
      });
      continue;
    }
    const range = curveSpecRange(spec);
    if (!range) return [];
    windows.push({
      spec,
      oldest: range.oldest,
      newest: range.newest,
      allTime: false,
    });
  }
  const overallOldest = windows.reduce(
    (min, window) => (window.oldest < min ? window.oldest : min),
    windows[0]!.oldest,
  );
  const overallNewest = windows.reduce(
    (max, window) => (window.newest > max ? window.newest : max),
    windows[0]!.newest,
  );
  const summaries = summariesFrom(
    await searchActivities(apiKey, overallOldest, overallNewest, options),
  );
  const perWindow = windows.map((window) => ({
    window,
    candidates: summaries.filter((activity) => {
      const date = dateOf(activity.startDateLocal);
      if (!date || date < window.oldest || date > window.newest) return false;
      if (kind === "power") {
        // Garmin lists often omit avgPower, so try every ride and let the
        // stream decide whether the session has power data.
        return getSportGroup(activity.type) === "ride";
      }
      return (
        getSportGroup(activity.type) === "run" &&
        (activity.distanceMeters ?? 0) >= CURVE_RUN_MIN_METERS
      );
    }),
  }));

  // Cached sessions count toward every window they fall in. An empty cached
  // value marks a session already tried that has no usable curve points.
  const computed = new Map<string, CurvePoint[]>();
  const known = new Set<string>();
  for (const { candidates } of perWindow) {
    for (const activity of candidates) {
      if (known.has(activity.id)) continue;
      const points = curvePointsCache.get(
        curvePointsKey(apiKey, kind, activity.id),
      );
      if (points === undefined) continue;
      known.add(activity.id);
      if (points.length > 0) computed.set(activity.id, points);
    }
  }

  const perWindowBudget = Math.max(
    1,
    Math.floor(MAX_CURVE_STREAMS / windows.length),
  );
  const planned = new Set<string>();
  const toFetch: ActivitySummary[] = [];
  for (const { candidates } of perWindow) {
    const uncached = candidates.filter(
      (activity) => !known.has(activity.id) && !planned.has(activity.id),
    );
    let budget = perWindowBudget;
    for (const activity of orderCurveCandidates(kind, uncached)) {
      if (budget <= 0) break;
      planned.add(activity.id);
      toFetch.push(activity);
      budget -= 1;
    }
  }

  for (const activity of toFetch) {
    const garminId = parseGarminActivityId(activity.id);
    if (!garminId) continue;
    const cacheKey = curvePointsKey(apiKey, kind, activity.id);
    let series: GarminDetailSeries | null;
    try {
      series = await activityDetailSeries(
        apiKey,
        garminId,
        options,
        CURVE_STREAM_CHART_SIZE,
      );
    } catch (error) {
      if (options.signal?.aborted) throw error;
      if (
        error instanceof GarminRequestError &&
        (error.kind === "unauthorized" ||
          error.kind === "forbidden" ||
          error.kind === "rate_limited")
      ) {
        throw error;
      }
      continue;
    }
    if (!series) {
      curvePointsCache.set(cacheKey, [], CURVE_EMPTY_TTL_MS);
      continue;
    }
    const points =
      kind === "power"
        ? computePowerCurvePoints(series.time, series.watts, activity.id)
        : computePaceCurvePoints(
            series.time,
            series.distance,
            series.speed,
            activity.id,
          );
    if (points.length > 0) {
      curvePointsCache.set(cacheKey, points, CURVE_POINTS_TTL_MS);
      computed.set(activity.id, points);
    } else {
      curvePointsCache.set(cacheKey, [], CURVE_EMPTY_TTL_MS);
    }
  }

  const curves: AthleteCurve[] = [];
  for (const { window, candidates } of perWindow) {
    const used = candidates.filter(
      (activity) => (computed.get(activity.id)?.length ?? 0) > 0,
    );
    if (used.length === 0) continue;
    const range = curveSpecRange(window.spec);
    const dates = used
      .map((activity) => dateOf(activity.startDateLocal))
      .filter((date): date is string => date !== null)
      .sort();
    let startDateLocal = range?.oldest ?? dates[0] ?? window.oldest;
    let endDateLocal = range?.newest ?? dates[dates.length - 1] ?? window.newest;
    let days: number | null = range?.days ?? GARMIN_ALL_CURVE_DAYS;
    if (window.allTime && dates.length > 0) {
      startDateLocal = dates[0]!;
      endDateLocal = dates[dates.length - 1]!;
      days = daysBetweenKeys(startDateLocal, endDateLocal) ?? days;
    }
    const curve = buildAthleteCurve(
      window.spec,
      kind,
      used.map((activity) => ({
        activityId: activity.id,
        points: computed.get(activity.id)!,
      })),
      {
        label:
          window.spec === "all" ? "All time" : curveLabel(window.spec),
        startDateLocal,
        endDateLocal,
        days,
        movingTimeSeconds: Math.round(
          used.reduce(
            (sum, activity) => sum + (activity.movingTimeSeconds ?? 0),
            0,
          ),
        ),
        trainingLoad: Math.round(
          used.reduce((sum, activity) => sum + (activity.trainingLoad ?? 0), 0),
        ),
      },
    );
    if (curve) curves.push(curve);
  }
  return curves;
}

function eventsInRange(
  events: CalendarEventSummary[],
  oldest: string,
  newest: string,
): CalendarEventSummary[] {
  return events
    .filter((event) => {
      const date = dateOf(event.startDateLocal);
      return date !== null && date >= oldest && date <= newest;
    })
    .sort((a, b) => (a.startDateLocal ?? "").localeCompare(b.startDateLocal ?? ""));
}

function range(target: ProxyTarget): { oldest: string; newest: string } | null {
  const oldest = target.query?.oldest;
  const newest = target.query?.newest;
  if (!oldest || !newest || !isValidDateKey(oldest) || !isValidDateKey(newest)) {
    return null;
  }
  return { oldest, newest };
}

/**
 * Build the browser payload for one proxy GET from Garmin. Returns null when
 * the route has no Garmin equivalent or the item does not exist.
 */
export async function buildGarminProxyPayload(
  target: ProxyTarget,
  path: readonly string[],
  context: GarminProxyContext,
  options: Options = {},
): Promise<Record<string, unknown> | null> {
  const { apiKey } = context;
  switch (target.resource) {
    case "athlete":
      return { athlete: await athleteProfile(context, options) };
    case "activities": {
      const r = range(target);
      if (!r) return null;
      const activities = summariesFrom(
        await searchActivities(apiKey, r.oldest, r.newest, options),
      ).filter((activity) => {
        const date = dateOf(activity.startDateLocal);
        return date !== null && date >= r.oldest && date <= r.newest;
      });
      return { activities };
    }
    case "activityZones": {
      const r = range(target);
      if (!r) return null;
      const raw = await searchActivities(apiKey, r.oldest, r.newest, options);
      let groups: SportZoneGroup[] = [];
      try {
        groups = await fetchGarminSportSettings(apiKey, options);
      } catch {
        groups = [];
      }
      return {
        activities: raw
          .map((item) => {
            const record = asRecord(item);
            const typeKey = text(asRecord(record?.activityType)?.typeKey);
            const sport = getSportGroup(garminTypeToIntervals(typeKey));
            const bounds = zoneBoundsFromZones(findGarminHrZones(groups, sport));
            return zoneSummary(item, bounds);
          })
          .filter((item): item is ActivityZoneSummary => item !== null),
      };
    }
    case "events": {
      const r = range(target);
      if (!r) return null;
      const saved = context.loadAccountEvents
        ? await context.loadAccountEvents().catch(() => [])
        : [];
      return { events: eventsInRange(saved, r.oldest, r.newest) };
    }
    case "wellness": {
      const date = path[3];
      if (!date || !isValidDateKey(date)) return null;
      const [day] = await wellnessRange(apiKey, date, date, options);
      return { wellness: day ?? null };
    }
    case "wellnessRange": {
      const r = range(target);
      if (!r) return null;
      return { wellness: await wellnessRange(apiKey, r.oldest, r.newest, options) };
    }
    case "sportSettings":
      return { sportSettings: await fetchGarminSportSettings(apiKey, options) };
    case "athleteCurves": {
      const kind = target.curveKind;
      const specs = (target.query?.curves ?? "").split(",").filter(Boolean);
      if ((kind !== "power" && kind !== "pace") || specs.length === 0) {
        return { curves: [] };
      }
      return { curves: await garminCurves(kind, specs, apiKey, options) };
    }
    case "activitiesAround": {
      const id = parseGarminActivityId(target.query?.activity_id);
      if (!id) return null;
      const detail = await activityDetail(apiKey, id, options);
      const date = dateOf(detail?.startDateLocal ?? null);
      if (!date) return null;
      const list = summariesFrom(
        await searchActivities(apiKey, addDays(date, -60), addDays(date, 60), options),
      );
      const index = list.findIndex((activity) => activity.id === `g${id}`);
      const from = Math.max(0, index - 15);
      return { activities: list.slice(from, from + 30) };
    }
    case "activityDetail": {
      const id = parseGarminActivityId(path[1]);
      if (!id) return null;
      const activity = await activityDetail(apiKey, id, options);
      return activity ? { activity } : null;
    }
    case "activityIntervals": {
      const id = parseGarminActivityId(path[1]);
      if (!id) return null;
      return { intervals: await activityIntervals(apiKey, id, options) };
    }
    case "activityStreams": {
      const id = parseGarminActivityId(path[1]);
      if (!id) return null;
      const streams = await activityStreams(apiKey, id, options);
      return streams ? { streams } : null;
    }
  }
  return null;
}
