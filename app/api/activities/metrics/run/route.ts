import type { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ActivityStoreError } from "@/lib/activity-files/db";
import {
  activityFileErrorResponse,
  noStoreJson,
} from "@/lib/activity-files/http";
import {
  customMetricSchema,
  MAX_CUSTOM_METRICS,
} from "@/lib/activity-files/custom-metrics";
import { ActivityFileParseError } from "@/lib/activity-files/normalize";
import { ActivityStorageError } from "@/lib/activity-files/object-storage";
import { isValidActivityFileId } from "@/lib/activity-files/upload-rules";
import { isValidActivityId } from "@/lib/activity-id";
import { runMetricsForSource } from "@/lib/activity-metrics/run";
import { MetricSourceError } from "@/lib/activity-metrics/sources";
import { garminProxyFailure } from "@/lib/garmin/errors";
import { jsonError } from "@/lib/http";
import { proxyFailure } from "@/lib/intervals/errors";
import { IntervalsRequestError } from "@/lib/intervals/server";
import { readJsonBody } from "@/lib/account/route-helpers";
import {
  activityMetricRunLimiter,
} from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/same-origin";
import { readSessionFromCookies } from "@/lib/session-server";

/** Upstream stream reads can take several seconds on Garmin. */
export const maxDuration = 60;

const MAX_BODY_BYTES = 160 * 1024;

const runBodySchema = z
  .object({
    source: z
      .object({
        kind: z.enum(["activity", "file"]),
        id: z.string().min(1).max(80),
      })
      .strict(),
    metrics: z.array(customMetricSchema).min(1).max(MAX_CUSTOM_METRICS),
  })
  .strict();

function metricRunErrorResponse(error: unknown): NextResponse {
  if (error instanceof MetricSourceError) {
    return jsonError(error.status, error.code, error.message);
  }
  if (error instanceof IntervalsRequestError) {
    const failure = proxyFailure(error);
    return jsonError(failure.status, failure.code, failure.message);
  }
  if (
    error instanceof ActivityStoreError ||
    error instanceof ActivityStorageError ||
    error instanceof ActivityFileParseError
  ) {
    return activityFileErrorResponse(error);
  }
  // Garmin request failures map to clear replies; anything else becomes a
  // generic internal error.
  const failure = garminProxyFailure(error);
  return jsonError(failure.status, failure.code, failure.message, {
    headers: failure.retryAfterSeconds
      ? { "Retry-After": String(failure.retryAfterSeconds) }
      : undefined,
  });
}

/**
 * POST /api/activities/metrics/run
 * Body: { source: { kind: "activity" | "file", id }, metrics: CustomMetric[] }
 *
 * Runs the formulas on the server against chart-ready streams and returns one
 * outcome per metric. Signed-in accounts (not demo) also store the outcomes so
 * later page views and other devices see them without running again.
 */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "This request came from another site.");
  }
  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(401, "reauth_required", "Sign in to run custom metrics.");
  }
  const limit = activityMetricRunLimiter.check(session.sid);
  if (!limit.allowed) {
    return jsonError(
      429,
      "rate_limited",
      "Too many metric runs. Wait a minute, then try again.",
      { headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }
  const parsedBody = await readJsonBody(request, MAX_BODY_BYTES);
  if (!parsedBody.ok) return parsedBody.response;
  const parsed = runBodySchema.safeParse(parsedBody.body);
  if (!parsed.success) {
    return jsonError(
      400,
      "validation_error",
      parsed.error.issues[0]?.message ?? "Send a metric and an activity or file.",
      { field: "metrics" },
    );
  }
  const { source, metrics } = parsed.data;
  const validId =
    source.kind === "file"
      ? isValidActivityFileId(source.id)
      : isValidActivityId(source.id);
  if (!validId) {
    return jsonError(
      400,
      "validation_error",
      "Choose an activity or file to run the metric on.",
      { field: "source" },
    );
  }

  try {
    const response = await runMetricsForSource(
      session,
      { kind: source.kind, id: source.id },
      metrics,
    );
    return noStoreJson(response);
  } catch (error) {
    return metricRunErrorResponse(error);
  }
}
