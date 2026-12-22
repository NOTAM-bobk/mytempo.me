import {
  toPublicActivities,
  toPublicActivityDetail,
  toPublicActivityStreams,
  toPublicIntervals,
  toPublicWellnessList,
} from "@/lib/intervals/sanitize";
import type {
  ActivityDetail,
  ActivityInterval,
  ActivityStreams,
  ActivitySummary,
  WellnessDay,
} from "@/lib/intervals/types";
import {
  emptyGarminDay,
  normalizeGarminHrv,
  normalizeGarminSleep,
  normalizeGarminSummary,
} from "./insights";
import { GarminRequestError, garminGet } from "./server";
import type { GarminDay } from "./types";

/**
 * Garmin Connect adapter for the activity list, detail, streams, splits, and
 * wellness endpoints. The browser talks to the same /api/intervals routes as
 * before; when only a Garmin key is connected, those routes answer from here
 * and the results are normalized into the existing public shapes.
 *
 * Garmin payloads vary by device and firmware, so every field lookup is
 * defensive and missing values become null or empty arrays.
 */

export type GarminFetchOptions = {
  signal?: AbortSignal;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
};

const PAGE_SIZE = 100;
const MAX_ACTIVITY_PAGES = 5;
const WELLNESS_CHUNK_DAYS = 31;
const MAX_WELLNESS_CHUNKS = 6;
const DAY_MS = 86_400_000;

type FetchOptions = GarminFetchOptions;

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function asPositive(value: unknown): number | null {
  const number = asNumber(value);
  return number !== null && number > 0 ? number : null;
}

function asNonNegative(value: unknown): number | null {
  const number = asNumber(value);
  return number !== null && number >= 0 ? number : null;
}

function asText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function roundOrNull(value: number | null, digits = 0): number | null {
  if (value === null) return null;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/** Garmin local times look like "2026-12-20 07:15:00"; make them ISO-like. */
function normalizeGarminDateTime(value: unknown): string | null {
  const text = asText(value);
  if (!text) return null;
  return text.replace(/^(\d{4}-\d{2}-\d{2}) /, "$1T");
}

function activityIdOf(record: Record<string, unknown>): string | null {
  const value = record.activityId;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "string" && value.trim()) return value.trim();
  return null;
}

/** Map Garmin sport keys to names the sport grouping helper understands. */
export function mapGarminSportType(rawSport: unknown): string {
  const key = (asText(rawSport) ?? "other").toLowerCase();
  if (key.includes("swim") || key.includes("pool")) return "Swim";
  if (
    key.includes("cycl") ||
    key.includes("bik") ||
    key.includes("bike") ||
    key.includes("ride") ||
    key.includes("velo")
  ) {
    return "Ride";
  }
  if (key.includes("run") || key.includes("treadmill") || key.includes("jog")) {
    return "Run";
  }
  if (key.includes("hike") || key.includes("hiking") || key.includes("trek")) {
    return "Hike";
  }
  if (key.includes("walk")) return "Walk";
  if (
    key.includes("strength") ||
    key.includes("weight") ||
    key.includes("crossfit") ||
    key.includes("calisthen") ||
    key.includes("dumbbell") ||
    key.includes("kettlebell")
  ) {
    return "WeightTraining";
  }
  if (key.includes("yoga") || key.includes("pilates")) return "Yoga";
  if (key.includes("row")) return "Rowing";
  if (key.includes("ski") || key.includes("snowboard")) return "SnowSport";
  return key
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
}

