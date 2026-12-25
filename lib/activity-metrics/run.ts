import { activityFileMetricSummary } from "@/lib/activity-sources";
import type {
  CustomMetric,
  CustomMetricOutcome,
  CustomMetricRunResponse,
} from "@/lib/activity-files/custom-metrics";
import type { ActivityStreams } from "@/lib/intervals/types";
import {
  CustomMetricError,
  evaluateCustomMetric,
} from "@/lib/activity-metrics/evaluator";
import {
  loadMetricSource,
  type MetricSourceData,
  type MetricSourceRef,
} from "@/lib/activity-metrics/sources";
import {
  isActivityMetricsStoreConfigured,
  loadAccountCustomMetrics,
  saveMetricOutcomes,
  type MetricOutcomeInput,
} from "@/lib/activity-metrics/store";
import type { SessionPayload } from "@/lib/session";

/**
 * Server orchestration for custom metric runs.
 *
 * - runMetricsForSource loads the streams on the server, evaluates each
 *   formula in the restricted evaluator, and stores the outcomes for
 *   signed-in accounts (except demo sessions).
 * - applySavedMetricsToActivityFile runs the account's saved formulas against
 *   a freshly processed upload, so new activities get results automatically.
 */

function evaluateMetric(
  code: string,
  data: MetricSourceData,
): CustomMetricOutcome {
  try {
    return evaluateCustomMetric({
      code,
      fit: data.streams,
      summary: data.summary,
    });
  } catch (error) {
    return {
      kind: "error",
      message:
        error instanceof CustomMetricError
          ? error.message
          : "The formula failed.",
    };
  }
}

export async function runMetricsForSource(
  session: SessionPayload,
  source: MetricSourceRef,
  metrics: readonly CustomMetric[],
): Promise<CustomMetricRunResponse> {
  const data = await loadMetricSource(session, source);
  const entries: MetricOutcomeInput[] = metrics.map((metric) => ({
    metricId: metric.id,
    metricUpdatedAt: metric.updatedAt,
    outcome: evaluateMetric(metric.code, data),
  }));

  let saved = false;
  const accountId = session.account?.id ?? null;
  if (accountId && !session.demo && isActivityMetricsStoreConfigured()) {
    try {
      await saveMetricOutcomes(accountId, source.kind, source.id, entries);
      saved = true;
    } catch {
      // The outcomes are still returned; nothing is kept for next time.
      saved = false;
    }
  }

  return {
    outcomes: entries.map((entry) => ({
      metricId: entry.metricId,
      outcome: entry.outcome,
    })),
    saved,
  };
}

/**
 * Run every saved metric on a newly processed upload and store the outcomes.
 * Failures are swallowed by the caller so a formula can never fail a job.
 */
export async function applySavedMetricsToActivityFile(input: {
  accountId: string;
  fileId: string;
  summary: Parameters<typeof activityFileMetricSummary>[0];
  streams: ActivityStreams;
}): Promise<void> {
  if (!isActivityMetricsStoreConfigured()) return;
  const metrics = await loadAccountCustomMetrics(input.accountId);
  if (metrics.length === 0) return;
  const data: MetricSourceData = {
    streams: input.streams,
    summary: activityFileMetricSummary(input.summary),
  };
  const entries: MetricOutcomeInput[] = metrics.map((metric) => ({
    metricId: metric.id,
    metricUpdatedAt: metric.updatedAt,
    outcome: evaluateMetric(metric.code, data),
  }));
  await saveMetricOutcomes(input.accountId, "file", input.fileId, entries);
}
