import { after } from "next/server";
import {
  claimActivityFileJob,
  completeActivityFileJob,
  failActivityFileJob,
  getActivityFileRow,
  type ActivityFileJobMode,
} from "@/lib/activity-files/db";
import { recomputeDailyFitness } from "@/lib/activity-files/daily";
import { ActivityFileParseError } from "@/lib/activity-files/normalize";
import {
  ActivityStorageError,
  deleteStorageObjects,
  getStorageObject,
  putStorageObject,
} from "@/lib/activity-files/object-storage";
import { parseActivityFile } from "@/lib/activity-files/parse";
import { summaryFromStoredFile } from "@/lib/activity-files/service";
import { encodeStreamsBlob, toChartStreams } from "@/lib/activity-files/streams";
import {
  ACTIVITY_FILE_STREAMS_VERSION,
  type StoredActivityFile,
} from "@/lib/activity-files/types";
import { applySavedMetricsToActivityFile } from "@/lib/activity-metrics/run";

/**
 * Background jobs for uploaded activity files.
 *
 * The upload request only stores the original file and inserts a "pending"
 * row. A job then reads the original from object storage, parses it, encodes
 * the compressed stream blob, and marks the row "ready" or "failed". Jobs
 * start right after the upload response with Next.js `after()`, which runs
 * on Vercel and Cloudflare Workers. The cron worker claims pending rows and
 * stalled "processing" rows that lost their worker.
 */

/** Processing jobs older than this are treated as stalled and may be reclaimed. */
export const ACTIVITY_FILE_STALE_JOB_MS = 5 * 60_000;

const GENERIC_JOB_ERROR = "The file could not be processed. Try again.";
const MISSING_ORIGINAL_MESSAGE =
  "The original file is missing from object storage. Upload the file again.";

/** Outcome of one job run. "skipped" means the row was deleted or not claimable. */
export type ActivityFileJobOutcome = "ready" | "failed" | "skipped";

function jobErrorMessage(error: unknown): string {
  if (error instanceof ActivityFileParseError) return error.message;
  if (error instanceof ActivityStorageError) return error.message;
  return GENERIC_JOB_ERROR;
}

/**
 * Run one claimed job: read the original, parse it, write the stream blob,
 * then update the row. Failures are stored on the row so the UI can show the
 * reason and offer a retry. The original file is kept after a failure.
 */
export async function runClaimedActivityFileJob(
  accountId: string,
  claimed: StoredActivityFile,
): Promise<ActivityFileJobOutcome> {
  let streamsWritten = false;
  try {
    const bytes = await getStorageObject(claimed.rawObjectPath);
    if (!bytes) {
      await failActivityFileJob(
        accountId,
        claimed.id,
        claimed.processingStartedAt,
        MISSING_ORIGINAL_MESSAGE,
      );
      return "failed";
    }

    const parsed = await parseActivityFile({
      bytes,
      fileName: claimed.fileName,
    });
    const streamsBlob = await encodeStreamsBlob({
      version: ACTIVITY_FILE_STREAMS_VERSION,
      originalLength: parsed.streams.time.length,
      streams: parsed.streams,
    });
    await putStorageObject({
      path: claimed.streamsObjectPath,
      bytes: streamsBlob,
      contentType: "application/gzip",
    });
    streamsWritten = true;

    const updated = await completeActivityFileJob(
      accountId,
      claimed.id,
      claimed.processingStartedAt,
      {
      title: claimed.submittedTitle ?? parsed.title,
      sport: parsed.sport,
      format: parsed.format,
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
      },
    );
    if (!updated) {
      // Either the file was deleted while the job ran, or a newer worker
      // owns the run now. Delete the blob only when the row is really gone.
      streamsWritten = false;
      try {
        const current = await getActivityFileRow(accountId, claimed.id);
        if (!current) await deleteStorageObjects([claimed.streamsObjectPath]);
      } catch {
        // Could not check; a leftover blob is harmless and gets overwritten.
      }
      return "skipped";
    }
    streamsWritten = false;

    // New activities get the account's saved custom metrics automatically.
    // A metric failure never fails the upload job; results can still be run
    // on demand from the activity page.
    try {
      await applySavedMetricsToActivityFile({
        accountId,
        fileId: claimed.id,
        summary: summaryFromStoredFile(updated),
        streams: toChartStreams({
          version: ACTIVITY_FILE_STREAMS_VERSION,
          originalLength: parsed.streams.time.length,
          streams: parsed.streams,
        }),
      });
    } catch {
      // Saved metrics catch up when the file is opened or run by hand.
    }

    try {
      await recomputeDailyFitness(accountId);
    } catch {
      // Derived data: the next upload or delete rebuilds the daily series.
    }
    return "ready";
  } catch (error) {
    if (streamsWritten) await deleteStorageObjects([claimed.streamsObjectPath]);
    try {
      await failActivityFileJob(
        accountId,
        claimed.id,
        claimed.processingStartedAt,
        jobErrorMessage(error),
      );
    } catch {
      // The row stays in "processing" and the cron worker reclaims it later.
    }
    return "failed";
  }
}

function scheduleClaimedActivityFileJob(
  accountId: string,
  claimed: StoredActivityFile,
): void {
  const run = async () => {
    try {
      await runClaimedActivityFileJob(accountId, claimed);
    } catch {
      // runClaimedActivityFileJob records its own failures on the row.
    }
  };
  try {
    after(run);
  } catch {
    // Outside a Next.js request scope: start the work and let it finish.
    void run();
  }
}

/**
 * Claim a pending, failed, or stalled job and run it after the response is
 * sent. Returns the claimed row so the caller can show "processing" at once,
 * or null when there was nothing to claim.
 */
export async function startActivityFileJob(input: {
  accountId: string;
  fileId: string;
  mode: ActivityFileJobMode;
  staleBefore?: string;
}): Promise<StoredActivityFile | null> {
  const claimed = await claimActivityFileJob(input);
  if (!claimed) return null;
  scheduleClaimedActivityFileJob(input.accountId, claimed);
  return claimed;
}

/**
 * Claim and run a job inline. Used by the cron worker and the retry route
 * when no response is waiting on the work.
 */
export async function processActivityFileJob(input: {
  accountId: string;
  fileId: string;
  mode: ActivityFileJobMode;
  staleBefore?: string;
}): Promise<ActivityFileJobOutcome> {
  const claimed = await claimActivityFileJob(input);
  if (!claimed) return "skipped";
  return runClaimedActivityFileJob(input.accountId, claimed);
}
