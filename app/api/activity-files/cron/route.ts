import { NextResponse, type NextRequest } from "next/server";
import {
  isActivityStoreConfigured,
  listPendingActivityFileJobs,
  listStaleActivityFileJobs,
} from "@/lib/activity-files/db";
import { activityFileErrorResponse } from "@/lib/activity-files/http";
import {
  ACTIVITY_FILE_STALE_JOB_MS,
  processActivityFileJob,
} from "@/lib/activity-files/jobs";
import { isActivityStorageConfigured } from "@/lib/activity-files/object-storage";
import { jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Stop taking new jobs after this much time; the rest run next hour. */
const TIME_BUDGET_MS = 48_000;
const MAX_JOBS_PER_RUN = 20;

function authorized(request: NextRequest): NextResponse | null {
  const secret = process.env.CRON_SECRET?.trim() ?? "";
  if (!secret) {
    return jsonError(
      503,
      "config_error",
      "Activity file background jobs are not set up. Add CRON_SECRET to this deployment.",
    );
  }
  const header = request.headers.get("authorization") ?? "";
  if (header !== `Bearer ${secret}`) {
    return jsonError(401, "unauthorized", "Activity file jobs need the cron secret.");
  }
  return null;
}

async function runCron(request: NextRequest): Promise<NextResponse> {
  const denied = authorized(request);
  if (denied) return denied;
  if (!isActivityStoreConfigured() || !isActivityStorageConfigured()) {
    return jsonError(
      503,
      "storage_not_configured",
      "Activity file storage is not set up on this deployment.",
    );
  }

  const startedAt = Date.now();
  const staleBefore = new Date(startedAt - ACTIVITY_FILE_STALE_JOB_MS).toISOString();
  let pending;
  let stale;
  try {
    [pending, stale] = await Promise.all([
      listPendingActivityFileJobs(MAX_JOBS_PER_RUN),
      listStaleActivityFileJobs(staleBefore, MAX_JOBS_PER_RUN),
    ]);
  } catch (error) {
    return activityFileErrorResponse(error);
  }

  const jobs: Array<{
    accountId: string;
    fileId: string;
    mode: "pending" | "stale";
    staleBefore?: string;
  }> = [
    ...pending.map((job) => ({ ...job, mode: "pending" as const })),
    ...stale.map((job) => ({ ...job, mode: "stale" as const, staleBefore })),
  ];

  let processed = 0;
  let ready = 0;
  let failed = 0;
  let skipped = 0;
  let stoppedEarly = false;
  for (const job of jobs) {
    if (Date.now() - startedAt > TIME_BUDGET_MS) {
      stoppedEarly = true;
      break;
    }
    try {
      const outcome = await processActivityFileJob(job);
      if (outcome === "skipped") {
        skipped += 1;
      } else {
        processed += 1;
        if (outcome === "ready") ready += 1;
        else failed += 1;
      }
    } catch {
      // Could not claim this row right now. Leave it for the next run.
      skipped += 1;
    }
  }

  const response = NextResponse.json({
    ok: true,
    scanned: jobs.length,
    processed,
    ready,
    failed,
    skipped,
    stoppedEarly,
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
}

/** Vercel Cron calls GET with Authorization: Bearer <CRON_SECRET>. */
export async function GET(request: NextRequest) {
  return runCron(request);
}

export async function POST(request: NextRequest) {
  return runCron(request);
}
