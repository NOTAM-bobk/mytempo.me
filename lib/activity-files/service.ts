import { dateKeyFromLocalDate } from "@/lib/date-keys";
import {
  deleteActivityFileRow,
  getActivityFileRow,
  insertActivityFileRow,
  listActivityFileRows,
  listActivityLoads,
  listDailyFitnessRows,
  replaceDailyFitnessRows,
} from "@/lib/activity-files/db";
import {
  computeDailyFitness,
  extendDailyFitnessRows,
} from "@/lib/activity-files/fitness";
import {
  deleteStorageObjects,
  ensureActivityBucket,
  getStorageObject,
  putStorageObject,
} from "@/lib/activity-files/object-storage";
import {
  originalFileContentType,
  parseActivityFile,
} from "@/lib/activity-files/parse";
import { encodeStreamsBlob, toChartStreams, decodeStreamsBlob } from "@/lib/activity-files/streams";
import {
  ACTIVITY_FILE_STREAMS_VERSION,
  type ActivityFileStreamsResponse,
  type ActivityFileSummary,
  type DailyFitnessRow,
  type StoredActivityFile,
} from "@/lib/activity-files/types";
import { sanitizeActivityFileName } from "@/lib/activity-files/upload-rules";
import { ActivityStorageError } from "@/lib/activity-files/object-storage";

/**
 * Orchestration for the three-layer activity file library.
 *
 * Upload: parse the file once, save the untouched original in object storage,
 * save the gzip stream blob in object storage, write the summary to Postgres,
 * then refresh daily fitness scores.
 *
 * Read: lists and detail pages touch only Postgres. Streams and originals are
 * fetched from object storage only when asked for.
 */

export function summaryFromStoredFile(
  file: StoredActivityFile,
): ActivityFileSummary {
  const { rawObjectPath, streamsObjectPath, ...summary } = file;
  void rawObjectPath;
  void streamsObjectPath;
  return summary;
}

/** Rebuild and store daily fitness scores from the stored per-file loads. */
export async function recomputeDailyFitness(accountId: string): Promise<void> {
  const loads = await listActivityLoads(accountId);
  const todayKey = dateKeyFromLocalDate(new Date());
  const rows = computeDailyFitness(loads, todayKey);
  await replaceDailyFitnessRows(accountId, rows);
}

/** Parse, store, and summarize one uploaded activity file. */
export async function storeActivityFile(input: {
  accountId: string;
  fileName: string;
  bytes: Uint8Array;
  /** Optional title from the upload form; overrides the file's own name. */
  title: string | null;
}): Promise<ActivityFileSummary> {
  const fileName = sanitizeActivityFileName(input.fileName);
  const parsed = await parseActivityFile({
    bytes: input.bytes,
    fileName: input.fileName,
  });

  const fileId = crypto.randomUUID();
  const extension = `${parsed.format}${parsed.compressed ? ".gz" : ""}`;
  const rawObjectPath = `${input.accountId}/${fileId}/original.${extension}`;
  const streamsObjectPath = `${input.accountId}/${fileId}/streams.json.gz`;

  const streamsBlob = await encodeStreamsBlob({
    version: ACTIVITY_FILE_STREAMS_VERSION,
    originalLength: parsed.streams.time.length,
    streams: parsed.streams,
  });

  await ensureActivityBucket();
  await putStorageObject({
    path: rawObjectPath,
    bytes: input.bytes,
    contentType: originalFileContentType(parsed.format, parsed.compressed),
  });
  try {
    await putStorageObject({
      path: streamsObjectPath,
      bytes: streamsBlob,
      contentType: "application/gzip",
    });
  } catch (error) {
    await deleteStorageObjects([rawObjectPath]);
    throw error;
  }

  const file: StoredActivityFile = {
    id: fileId,
    title: input.title ?? parsed.title,
    sport: parsed.sport,
    format: parsed.format,
    fileName,
    fileSizeBytes: input.bytes.byteLength,
    gzip: parsed.compressed,
    startedAt: parsed.startedAt,
    startedAtLocal: parsed.startedAtLocal,
    durationSeconds: parsed.durationSeconds,
    movingTimeSeconds: parsed.movingTimeSeconds,
    distanceMeters: parsed.distanceMeters,
    averageHeartRate: parsed.averageHeartRate,
    maxHeartRate: parsed.maxHeartRate,
    averagePowerWatts: parsed.averagePowerWatts,
    maxPowerWatts: parsed.maxPowerWatts,
    averageSpeedMps: parsed.averageSpeedMps,
    elevationGainMeters: parsed.elevationGainMeters,
    calories: parsed.calories,
    trainingLoad: parsed.trainingLoad,
    trainingLoadSource: parsed.trainingLoadSource,
    sampleCount: parsed.sampleCount,
    streamBytes: streamsBlob.byteLength,
    createdAt: new Date().toISOString(),
    rawObjectPath,
    streamsObjectPath,
  };

  try {
    await insertActivityFileRow(input.accountId, file);
  } catch (error) {
    await deleteStorageObjects([rawObjectPath, streamsObjectPath]);
    throw error;
  }

  // Daily scores are derived data. If this refresh fails, the upload still
  // succeeded and the next upload or delete rebuilds the series.
  try {
    await recomputeDailyFitness(input.accountId);
  } catch {
    // Ignore: the summary row and both objects are already saved.
  }

  return summaryFromStoredFile(file);
}

