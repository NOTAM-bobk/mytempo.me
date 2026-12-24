import type { NextRequest } from "next/server";
import {
  getActivityFileRow,
} from "@/lib/activity-files/db";
import {
  activityFileErrorResponse,
  libraryAvailability,
  noStoreJson,
} from "@/lib/activity-files/http";
import {
  ACTIVITY_FILE_STALE_JOB_MS,
  startActivityFileJob,
} from "@/lib/activity-files/jobs";
import { summaryFromStoredFile } from "@/lib/activity-files/service";
import { isValidActivityFileId } from "@/lib/activity-files/upload-rules";
import { jsonError } from "@/lib/http";
import { activityFileLimiter } from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/same-origin";
import { readSessionFromCookies } from "@/lib/session-server";

export const maxDuration = 60;

function rateLimitResponse(retryAfterSeconds: number): Response {
  return jsonError(
    429,
    "rate_limited",
    "Too many file actions. Wait a minute, then try again.",
    { headers: { "Retry-After": String(retryAfterSeconds) } },
  );
}

/**
 * POST /api/activity-files/[fileId]/retry
 * Re-run parsing and stream encoding for a failed file, or for a file whose
 * pending job never started. Returns 202 with the file in "processing" state.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ fileId: string }> },
) {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "This request came from another site.");
  }
  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(401, "reauth_required", "Sign in to retry activity files.");
  }
  if (session.demo) {
    return jsonError(
      403,
      "demo_read_only",
      "Demo mode is read-only. Sign in to retry activity files.",
    );
  }
  const limit = activityFileLimiter.check(session.sid);
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSeconds);

  const availability = libraryAvailability(session);
  if (!availability.available) {
    if (availability.reason === "account_required") {
      return jsonError(403, "account_required", availability.message);
    }
    return jsonError(503, "storage_not_configured", availability.message);
  }

  const { fileId } = await context.params;
  if (!isValidActivityFileId(fileId)) {
    return jsonError(404, "not_found", "That activity file was not found.");
  }

  try {
    const row = await getActivityFileRow(availability.accountId, fileId);
    if (!row) {
      return jsonError(404, "not_found", "That activity file was not found.");
    }
    let mode: "retry" | "stale";
    let staleBefore: string | undefined;
    if (row.status === "ready") {
      return jsonError(
        409,
        "not_retryable",
        "This file is already processed.",
      );
    }
    if (row.status === "processing") {
      const startedAt = row.processingStartedAt
        ? Date.parse(row.processingStartedAt)
        : Number.NaN;
      if (!Number.isFinite(startedAt) || Date.now() - startedAt < ACTIVITY_FILE_STALE_JOB_MS) {
        return jsonError(
          409,
          "already_processing",
          "This file is already processing. Wait for it to finish.",
        );
      }
      mode = "stale";
      staleBefore = new Date(Date.now() - ACTIVITY_FILE_STALE_JOB_MS).toISOString();
    } else {
      mode = "retry";
    }

    const claimed = await startActivityFileJob({
      accountId: availability.accountId,
      fileId,
      mode,
      staleBefore,
    });
    if (!claimed) {
      return jsonError(
        409,
        "already_processing",
        "This file is already processing. Wait for it to finish.",
      );
    }
    return noStoreJson({ file: summaryFromStoredFile(claimed) }, 202);
  } catch (error) {
    return activityFileErrorResponse(error);
  }
}