function sportLabelForName(rawSport: unknown): string {
  const key = (asText(rawSport) ?? "activity").toLowerCase();
  return key
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

type RawGarminActivity = Record<string, unknown>;

function normalizeRawGarminActivity(
  raw: unknown,
): RawGarminActivity | null {
  const record = asRecord(raw);
  if (!record) return null;
  const id = activityIdOf(record);
  if (!id) return null;
  return record;
}

function startedLocal(record: RawGarminActivity): string | null {
  return (
    normalizeGarminDateTime(record.startTimeLocal) ??
    normalizeGarminDateTime(record.beginTimestamp) ??
    normalizeGarminDateTime(record.startTimeGMT)
  );
}

function startedGmt(record: RawGarminActivity): string | null {
  return (
    normalizeGarminDateTime(record.startTimeGMT) ??
    normalizeGarminDateTime(record.startTimeLocal)
  );
}

function typeKeyOf(record: RawGarminActivity): string | null {
  const type = asRecord(record.activityType);
  return asText(type?.typeKey) ?? asText(record.activityType);
}

/**
 * Convert a Garmin activity record to the raw intervals.icu field names the
 * existing sanitizers already allowlist. Only fields the sanitizers read
 * matter; everything else stays on the server.
 */
function toRawIntervalsActivity(
  record: RawGarminActivity,
  id: string,
): Record<string, unknown> {
  const typeKey = typeKeyOf(record);
  const metadata = asRecord(record.metadata);
  const date = startedLocal(record) ?? startedGmt(record);
  const sport = mapGarminSportType(typeKey);
  const typeLabel = typeKey ? sportLabelForName(typeKey) : null;
  const distance = asNonNegative(record.distance);
  const duration = asNonNegative(record.duration);
  const moving =
    asNonNegative(record.movingDuration) ??
    asNonNegative(record.movingTime) ??
    duration;
  const elapsed =
    asNonNegative(record.elapsedDuration) ??
    asNonNegative(record.elapsedTime) ??
    duration;
  const avgSpeed =
    asPositive(record.averageSpeed) ??
    (distance !== null && moving !== null && moving > 0
      ? distance / moving
      : null);
  const maxSpeed =
    asPositive(record.maxSpeed) ??
    asPositive(record.maxSpeedMps);
  const averageHr =
    asPositive(record.averageHR) ?? asPositive(record.avgHR);
  const maxHr = asPositive(record.maxHR);
  const averageWatts =
    asPositive(record.avgPower) ??
    asPositive(record.averagePower) ??
    asPositive(record.averageWatts);
  const maxWatts =
    asPositive(record.maxPower) ?? asPositive(record.maxWatts);
  const weightedWatts =
    asPositive(record.normPower) ??
    asPositive(record.normalizedPower) ??
    asPositive(record.weightedAvgPower);
  const cadence =
    asNonNegative(record.avgBikeCadence) ??
    asNonNegative(record.averageBikeCadence) ??
    asNonNegative(record.avgRunCadence) ??
    asNonNegative(record.averageRunCadence) ??
    asNonNegative(record.avgCadence) ??
    asNonNegative(record.averageCadence);
  const maxCadence =
    asPositive(record.maxBikeCadence) ?? asPositive(record.maxCadence);
  const trainingLoad =
    asNonNegative(record.activityTrainingLoad) ??
    asNonNegative(record.trainingLoad);
  const deviceName =
    asText(record.deviceName) ?? asText(metadata?.deviceName);

  return {
    id,
    name: asText(record.activityName) ?? typeLabel ?? sport,
    description: asText(record.description),
    start_date_local: date,
    start_date: startedGmt(record),
    type: sport,
    sub_type: typeKey,
    trainer:
      record.trainer === true ||
      (typeKey?.toLowerCase().includes("indoor") ?? false) ||
      (typeKey?.toLowerCase().includes("treadmill") ?? false),
    commute: record.commute === true,
    race: record.race === true,
    device_name: deviceName,
    distance,
    moving_time: moving,
    elapsed_time: elapsed,
    total_elevation_gain: asNonNegative(record.elevationGain),
    total_elevation_loss: asNonNegative(record.elevationLoss),
    average_speed: avgSpeed,
    max_speed: maxSpeed,
    average_heartrate: averageHr,
    max_heartrate: maxHr,
    average_cadence: cadence,
    max_cadence: maxCadence,
    calories: asPositive(record.calories),
    average_temp:
      asNumber(record.averageTemperature) ??
      asNumber(record.avgTemperature) ??
      asNumber(record.averageTemp),
    average_watts: averageWatts,
    icu_weighted_avg_watts: weightedWatts,
    max_watts: maxWatts,
    icu_average_watts: averageWatts,
    icu_training_load: trainingLoad,
    icu_max_watts: maxWatts,
    icu_ftp: asPositive(record.ftp),
    icu_joules: asNonNegative(record.joules),
    icu_weight: asPositive(record.weight),
  };
}

async function fetchRawGarminActivities(
  apiKey: string,
  options: FetchOptions & { start?: string; end?: string; limit?: number },
): Promise<RawGarminActivity[]> {
  const limit = Math.max(1, Math.min(options.limit ?? 500, 500));
  const pageSize = Math.min(PAGE_SIZE, limit);
  const results: RawGarminActivity[] = [];
  const seen = new Set<string>();

  for (let page = 0; page < MAX_ACTIVITY_PAGES; page += 1) {
    const start = page * pageSize;
    if (results.length >= limit) break;
    const query: Record<string, string> = {
      start: String(start),
      limit: String(pageSize),
      sortOrder: "desc",
    };
    // Garmin's activity search accepts date bounds; still filter locally
    // because timezone and inclusive/exclusive edge behavior vary.
    if (options.start && options.end) {
      query.startDate = options.start;
      query.endDate = options.end;
    }
    const raw = await garminGet(
      "/activitylist-service/activities/search/activities",
      apiKey,
      {
        query,
        signal: options.signal,
        timeoutMs: options.timeoutMs,
        fetchImpl: options.fetchImpl,
      },
    );
    const rows = asArray(raw);
    let added = 0;
    for (const item of rows) {
      const record = normalizeRawGarminActivity(item);
      if (!record) continue;
      const id = activityIdOf(record);
      if (!id || seen.has(id)) continue;
      seen.add(id);
      results.push(record);
      added += 1;
      if (results.length >= limit) break;
    }
    if (rows.length < pageSize || added === 0) break;
  }

  return results;
}

function filterActivitiesByRange(
  records: readonly RawGarminActivity[],
  start?: string,
  end?: string,
): RawGarminActivity[] {
  if (!start && !end) return [...records];
  return records.filter((record) => {
    const date = (startedLocal(record) ?? startedGmt(record) ?? "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
    if (start && date < start) return false;
    if (end && date > end) return false;
    return true;
  });
}

function sortActivitiesNewestFirst(
  activities: ActivitySummary[],
): ActivitySummary[] {
  return activities.sort((a, b) => {
    const aStamp = a.startDateLocal ?? a.startDate ?? "";
    const bStamp = b.startDateLocal ?? b.startDate ?? "";
    return bStamp.localeCompare(aStamp);
  });
}

/** Activity summaries for a date range, from the Garmin activity list. */
export async function fetchGarminActivities(
  apiKey: string,
  start?: string,
  end?: string,
  options: FetchOptions & { limit?: number } = {},
): Promise<ActivitySummary[]> {
  // A date-bounded request can cover a long range; fetch recent pages and
  // filter by the local start date. Lifetime charts use the most recent 500.
  const records = await fetchRawGarminActivities(apiKey, {
    ...options,
    start,
    end,
    limit: options.limit ?? 500,
  });
  const filtered = filterActivitiesByRange(records, start, end);
  const raw = filtered.map((record) =>
    toRawIntervalsActivity(record, activityIdOf(record)!),
  );
  const activities = toPublicActivities(raw) ?? [];
  return sortActivitiesNewestFirst(activities);
}

/** Neighbouring activities for previous/next navigation on the detail page. */
export async function fetchGarminActivitiesAround(
  apiKey: string,
  activityId: string,
  options: FetchOptions = {},
): Promise<ActivitySummary[]> {
  void activityId;
  const records = await fetchRawGarminActivities(apiKey, {
    ...options,
    limit: 80,
  });
  const raw = records.map((record) =>
    toRawIntervalsActivity(record, activityIdOf(record)!),
  );
  return sortActivitiesNewestFirst(toPublicActivities(raw) ?? []);
}

async function fetchGarminActivityRecord(
  apiKey: string,
  activityId: string,
  options: FetchOptions,
): Promise<RawGarminActivity> {
  const raw = await garminGet(
    `/activity-service/activity/${encodeURIComponent(activityId)}`,
    apiKey,
    {
      signal: options.signal,
      timeoutMs: options.timeoutMs,
      fetchImpl: options.fetchImpl,
    },
  );
  const record = asRecord(raw);
  if (!record) throw new GarminRequestError("invalid_response");
  return record;
}

/** Full activity detail normalized to the public ActivityDetail shape. */
export async function fetchGarminActivityDetail(
  apiKey: string,
  activityId: string,
  options: FetchOptions = {},
): Promise<ActivityDetail> {
  const record = await fetchGarminActivityRecord(apiKey, activityId, options);
  const activity = toPublicActivityDetail(
    toRawIntervalsActivity(record, activityId),
    activityId,
  );
  if (!activity) throw new GarminRequestError("invalid_response");
  return activity;
}

function parseDetailMetrics(raw: unknown): {
  rows: unknown[][];
  columns: Map<string, number>;
} | null {
  const record = asRecord(raw);
  if (!record) return null;
  const metrics = asArray(record.activityDetailMetrics);
  const descriptors = asArray(record.metricDescriptors);
  const columns = new Map<string, number>();
  for (let position = 0; position < descriptors.length; position += 1) {
    const descriptor = asRecord(descriptors[position]);
    if (!descriptor) continue;
    const key = asText(descriptor.key);
    if (!key) continue;
    const rawIndex = asNumber(descriptor.metricsIndex);
    const index =
      rawIndex !== null && Number.isInteger(rawIndex) && rawIndex >= 0
        ? rawIndex
        : position;
    columns.set(key.toLowerCase(), index);
  }
  const rows: unknown[][] = [];
  for (const item of metrics) {
    const row = asRecord(item);
    if (!row) continue;
    const values = row.metrics;
    if (Array.isArray(values)) rows.push(values);
  }
  return { rows, columns };
}

/**
 * Build activity streams from Garmin's activity details payload, then run
 * them through the same sanitizer and downsampler used for intervals.icu.
 */
export async function fetchGarminActivityStreams(
  apiKey: string,
  activityId: string,
  options: FetchOptions = {},
): Promise<ActivityStreams> {
  const raw = await garminGet(
    `/activity-service/activity/${encodeURIComponent(activityId)}/details`,
    apiKey,
    {
      query: {
        maxChartSize: "2000",
        maxPolylineSize: "2000",
        maxHeatMapSize: "200",
      },
      signal: options.signal,
      timeoutMs: options.timeoutMs,
      fetchImpl: options.fetchImpl,
    },
  );
  const parsed = parseDetailMetrics(raw);
  if (!parsed || parsed.rows.length === 0 || parsed.columns.size === 0) {
    return toPublicActivityStreams([]) ?? {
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

  const { rows, columns } = parsed;
  const column = (names: readonly string[]): number | undefined => {
    for (const name of names) {
      const index = columns.get(name.toLowerCase());
      if (index !== undefined) return index;
    }
    return undefined;
  };
  const valuesAt = (index: number | undefined): (number | null)[] => {
    if (index === undefined) return rows.map(() => null);
    return rows.map((cells) => asNumber(cells[index]));
  };

  const timestampColumn = column(["directTimestamp"]);
  const elapsedColumn = column(["sumElapsedDuration", "sumDuration"]);
  const timestamps = valuesAt(timestampColumn);
  const elapsed = valuesAt(elapsedColumn);
  const firstTimestamp = timestamps.find((value) => value !== null) ?? null;
  const firstElapsed = elapsed.find((value) => value !== null) ?? null;

  const times: number[] = rows.map((_, rowIndex) => {
    const timestamp = timestamps[rowIndex] ?? null;
    if (firstTimestamp !== null && timestamp !== null) {
      return Math.max(0, (timestamp - firstTimestamp) / 1_000);
    }
    const seconds = elapsed[rowIndex] ?? null;
    if (firstElapsed !== null && seconds !== null) {
      return Math.max(0, seconds - firstElapsed);
    }
    return rowIndex;
  });

  const distance = valuesAt(
    column(["directDistance", "sumDistance"]),
  ).map((value) => (value !== null && value >= 0 ? value : null));
  const watts = valuesAt(column(["directPower"])).map((value) =>
    value !== null && value >= 0 ? value : null,
  );
  const heartrate = valuesAt(column(["directHeartRate", "directHeartrate"])).map(
    (value) => (value !== null && value > 0 ? value : null),
  );
  const speed = valuesAt(
    column(["directSpeed", "directEnhancedSpeed"]),
  ).map((value) => (value !== null && value >= 0 ? value : null));
  const cadence = valuesAt(
    column([
      "directBikeCadence",
      "directCadence",
      "directRunCadence",
      "directDoubleCadence",
    ]),
  ).map((value) => (value !== null && value >= 0 ? value : null));
  const altitude = valuesAt(
    column(["directAltitude", "directElevation"]),
  );
  const temp = valuesAt(
    column(["directTemperature", "directAirTemperature", "directTemp"]),
  );
  const latitude = valuesAt(
    column(["directLatitude", "directLat"]),
  ).map((value) =>
    value !== null && value >= -90 && value <= 90 ? value : null,
  );
  const longitude = valuesAt(
    column(["directLongitude", "directLng", "directLon"]),
  ).map((value) =>
    value !== null && value >= -180 && value <= 180 ? value : null,
  );

  const rawStreams: Record<string, unknown>[] = [
    { type: "time", data: times },
    { type: "distance", data: distance },
    { type: "watts", data: watts },
    { type: "heartrate", data: heartrate },
    { type: "velocity_smooth", data: speed },
    { type: "cadence", data: cadence },
    { type: "altitude", data: altitude },
    { type: "temp", data: temp },
    { type: "latlng", data: latitude, data2: longitude },
  ];
  const streams = toPublicActivityStreams(rawStreams);
  if (!streams) throw new GarminRequestError("invalid_response");
  return streams;
}

/**
 * Laps from Garmin splits mapped to the public interval shape. A missing
 * splits endpoint (manual or simple activities) returns an empty list.
 */
export async function fetchGarminActivityIntervals(
  apiKey: string,
  activityId: string,
  options: FetchOptions = {},
): Promise<ActivityInterval[]> {
  let raw: unknown;
  try {
    raw = await garminGet(
      `/activity-service/activity/${encodeURIComponent(activityId)}/splits`,
      apiKey,
      {
        signal: options.signal,
        timeoutMs: options.timeoutMs,
        fetchImpl: options.fetchImpl,
      },
    );
  } catch (error) {
    if (error instanceof GarminRequestError && error.kind === "not_found") {
      return [];
    }
    throw error;
  }
  const record = asRecord(raw);
  const laps = asArray(record?.lapDTOs);
  if (laps.length === 0) return [];

  let elapsedCursor = 0;
  const rawIntervals: Record<string, unknown>[] = [];
  for (let index = 0; index < laps.length; index += 1) {
    const lap = asRecord(laps[index]);
    if (!lap) continue;
    const elapsed =
      asNonNegative(lap.elapsedDuration) ??
      asNonNegative(lap.duration) ??
      asNonNegative(lap.movingDuration);
    const moving =
      asNonNegative(lap.movingDuration) ??
      asNonNegative(lap.duration) ??
      elapsed;
    const startTime = elapsedCursor;
    const endTime =
      elapsed !== null
        ? elapsedCursor + elapsed
        : elapsedCursor;
    elapsedCursor = endTime;
    const avgSpeed =
      asPositive(lap.averageSpeed) ??
      asPositive(lap.averageMovingSpeed);
    const avgWatts =
      asPositive(lap.avgPower) ?? asPositive(lap.averagePower);
    const avgHr =
      asPositive(lap.averageHR) ?? asPositive(lap.avgHR);
    const maxHr = asPositive(lap.maxHR);
    const cadence =
      asNonNegative(lap.avgCadence) ??
      asNonNegative(lap.averageCadence) ??
      asNonNegative(lap.avgBikeCadence) ??
      asNonNegative(lap.avgRunCadence);
    const interval: Record<string, unknown> = {
      id: String(index + 1),
      type: "LAP",
      label: `Lap ${index + 1}`,
      start_time: startTime,
      end_time: endTime,
      moving_time: moving,
      elapsed_time: elapsed,
      distance: asNonNegative(lap.distance),
      average_speed: avgSpeed,
      average_watts: avgWatts,
      weighted_average_watts: avgWatts,
      average_heartrate: avgHr,
      max_heartrate: maxHr,
      average_cadence: cadence,
    };
    rawIntervals.push(interval);
  }
  return toPublicIntervals({ icu_intervals: rawIntervals }) ?? [];
}

/* -------------------------------------------------------------------------- */
/* Wellness (resting HR, HRV, sleep, steps)                                   */
/* -------------------------------------------------------------------------- */

function extractList(raw: unknown, key?: string): unknown[] {
  if (Array.isArray(raw)) return raw;
  const record = asRecord(raw);
  if (!record) return [];
  if (key) return asArray(record[key]);
  return asArray(record.data);
}

function chunkRanges(
  start: string,
  end: string,
): { start: string; end: string }[] {
  const startMs = Date.parse(`${start}T00:00:00Z`);
  const endMs = Date.parse(`${end}T00:00:00Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || startMs > endMs) {
    return [];
  }
  const spanDays = Math.floor((endMs - startMs) / DAY_MS) + 1;
  const chunkCount = Math.min(
    MAX_WELLNESS_CHUNKS,
    Math.ceil(spanDays / WELLNESS_CHUNK_DAYS),
  );
  const ranges: { start: string; end: string }[] = [];
  let chunkEndMs = endMs;
  for (let index = 0; index < chunkCount; index += 1) {
    const chunkStartMs = Math.max(
      startMs,
      chunkEndMs - (WELLNESS_CHUNK_DAYS - 1) * DAY_MS,
    );
    ranges.push({
      start: new Date(chunkStartMs).toISOString().slice(0, 10),
      end: new Date(chunkEndMs).toISOString().slice(0, 10),
    });
    if (chunkStartMs <= startMs) break;
    chunkEndMs = chunkStartMs - DAY_MS;
    if (chunkCount === MAX_WELLNESS_CHUNKS && ranges.length === chunkCount) {
      break;
    }
  }
  return ranges;
}

function mergeGarminDay(
  days: Map<string, GarminDay>,
  partial: Partial<GarminDay> | null,
  start: string,
  end: string,
): void {
  if (!partial?.date || partial.date < start || partial.date > end) return;
  const current = days.get(partial.date) ?? emptyGarminDay(partial.date);
  days.set(partial.date, { ...current, ...partial });
}

function severeGarminError(errors: unknown[]): GarminRequestError | null {
  for (const error of errors) {
    if (!(error instanceof GarminRequestError)) continue;
    if (
      error.kind === "unauthorized" ||
      error.kind === "forbidden" ||
      error.kind === "rate_limited" ||
      error.kind === "network"
    ) {
      return error;
    }
  }
  for (const error of errors) {
    if (
      error instanceof GarminRequestError &&
      error.kind !== "not_found" &&
      error.kind !== "invalid_response"
    ) {
      return error;
    }
  }
  return null;
}

async function fetchGarminDays(
  apiKey: string,
  start: string,
  end: string,
  options: FetchOptions,
): Promise<Map<string, GarminDay>> {
  const days = new Map<string, GarminDay>();
  const ranges = chunkRanges(start, end);
  for (const range of ranges) {
    type Result =
      | { ok: true; value: unknown }
      | { ok: false; error: unknown };
    const settle = (promise: Promise<unknown>): Promise<Result> =>
      promise.then(
        (value) => ({ ok: true as const, value }),
        (error: unknown) => ({ ok: false as const, error }),
      );
    const [summary, sleep, hrv] = await Promise.all([
      settle(
        garminGet("/usersummary-service/v2/dailysummaries", apiKey, {
          ...options,
          query: { startDate: range.start, endDate: range.end },
        }),
      ),
      settle(
        garminGet("/sleep-service/sleep/dailySleepSummariesByDate", apiKey, {
          ...options,
          query: { startDate: range.start, endDate: range.end },
        }),
      ),
      settle(
        garminGet(`/hrv-service/hrv/daily/${range.start}/${range.end}`, apiKey, {
          ...options,
        }),
      ),
    ]);
    const results = [summary, sleep, hrv];
    if (results.every((result) => !result.ok)) {
      throw (
        severeGarminError(
          results.map((result) => (result.ok ? null : result.error)),
        ) ?? new GarminRequestError("upstream")
      );
    }
    const severe = severeGarminError(
      results.map((result) => (result.ok ? null : result.error)),
    );
    // Unauthorized or rate-limited errors must reach the client even when
    // another endpoint returned data, so the person can fix their key.
    if (severe) throw severe;

    if (summary.ok) {
      for (const item of extractList(summary.value)) {
        mergeGarminDay(days, normalizeGarminSummary(item), start, end);
      }
    }
    if (sleep.ok) {
      for (const item of extractList(sleep.value)) {
        mergeGarminDay(days, normalizeGarminSleep(item), start, end);
      }
    }
    if (hrv.ok) {
      for (const item of extractList(hrv.value, "hrvSummaries")) {
        mergeGarminDay(days, normalizeGarminHrv(item), start, end);
      }
    }
  }
  return days;
}

function daysToWellness(days: Iterable<GarminDay>): WellnessDay[] {
  const raw: Record<string, unknown>[] = [];
  for (const day of days) {
    raw.push({
      id: day.date,
      restingHR: day.restingHeartRate,
      hrv: day.hrv,
      sleepSecs: day.sleepSeconds,
      sleepScore: day.sleepScore,
      steps: day.steps,
    });
  }
  return toPublicWellnessList(raw) ?? [];
}

/** Wellness days for charts and the calendar day sheet, from Garmin. */
export async function fetchGarminWellnessRange(
  apiKey: string,
  start: string,
  end: string,
  options: FetchOptions = {},
): Promise<WellnessDay[]> {
  const days = await fetchGarminDays(apiKey, start, end, options);
  return daysToWellness(days.values()).sort((a, b) =>
    a.date.localeCompare(b.date),
  );
}

/** Wellness record for one local day, or null when Garmin has no data. */
export async function fetchGarminWellnessDay(
  apiKey: string,
  date: string,
  options: FetchOptions = {},
): Promise<WellnessDay | null> {
  const days = await fetchGarminDays(apiKey, date, date, options);
  const record = days.get(date);
  if (!record) return null;
  const list = daysToWellness([record]);
  return list[0] ?? null;
}
