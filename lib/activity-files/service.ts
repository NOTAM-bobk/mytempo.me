import { dateKeyFromLocalDate } from "@/lib/date-keys";
import {
  deleteActivityFileRow,
  getActivityFileRow,
  insertPendingActivityFileRow,
  listActivityFileRows,
  listDailyFitnessRows,
} from "@/lib/activity-files/db";
import { recomputeDailyFitness } from "@/lib/activity-files/daily";
import { displayTitleFromFileName } from "@/lib/activity-files/format";
import { extendDailyFitnessRows } from "@/lib/activity-files/fitness";
import { ActivityFileParseError } from "@/lib/activity-files/normalize";
import {
  ActivityStorageError,
  deleteStorageObjects,
  ensureActivityBucket,
  getStorageObject,
  putStorageObject,
} from "@/lib/activity-files/object-storage";
import { formatFromFileName, originalFileContentType } from "@/lib/activity-files/parse";
import {
  decodeStreamsBlob,
  toChartStreams,
} from "@/lib/activity-files/streams";
import type {
  ActivityFileStreamsResponse,
  ActivityFileSummary,
  DailyFitnessRow,
  StoredActivityFile,
} from "@/lib/activity-files/types";
import { sanitizeActivityFileName } from "@/lib/activity-files/upload-rules";

/**
 * Orchestration for the three-layer activity file library.
 *
 * Upload: validate the file name, save the untouched original in object
 * storage, and insert a "pending" summary row. Parsing and stream encoding
 * run later in a background job (see `jobs.ts`), which fills in the summary
 * and marks the file "ready" or "failed".
 *
 * Read: lists and detail pages touch only Postgres. Streams and originals are
 * fetched from object storage only when asked for.
 */

export function summaryFromStoredFile(
  file: StoredActivityFile,
): ActivityFileSummary {
  const {
    rawObjectPath,
    streamsObjectPath,
    submittedTitle,
    processingStartedAt,
    ...summary
  } = file;
  void rawObjectPath;
  void streamsObjectPath;
  void submittedTitle;
  void processingStartedAt;
  return summary;
}

/**
 * Save one uploaded original and insert its pending summary row. This does
 * not parse the file; the caller starts the background job afterwards.
 */
export async function createActivityFileUpload(input: {
  accountId: string;
  fileName: string;
  bytes: Uint8Array;
  /** Optional title from the upload form; overrides the file's own name. */
  title: string | null;
}): Promise<ActivityFileSummary> {
  const fileName = sanitizeActivityFileName(input.fileName);
  const format = formatFromFileName(fileName);
  if (!format) {
    throw new ActivityFileParseError(
      "unsupported_format",
      "Use a FIT, GPX, or TCX file, optionally compressed with .gz.",
    );
  }
  // Gzip files start with the magic bytes 1f 8b. Format sniffing and the
  // gzip integrity check happen in the background job.
  const gzip = input.bytes.byteLength >= 2 && input.bytes[0] === 0x1f && input.bytes[1] === 0x8b;

  const fileId = crypto.randomUUID();
  const extension = `${format}${gzip ? ".gz" : ""}`;
  const rawObjectPath = `${input.accountId}/${fileId}/original.${extension}`;
  const streamsObjectPath = `${input.accountId}/${fileId}/streams.json.gz`;
  const createdAt = new Date().toISOString();

  const file: StoredActivityFile = {
    id: fileId,
    status: "pending",
    title: input.title ?? displayTitleFromFileName(fileName),
    submittedTitle: input.title,
    sport: null,
    format,
    fileName,
    fileSizeBytes: input.bytes.byteLength,
    gzip,
    startedAt: null,
    startedAtLocal: null,
    durationSeconds: null,
    movingTimeSeconds: null,
    distanceMeters: null,
    averageHeartRate: null,
    maxHeartRate: null,
    averagePowerWatts: null,
    maxPowerWatts: null,
    averageSpeedMps: null,
    elevationGainMeters: null,
    calories: null,
    trainingLoad: null,
    trainingLoadSource: null,
    sampleCount: null,
    streamBytes: null,
    createdAt,
    errorMessage: null,
    processingStartedAt: null,
    rawObjectPath,
    streamsObjectPath,
  };

  await ensureActivityBucket();
  await putStorageObject({
    path: rawObjectPath,
    bytes: input.bytes,
    contentType: originalFileContentType(format, gzip),
  });
  try {
    await insertPendingActivityFileRow(input.accountId, file);
  } catch (error) {
    await deleteStorageObjects([rawObjectPath]);
    throw error;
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
  if (row.status !== "ready") {
    throw new ActivityStorageError(
      409,
      "file_not_ready",
      row.status === "failed"
        ? "This file could not be processed, so it has no chart data."
        : "This activity file is still processing. Try again when it is ready.",
    );
  }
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
