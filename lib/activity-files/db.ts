import { isValidDateKey } from "@/lib/date-keys";
import { displayTitleFromFileName } from "@/lib/activity-files/format";
import type { FitnessLoadInput } from "@/lib/activity-files/fitness";
import {
  ACTIVITY_FILE_FORMATS,
  type ActivityFileFormat,
  type ActivityFileStatus,
  type DailyFitnessRow,
  type ParsedActivityFileFields,
  type StoredActivityFile,
} from "@/lib/activity-files/types";

/**
 * Supabase Postgres tables for activity file summaries and daily fitness
 * scores (server-only).
 *
 * Tables are reached through the PostgREST API with the server service role
 * key. Row Level Security is on with no public policies, so the browser can
 * never read these rows directly. See
 * supabase/migrations/20261226000000_activity_files.sql and
 * supabase/migrations/20261227000000_activity_file_jobs.sql.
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
  "Activity file tables are not ready. Run supabase/migrations/20261226000000_activity_files.sql and supabase/migrations/20261227000000_activity_file_jobs.sql, then try again.";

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

export type ActivityFileJobMode = "pending" | "retry" | "stale";

type ActivityFileRow = {
  id?: unknown;
  status?: unknown;
  error_message?: unknown;
  processing_started_at?: unknown;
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
  "status",
  "error_message",
  "processing_started_at",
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

function statusFromRow(value: unknown): ActivityFileStatus {
  return value === "pending" || value === "processing" || value === "failed"
    ? value
    : "ready";
}

function toStoredFile(row: ActivityFileRow | null | undefined): StoredActivityFile | null {
  if (!row) return null;
  const id = text(row.id, 64);
  const format = ACTIVITY_FILE_FORMATS.includes(row.file_format as ActivityFileFormat)
    ? (row.file_format as ActivityFileFormat)
    : null;
  const fileName = text(row.file_name, 160);
  const rawObjectPath = text(row.raw_object_path, 300);
  const streamsObjectPath = text(row.streams_object_path, 300);
  const fileSize = numberOrNull(row.file_size);
  if (
    !id ||
    !format ||
    !fileName ||
    !rawObjectPath ||
    !streamsObjectPath ||
    fileSize === null
  ) {
    return null;
  }
  const submittedTitle = text(row.title, 160);
  const sourceRaw = row.training_load_source;
  const trainingLoadSource =
    sourceRaw === "device" || sourceRaw === "heart_rate" || sourceRaw === "power"
      ? sourceRaw
      : null;
  const duration = numberOrNull(row.duration_seconds);
  const moving = numberOrNull(row.moving_time_seconds);
  const sampleCount = numberOrNull(row.sample_count);
  const streamBytes = numberOrNull(row.stream_bytes);
  return {
    id,
    status: statusFromRow(row.status),
    title: submittedTitle ?? displayTitleFromFileName(fileName),
    submittedTitle,
    sport: text(row.sport, 40),
    format,
    fileName,
    fileSizeBytes: Math.round(fileSize),
    gzip: row.gzip === true,
    startedAt: text(row.started_at, 40),
    startedAtLocal: text(row.started_at_local, 32),
    durationSeconds: duration === null ? null : Math.round(duration),
    movingTimeSeconds: moving === null ? null : Math.round(moving),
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
    sampleCount: sampleCount === null ? null : Math.round(sampleCount),
    streamBytes: streamBytes === null ? null : Math.round(streamBytes),
    createdAt: text(row.created_at, 40) ?? new Date(0).toISOString(),
    errorMessage: text(row.error_message, 300),
    processingStartedAt: text(row.processing_started_at, 40),
    rawObjectPath,
    streamsObjectPath,
  };
}

/**
 * Insert one pending upload row. Parsed workout columns stay null until the
 * background job finishes. Object paths stay in the database only.
 */
export async function insertPendingActivityFileRow(
  accountId: string,
  file: StoredActivityFile,
): Promise<void> {
  await rest<null>("mytempo_activity_files", {
    method: "POST",
    prefer: "return=minimal",
    body: {
      id: file.id,
      account_id: accountId,
      status: "pending",
      title: file.submittedTitle,
      file_format: file.format,
      file_name: file.fileName,
      file_size: file.fileSizeBytes,
      gzip: file.gzip,
      raw_object_path: file.rawObjectPath,
      streams_object_path: file.streamsObjectPath,
      created_at: file.createdAt,
      updated_at: file.createdAt,
    },
  });
}

/** Claim one job by switching its status to "processing". */
export async function claimActivityFileJob(input: {
  accountId: string;
  fileId: string;
  mode: ActivityFileJobMode;
  staleBefore?: string;
}): Promise<StoredActivityFile | null> {
  const now = new Date().toISOString();
  const query: Record<string, string | undefined> = {
    select: FILE_COLUMNS,
    account_id: `eq.${input.accountId}`,
    id: `eq.${input.fileId}`,
  };
  if (input.mode === "pending") {
    query.status = "eq.pending";
  } else if (input.mode === "retry") {
    query.status = "in.(pending,failed)";
  } else {
    query.status = "eq.processing";
    query.processing_started_at = `lt.${input.staleBefore ?? now}`;
  }
  const rows = await rest<ActivityFileRow[]>("mytempo_activity_files", {
    method: "PATCH",
    query,
    prefer: "return=representation",
    body: {
      status: "processing",
      processing_started_at: now,
      error_message: null,
      updated_at: now,
    },
  });
  return toStoredFile(Array.isArray(rows) ? rows[0] : null);
}

