import type { NextRequest } from "next/server";
import { z } from "zod";
import { noStoreJson } from "@/lib/activity-files/http";
import type { CustomMetricStoredResponse } from "@/lib/activity-files/custom-metrics";
import { isValidActivityFileId } from "@/lib/activity-files/upload-rules";
import { isValidActivityId } from "@/lib/activity-id";
import {
  isActivityMetricsStoreConfigured,
  listStoredMetricOutcomes,
} from "@/lib/activity-metrics/store";
import { jsonError } from "@/lib/http";
import { activityMetricLimiter } from "@/lib/security/rate-limit";
import { readSessionFromCookies } from "@/lib/session-server";

const querySchema = z.object({
  sourceKind: z.enum(["activity", "file"]),
  sourceId: z.string().min(1).max(80),
});

const UNAVAILABLE: CustomMetricStoredResponse = { saved: false, results: [] };

/**
 * GET /api/activities/metrics?sourceKind=activity|file&sourceId=...
 * Saved server-side metric outcomes for one activity or uploaded file.
 * Guests, demo sessions, and deployments without the metrics store get
 * `{ saved: false, results: [] }` so the activity page still works.
 */
export async function GET(request: NextRequest) {
  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(401, "reauth_required", "Sign in to see saved metric results.");
  }
  const limit = activityMetricLimiter.check(session.sid);
  if (!limit.allowed) {
    return jsonError(
      429,
      "rate_limited",
      "Too many metric requests. Wait a minute, then try again.",
      { headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }
  const params = request.nextUrl.searchParams;
  const parsed = querySchema.safeParse({
    sourceKind: params.get("sourceKind"),
    sourceId: params.get("sourceId"),
  });
  if (!parsed.success) {
    return jsonError(400, "validation_error", "Choose an activity or file.", {
      field: "sourceId",
    });
  }
  const { sourceKind, sourceId } = parsed.data;
  const validId =
    sourceKind === "file"
      ? isValidActivityFileId(sourceId)
      : isValidActivityId(sourceId);
  if (!validId) {
    return jsonError(400, "validation_error", "Choose an activity or file.", {
      field: "sourceId",
    });
  }

  if (
    !session.account ||
    session.demo ||
    !isActivityMetricsStoreConfigured()
  ) {
    return noStoreJson(UNAVAILABLE);
  }

  const accountId = session.account.id;
  try {
    const results = await listStoredMetricOutcomes(accountId, sourceKind, sourceId);
    const response: CustomMetricStoredResponse = { saved: true, results };
    return noStoreJson(response);
  } catch {
    // Stored outcomes are a cache of server runs: degrade quietly when the
    // metrics table has not been added yet.
    return noStoreJson(UNAVAILABLE);
  }
}
