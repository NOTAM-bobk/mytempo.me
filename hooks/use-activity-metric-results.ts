"use client";

import { useQuery } from "@tanstack/react-query";
import { apiJson } from "@/lib/api-client";
import type {
  CustomMetric,
  CustomMetricRunResponse,
  CustomMetricStoredResponse,
} from "@/lib/activity-files/custom-metrics";
import { apiRetryDelay, shouldRetryApiQuery } from "@/lib/query-retry";

export type MetricSourceKind = "activity" | "file";

export type MetricSource = {
  kind: MetricSourceKind;
  id: string;
};

export function activityMetricResultsQueryKey(
  kind: MetricSourceKind,
  id: string,
) {
  return ["activity-metrics", kind, id] as const;
}

/** Saved server-side outcomes for one activity or uploaded file. */
export function useActivityMetricResults(
  kind: MetricSourceKind,
  id: string,
  enabled = true,
) {
  return useQuery<CustomMetricStoredResponse, Error>({
    queryKey: activityMetricResultsQueryKey(kind, id),
    queryFn: () =>
      apiJson<CustomMetricStoredResponse>(
        `/api/activities/metrics?sourceKind=${kind}&sourceId=${encodeURIComponent(id)}`,
      ),
    enabled: enabled && id.length > 0,
    staleTime: 30_000,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}

/**
 * Run formulas on the server for one source. The server loads the streams,
 * evaluates each formula in its restricted engine, and stores outcomes for
 * signed-in accounts.
 */
export function runCustomMetricsOnServer(
  source: MetricSource,
  metrics: readonly CustomMetric[],
): Promise<CustomMetricRunResponse> {
  return apiJson<CustomMetricRunResponse>("/api/activities/metrics/run", {
    method: "POST",
    body: JSON.stringify({ source, metrics }),
  });
}