/**
 * Save parsed results and mark the file ready. Null when the row is gone or
 * another worker owns the current run (fenced by processing_started_at).
 */
export async function completeActivityFileJob(
  accountId: string,
  fileId: string,
  expectedProcessingStartedAt: string | null,
  fields: ParsedActivityFileFields,
): Promise<StoredActivityFile | null> {
  const now = new Date().toISOString();
  const rows = await rest<ActivityFileRow[]>("mytempo_activity_files", {
    method: "PATCH",
    query: {
      select: FILE_COLUMNS,
      account_id: `eq.${accountId}`,
      id: `eq.${fileId}`,
      status: "eq.processing",
      ...(expectedProcessingStartedAt
        ? { processing_started_at: `eq.${expectedProcessingStartedAt}` }
        : {}),
    },
    prefer: "return=representation",
    body: {
      status: "ready",
      error_message: null,
      processing_started_at: null,
      updated_at: now,
      title: fields.title,
      sport: fields.sport,
      file_format: fields.format,
      gzip: fields.gzip,
      started_at: fields.startedAt,
      started_at_local: fields.startedAtLocal,
      duration_seconds: fields.durationSeconds,
      moving_time_seconds: fields.movingTimeSeconds,
      distance_meters: fields.distanceMeters,
      average_heart_rate: fields.averageHeartRate,
      max_heart_rate: fields.maxHeartRate,
      average_power_watts: fields.averagePowerWatts,
      max_power_watts: fields.maxPowerWatts,
      average_speed_mps: fields.averageSpeedMps,
      elevation_gain_meters: fields.elevationGainMeters,
      calories: fields.calories,
      training_load: fields.trainingLoad,
      training_load_source: fields.trainingLoadSource,
      sample_count: fields.sampleCount,
      stream_bytes: fields.streamBytes,
    },
  });
  return toStoredFile(Array.isArray(rows) ? rows[0] : null);
}

/** Mark a claimed job failed with a short user-facing reason. */
export async function failActivityFileJob(
  accountId: string,
  fileId: string,
  expectedProcessingStartedAt: string | null,
  message: string,
): Promise<void> {
  const now = new Date().toISOString();
  await rest<null>("mytempo_activity_files", {
    method: "PATCH",
    query: {
      account_id: `eq.${accountId}`,
      id: `eq.${fileId}`,
      status: "eq.processing",
      ...(expectedProcessingStartedAt
        ? { processing_started_at: `eq.${expectedProcessingStartedAt}` }
        : {}),
    },
    prefer: "return=minimal",
    body: {
      status: "failed",
      error_message: message.slice(0, 300),
      processing_started_at: null,
      updated_at: now,
    },
  });
}

export type ActivityFileJobCandidate = { accountId: string; fileId: string };

function toJobCandidates(rows: unknown): ActivityFileJobCandidate[] {
  if (!Array.isArray(rows)) return [];
  const result: ActivityFileJobCandidate[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const record = row as { id?: unknown; account_id?: unknown };
    const fileId = text(record.id, 64);
    const accountId = text(record.account_id, 64);
    if (fileId && accountId) result.push({ accountId, fileId });
  }
  return result;
}

/** Oldest pending jobs waiting for a worker. */
export async function listPendingActivityFileJobs(
  limit = 20,
): Promise<ActivityFileJobCandidate[]> {
  const rows = await rest<unknown>("mytempo_activity_files", {
    query: {
      select: "id,account_id",
      status: "eq.pending",
      order: "created_at.asc",
      limit: String(Math.min(Math.max(limit, 1), 100)),
    },
  });
  return toJobCandidates(rows);
}

/** Processing jobs whose worker did not finish before the stale cutoff. */
export async function listStaleActivityFileJobs(
  staleBefore: string,
  limit = 20,
): Promise<ActivityFileJobCandidate[]> {
  const rows = await rest<unknown>("mytempo_activity_files", {
    query: {
      select: "id,account_id",
      status: "eq.processing",
      processing_started_at: `lt.${staleBefore}`,
      order: "processing_started_at.asc",
      limit: String(Math.min(Math.max(limit, 1), 100)),
    },
  });
  return toJobCandidates(rows);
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
      order: "started_at.desc,created_at.desc",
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

/**
 * Store daily fitness rows for one account. Rows are upserted by
 * (account_id, day) so two jobs finishing at the same time do not collide,
 * then days before the first kept day are removed.
 */
export async function replaceDailyFitnessRows(
  accountId: string,
  rows: readonly DailyFitnessRow[],
): Promise<void> {
  if (rows.length === 0) {
    await rest<null>("mytempo_activity_daily", {
      method: "DELETE",
      query: { account_id: `eq.${accountId}` },
      prefer: "return=minimal",
    });
    return;
  }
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
      prefer: "resolution=merge-duplicates,return=minimal",
      body: chunk,
    });
  }
  const firstDay = rows.reduce(
    (earliest, row) => (row.day < earliest ? row.day : earliest),
    rows[0]!.day,
  );
  await rest<null>("mytempo_activity_daily", {
    method: "DELETE",
    query: { account_id: `eq.${accountId}`, day: `lt.${firstDay}` },
    prefer: "return=minimal",
  });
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