/** Summaries and daily fitness scores for the library page. */
export async function loadActivityFileLibrary(accountId: string): Promise<{
  files: ActivityFileSummary[];
  daily: DailyFitnessRow[];
}> {
  const [rows, storedDaily] = await Promise.all([
    listActivityFileRows(accountId),
    listDailyFitnessRows(accountId),
  ]);
  // Stored rows end at the last upload day. Continue the decay to today in
  // memory so rest days show up without a write on every page view.
  const todayKey = dateKeyFromLocalDate(new Date());
  return {
    files: rows.map(summaryFromStoredFile),
    daily: extendDailyFitnessRows(storedDaily, todayKey),
  };
}

/** One summary for the detail page, or null when it is not this account's. */
export async function getActivityFileSummary(
  accountId: string,
  fileId: string,
): Promise<ActivityFileSummary | null> {
  const row = await getActivityFileRow(accountId, fileId);
  return row ? summaryFromStoredFile(row) : null;
}

function missingObject(message: string): ActivityStorageError {
  return new ActivityStorageError(502, "storage_error", message);
}

/**
 * Fetch the compressed stream blob from object storage, decode it, and thin
 * it to chart-ready points. This is the only read that touches stream data.
 */
export async function getActivityFileStreams(
  accountId: string,
  fileId: string,
): Promise<ActivityFileStreamsResponse | null> {
  const row = await getActivityFileRow(accountId, fileId);
  if (!row) return null;
  const blob = await getStorageObject(row.streamsObjectPath);
  if (!blob) {
    throw missingObject(
      "The stream data for this file is missing from object storage. Upload the file again.",
    );
  }
  let payload;
  try {
    payload = await decodeStreamsBlob(blob);
  } catch {
    // A stored blob that cannot be decoded is a storage problem, not a bad
    // upload from this request.
    throw new ActivityStorageError(
      502,
      "storage_error",
      "The stored stream data for this file could not be read. Upload the file again.",
    );
  }
  return {
    streams: toChartStreams(payload),
    originalLength: payload.streams.time.length,
    encoding: "gzip+json",
    bytes: blob.byteLength,
  };
}

/** Fetch the untouched original file from object storage. */
export async function getActivityFileOriginal(
  accountId: string,
  fileId: string,
): Promise<{
  bytes: Uint8Array;
  fileName: string;
  format: StoredActivityFile["format"];
  gzip: boolean;
  contentType: string;
} | null> {
  const row = await getActivityFileRow(accountId, fileId);
  if (!row) return null;
  const bytes = await getStorageObject(row.rawObjectPath);
  if (!bytes) {
    throw missingObject(
      "The original file is missing from object storage. Upload the file again.",
    );
  }
  return {
    bytes,
    fileName: row.fileName,
    format: row.format,
    gzip: row.gzip,
    contentType: originalFileContentType(row.format, row.gzip),
  };
}

/** Delete one file: database row first, then both stored objects. */
export async function deleteActivityFile(
  accountId: string,
  fileId: string,
): Promise<boolean> {
  const row = await getActivityFileRow(accountId, fileId);
  if (!row) return false;
  const deleted = await deleteActivityFileRow(accountId, fileId);
  if (!deleted) return false;
  await deleteStorageObjects([row.rawObjectPath, row.streamsObjectPath]);
  try {
    await recomputeDailyFitness(accountId);
  } catch {
    // Daily scores catch up on the next upload or delete.
  }
  return true;
}
