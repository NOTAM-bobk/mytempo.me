import { isValidDateKey } from "@/lib/date-keys";
import type { FitnessLoadInput } from "@/lib/activity-files/fitness";
import {
  ACTIVITY_FILE_FORMATS,
  type ActivityFileFormat,
  type DailyFitnessRow,
  type StoredActivityFile,
} from "@/lib/activity-files/types";

/**
 * Supabase Postgres tables for activity file summaries and daily fitness
 * scores (server-only).
 *
 * Tables are reached through the PostgREST API with the server service role
 * key. Row Level Security is on with no public policies, so the browser can
 * never read these rows directly. See
 * supabase/migrations/20261226000000_activity_files.sql.
 */

const REQUEST_TIMEOUT_MS = 10_000;

export class ActivityStoreError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ActivityStoreError";
  }
}

const NOT_CONFIGURED_MESSAGE =
  "Activity file storage is not set up on this deployment. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, then redeploy.";
const NOT_READY_MESSAGE =
  "Activity file tables are not ready. Run supabase/migrations/20261226000000_activity_files.sql, then try again.";

type StoreConfig = { url: string; key: string };

function storeConfig(): StoreConfig | null {
  const rawUrl = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!rawUrl || !key) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  } catch {
    return null;
  }
  return { url: rawUrl.replace(/\/+$/, ""), key };
}

export function isActivityStoreConfigured(): boolean {
  return storeConfig() !== null;
}

type RestOptions = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  query?: Record<string, string | undefined>;
  body?: unknown;
  prefer?: string;
};

async function rest<T>(path: string, options: RestOptions = {}): Promise<T> {
  const config = storeConfig();
  if (!config) {
    throw new ActivityStoreError(503, "storage_not_configured", NOT_CONFIGURED_MESSAGE);
  }
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(options.query ?? {})) {
    if (value !== undefined) params.set(key, value);
  }
  const query = params.toString();
  const url = `${config.url}/rest/v1/${path}${query ? `?${query}` : ""}`;
  const headers: Record<string, string> = {
    apikey: config.key,
    Authorization: `Bearer ${config.key}`,
    Accept: "application/json",
  };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (options.prefer) headers.Prefer = options.prefer;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: "no-store",
      signal: controller.signal,
    });
  } catch {
    throw new ActivityStoreError(
      502,
      "activity_store_unreachable",
      "Activity storage could not be reached. Try again.",
    );
  } finally {
    clearTimeout(timer);
  }

  const text = await response.text().catch(() => "");
  if (!response.ok) {
    if (
      response.status === 404 ||
      /PGRST205|42P01|does not exist/i.test(text)
    ) {
      throw new ActivityStoreError(503, "activity_store_not_ready", NOT_READY_MESSAGE);
    }
    if (response.status === 401 || response.status === 403) {
      throw new ActivityStoreError(
        503,
        "activity_store_not_ready",
        "Activity storage rejected the server key. Check the database settings.",
      );
    }
    if (response.status === 409) {
      throw new ActivityStoreError(
        409,
        "conflict",
        "That change conflicted with another update. Try again.",
      );
    }
    throw new ActivityStoreError(
      502,
      "activity_store_error",
      "Activity storage returned an error. Try again.",
    );
  }
  if (!text) return null as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new ActivityStoreError(
      502,
      "activity_store_error",
      "Activity storage returned an unreadable answer. Try again.",
    );
  }
}

/* -------------------------------------------------------------------------- */
/* Activity files                                                             */
/* -------------------------------------------------------------------------- */

type ActivityFileRow = {
  id?: unknown;
  title?: unknown;
  sport?: unknown;
  file_format?: unknown;
  file_name?: unknown;
  file_size?: unknown;
  gzip?: unknown;
  started_at?: unknown;
  started_at_local?: unknown;
  duration_seconds?: unknown;
  moving_time_seconds?: unknown;
  distance_meters?: unknown;
  average_heart_rate?: unknown;
  max_heart_rate?: unknown;
  average_power_watts?: unknown;
  max_power_watts?: unknown;
  average_speed_mps?: unknown;
  elevation_gain_meters?: unknown;
  calories?: unknown;
  training_load?: unknown;
  training_load_source?: unknown;
  sample_count?: unknown;
  stream_bytes?: unknown;
  raw_object_path?: unknown;
  streams_object_path?: unknown;
  created_at?: unknown;
};

const FILE_COLUMNS = [
  "id",
  "title",
  "sport",
  "file_format",
  "file_name",
  "file_size",
  "gzip",
  "started_at",
  "started_at_local",
  "duration_seconds",
  "moving_time_seconds",
  "distance_meters",
  "average_heart_rate",
  "max_heart_rate",
  "average_power_watts",
  "max_power_watts",
  "average_speed_mps",
  "elevation_gain_meters",
  "calories",
  "training_load",
  "training_load_source",
  "sample_count",
  "stream_bytes",
  "raw_object_path",
  "streams_object_path",
  "created_at",
].join(",");

function text(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed.slice(0, maxLength) : null;
}

function numberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function toStoredFile(row: ActivityFileRow | null | undefined): StoredActivityFile | null {
  if (!row) return null;
  const id = text(row.id, 64);
  const title = text(row.title, 160);
  const sport = text(row.sport, 40);
  const format = ACTIVITY_FILE_FORMATS.includes(row.file_format as ActivityFileFormat)
    ? (row.file_format as ActivityFileFormat)
    : null;
  const fileName = text(row.file_name, 160);
  const startedAt = text(row.started_at, 40);
  const startedAtLocal = text(row.started_at_local, 32);
  const rawObjectPath = text(row.raw_object_path, 300);
  const streamsObjectPath = text(row.streams_object_path, 300);
  const duration = numberOrNull(row.duration_seconds);
  const moving = numberOrNull(row.moving_time_seconds);
  const sampleCount = numberOrNull(row.sample_count);
  const streamBytes = numberOrNull(row.stream_bytes);
  const fileSize = numberOrNull(row.file_size);
  if (
    !id ||
    !title ||
    !sport ||
    !format ||
    !fileName ||
    !startedAt ||
    !startedAtLocal ||
    !rawObjectPath ||
    !streamsObjectPath ||
    duration === null ||
    moving === null ||
    sampleCount === null ||
    streamBytes === null ||
    fileSize === null
  ) {
    return null;
  }
  const sourceRaw = row.training_load_source;
  const trainingLoadSource =
    sourceRaw === "device" || sourceRaw === "heart_rate" || sourceRaw === "power"
      ? sourceRaw
      : null;
  return {
    id,
    title,
    sport,
    format,
    fileName,
    fileSizeBytes: Math.round(fileSize),
    gzip: row.gzip === true,
    startedAt,
    startedAtLocal,
    durationSeconds: Math.round(duration),
    movingTimeSeconds: Math.round(moving),
    distanceMeters: numberOrNull(row.distance_meters),
    averageHeartRate: numberOrNull(row.average_heart_rate),
    maxHeartRate: numberOrNull(row.max_heart_rate),
    averagePowerWatts: numberOrNull(row.average_power_watts),
    maxPowerWatts: numberOrNull(row.max_power_watts),
    averageSpeedMps: numberOrNull(row.average_speed_mps),
    elevationGainMeters: numberOrNull(row.elevation_gain_meters),
    calories: numberOrNull(row.calories),
    trainingLoad: numberOrNull(row.training_load),
    trainingLoadSource,
    sampleCount: Math.round(sampleCount),
    streamBytes: Math.round(streamBytes),
    createdAt: text(row.created_at, 40) ?? new Date(0).toISOString(),
    rawObjectPath,
    streamsObjectPath,
  };
}

/** Insert one summary row. Object paths stay in the database only. */
export async function insertActivityFileRow(
  accountId: string,
  file: StoredActivityFile,
): Promise<void> {
  await rest<null>("mytempo_activity_files", {
    method: "POST",
    prefer: "return=minimal",
    body: {
      id: file.id,
      account_id: accountId,
      title: file.title,
      sport: file.sport,
      file_format: file.format,
      file_name: file.fileName,
      file_size: file.fileSizeBytes,
      gzip: file.gzip,
      started_at: file.startedAt,
      started_at_local: file.startedAtLocal,
      duration_seconds: file.durationSeconds,
      moving_time_seconds: file.movingTimeSeconds,
      distance_meters: file.distanceMeters,
      average_heart_rate: file.averageHeartRate,
      max_heart_rate: file.maxHeartRate,
      average_power_watts: file.averagePowerWatts,
      max_power_watts: file.maxPowerWatts,
      average_speed_mps: file.averageSpeedMps,
      elevation_gain_meters: file.elevationGainMeters,
      calories: file.calories,
      training_load: file.trainingLoad,
      training_load_source: file.trainingLoadSource,
      sample_count: file.sampleCount,
      stream_bytes: file.streamBytes,
      raw_object_path: file.rawObjectPath,
      streams_object_path: file.streamsObjectPath,
    },
  });
}

/** Newest-first summaries for one account. Reads no stream data. */
export async function listActivityFileRows(
  accountId: string,
  limit = 200,
): Promise<StoredActivityFile[]> {
  const rows = await rest<ActivityFileRow[]>("mytempo_activity_files", {
    query: {
      select: FILE_COLUMNS,
      account_id: `eq.${accountId}`,
      order: "started_at.desc",
      limit: String(Math.min(Math.max(limit, 1), 500)),
    },
  });
  const files: StoredActivityFile[] = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    const file = toStoredFile(row);
    if (file) files.push(file);
  }
  return files;
}

export async function getActivityFileRow(
  accountId: string,
  fileId: string,
): Promise<StoredActivityFile | null> {
  const rows = await rest<ActivityFileRow[]>("mytempo_activity_files", {
    query: {
      select: FILE_COLUMNS,
      account_id: `eq.${accountId}`,
      id: `eq.${fileId}`,
      limit: "1",
    },
  });
  return toStoredFile(Array.isArray(rows) ? rows[0] : null);
}

/** Delete one summary row. Returns false when no row matched. */
export async function deleteActivityFileRow(
  accountId: string,
  fileId: string,
): Promise<boolean> {
  const rows = await rest<ActivityFileRow[]>("mytempo_activity_files", {
    method: "DELETE",
    query: {
      select: "id",
      account_id: `eq.${accountId}`,
      id: `eq.${fileId}`,
    },
    prefer: "return=representation",
  });
  return Array.isArray(rows) && rows.length > 0;
}

/** Per-file training loads used to rebuild daily fitness scores. */
export async function listActivityLoads(
  accountId: string,
): Promise<FitnessLoadInput[]> {
  const rows = await rest<
    { started_at_local?: unknown; training_load?: unknown }[]
  >("mytempo_activity_files", {
    query: {
      select: "started_at_local,training_load",
      account_id: `eq.${accountId}`,
      training_load: "not.is.null",
      order: "started_at.asc",
      limit: "5000",
    },
  });
  const loads: FitnessLoadInput[] = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    const local = text(row.started_at_local, 32);
    const load = numberOrNull(row.training_load);
    const day = local?.slice(0, 10);
    if (!day || !isValidDateKey(day) || load === null || load <= 0) continue;
    loads.push({ day, load });
  }
  return loads;
}

/* -------------------------------------------------------------------------- */
/* Daily fitness scores                                                       */
/* -------------------------------------------------------------------------- */

type DailyFitnessDbRow = {
  day?: unknown;
  training_load?: unknown;
  fitness?: unknown;
  fatigue?: unknown;
  form?: unknown;
};

/** Replace all stored daily fitness rows for one account. */
export async function replaceDailyFitnessRows(
  accountId: string,
  rows: readonly DailyFitnessRow[],
): Promise<void> {
  await rest<null>("mytempo_activity_daily", {
    method: "DELETE",
    query: { account_id: `eq.${accountId}` },
    prefer: "return=minimal",
  });
  const now = new Date().toISOString();
  const chunkSize = 400;
  for (let start = 0; start < rows.length; start += chunkSize) {
    const chunk = rows.slice(start, start + chunkSize).map((row) => ({
      account_id: accountId,
      day: row.day,
      training_load: row.trainingLoad,
      fitness: row.fitness,
      fatigue: row.fatigue,
      form: row.form,
      updated_at: now,
    }));
    await rest<null>("mytempo_activity_daily", {
      method: "POST",
      prefer: "return=minimal",
      body: chunk,
    });
  }
}

/** Latest daily rows in ascending day order. */
export async function listDailyFitnessRows(
  accountId: string,
  limit = 1_000,
): Promise<DailyFitnessRow[]> {
  const rows = await rest<DailyFitnessDbRow[]>("mytempo_activity_daily", {
    query: {
      select: "day,training_load,fitness,fatigue,form",
      account_id: `eq.${accountId}`,
      order: "day.desc",
      limit: String(Math.min(Math.max(limit, 1), 4_000)),
    },
  });
  const result: DailyFitnessRow[] = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    const day = typeof row.day === "string" ? row.day.slice(0, 10) : null;
    const trainingLoad = numberOrNull(row.training_load);
    const fitness = numberOrNull(row.fitness);
    const fatigue = numberOrNull(row.fatigue);
    const form = numberOrNull(row.form);
    if (
      !day ||
      !isValidDateKey(day) ||
      trainingLoad === null ||
      fitness === null ||
      fatigue === null ||
      form === null
    ) {
      continue;
    }
    result.push({ day, trainingLoad, fitness, fatigue, form });
  }
  return result.reverse();
}

