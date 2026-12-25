"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { ChartLine, LoaderCircle, Play } from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartTooltipCard } from "@/components/fitness/chart-tooltip";
import { Button, buttonClassName } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import {
  activityMetricResultsQueryKey,
  runCustomMetricsOnServer,
  useActivityMetricResults,
} from "@/hooks/use-activity-metric-results";
import { useCustomMetrics } from "@/hooks/use-custom-metrics";
import type {
  CustomMetric,
  CustomMetricOutcome,
  CustomMetricStoredResponse,
  StoredCustomMetricOutcome,
} from "@/lib/activity-files/custom-metrics";
import type { ActivityDetail } from "@/lib/intervals/types";
import { formatDuration } from "@/lib/units";

const numberFormat = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 2,
});
const MAX_CHART_POINTS = 260;

type FreshOutcome = { updatedAt: string; outcome: CustomMetricOutcome };
type FreshState = { id: string; outcomes: Record<string, FreshOutcome> };
type RunState =
  | { id: string; status: "running" }
  | { id: string; status: "error"; message: string };

const EMPTY_FRESH: Record<string, FreshOutcome> = {};

function formatNumber(value: number): string {
  if (Number.isInteger(value)) return numberFormat.format(value);
  return numberFormat.format(Math.round(value * 100) / 100);
}

function looksLikeSeconds(
  points: ReadonlyArray<{ x: number; y: number }>,
): boolean {
  let max = -Infinity;
  for (const point of points) {
    if (point.x > max) max = point.x;
  }
  return Number.isFinite(max) && max >= 60 && max <= 7 * 86_400;
}

function formatX(value: number, seconds: boolean): string {
  if (seconds) return formatDuration(Math.max(0, Math.round(value)));
  return Math.abs(value) >= 100
    ? formatNumber(Math.round(value))
    : formatNumber(value);
}

function buildRows(
  points: ReadonlyArray<{ x: number; y: number }>,
): Array<{ x: number; y: number }> {
  const sorted = [...points].sort((a, b) => a.x - b.x);
  const step = Math.max(1, Math.ceil(sorted.length / MAX_CHART_POINTS));
  const rows: Array<{ x: number; y: number }> = [];
  for (let index = 0; index < sorted.length; index += step) {
    const point = sorted[index];
    if (point) rows.push(point);
  }
  const last = sorted[sorted.length - 1];
  if (last && rows[rows.length - 1]?.x !== last.x) rows.push(last);
  return rows;
}

/**
 * An activity is "new" for a metric when it started at or after the moment
 * the metric was saved. Those get results automatically; older activities
 * get a Run saved metrics button.
 */
function isNewActivity(
  activityStart: string | null,
  metricUpdatedAt: string,
): boolean {
  if (!activityStart) return false;
  const startMs = Date.parse(activityStart);
  const savedMs = Date.parse(metricUpdatedAt);
  return (
    Number.isFinite(startMs) && Number.isFinite(savedMs) && startMs >= savedMs
  );
}

function SeriesTooltip({
  active,
  payload,
  unit,
  seconds,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: { x?: number; y?: number } }>;
  unit: string;
  seconds: boolean;
}) {
  const row = active ? payload?.[0]?.payload : undefined;
  if (!row || typeof row.x !== "number" || typeof row.y !== "number") {
    return null;
  }
  return (
    <ChartTooltipCard
      title={`x ${formatX(row.x, seconds)}`}
      subtitle={unit ? `Value in ${unit}` : "Formula output"}
      items={[
        {
          key: "y",
          label: "Value",
          value: `${formatNumber(row.y)}${unit ? ` ${unit}` : ""}`,
          color: "var(--chart-power)",
        },
      ]}
    />
  );
}

function MetricSeriesChart({
  name,
  unit,
  points,
}: {
  name: string;
  unit: string;
  points: ReadonlyArray<{ x: number; y: number }>;
}) {
  const rows = useMemo(() => buildRows(points), [points]);
  const seconds = useMemo(() => looksLikeSeconds(points), [points]);

  return (
    <div className="summary-chart mt-3 h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={rows}
          margin={{ top: 8, right: 8, bottom: 0, left: -8 }}
          accessibilityLayer
          aria-label={`${name} chart`}
        >
          <CartesianGrid
            vertical={false}
            stroke="var(--chart-grid)"
            strokeDasharray="3 6"
          />
          <XAxis
            dataKey="x"
            type="number"
            domain={["dataMin", "dataMax"]}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--chart-axis)", fontSize: 10 }}
            tickFormatter={(value: number) => formatX(value, seconds)}
            tickMargin={8}
            minTickGap={36}
          />
          <YAxis
            width={48}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--chart-axis)", fontSize: 10 }}
            domain={["auto", "auto"]}
            allowDecimals={false}
          />
          <Tooltip
            cursor={{
              stroke: "var(--chart-cursor)",
              strokeDasharray: "3 3",
              strokeWidth: 1,
            }}
            content={<SeriesTooltip unit={unit} seconds={seconds} />}
            wrapperStyle={{ outline: "none" }}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="y"
            name={name}
            stroke="var(--chart-power)"
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 3.5, strokeWidth: 0 }}
            connectNulls
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/**
 * Saved custom metrics for the open activity. Formulas run on the server:
 * new activities get results automatically, older activities show a
 * Run saved metrics button, and signed-in accounts keep the results with the
 * activity.
 */
export function ActivityCustomMetricsPanel({
  detail,
}: {
  detail: ActivityDetail;
}) {
  const { metrics } = useCustomMetrics();
  const queryClient = useQueryClient();
  const resultsQuery = useActivityMetricResults(
    "activity",
    detail.id,
    metrics.length > 0,
  );
  const [freshState, setFreshState] = useState<FreshState>({
    id: "",
    outcomes: {},
  });
  const [runState, setRunState] = useState<RunState | null>(null);
  const autoAttemptedRef = useRef<Set<string>>(new Set());

  const storedResults = resultsQuery.data?.results;
  const fresh =
    freshState.id === detail.id ? freshState.outcomes : EMPTY_FRESH;
  const currentRun = runState && runState.id === detail.id ? runState : null;
  const isRunning = currentRun?.status === "running";
  const runError = currentRun?.status === "error" ? currentRun.message : null;

  const rows = useMemo(() => {
    return metrics.map((metric) => {
      const freshEntry = fresh[metric.id];
      if (freshEntry && freshEntry.updatedAt === metric.updatedAt) {
        return { metric, outcome: freshEntry.outcome };
      }
      const stored = storedResults?.find(
        (row) =>
          row.metricId === metric.id &&
          row.metricUpdatedAt === metric.updatedAt,
      );
      return { metric, outcome: stored ? stored.outcome : null };
    });
  }, [fresh, metrics, storedResults]);

  const pendingMetrics = useMemo(
    () =>
      rows
        .filter(
          (
            row,
          ): row is { metric: CustomMetric; outcome: null } => row.outcome === null,
        )
        .map((row) => row.metric),
    [rows],
  );

  const runMetrics = useCallback(
    async (targets: CustomMetric[]) => {
      if (targets.length === 0) return;
      setRunState({ id: detail.id, status: "running" });
      try {
        const response = await runCustomMetricsOnServer(
          { kind: "activity", id: detail.id },
          targets,
        );
        const next: Record<string, FreshOutcome> = {};
        for (const item of response.outcomes) {
          const metric = targets.find((entry) => entry.id === item.metricId);
          if (metric) {
            next[item.metricId] = {
              updatedAt: metric.updatedAt,
              outcome: item.outcome,
            };
          }
        }
        setRunState(null);
        setFreshState((previous) => ({
          id: detail.id,
          outcomes: {
            ...(previous.id === detail.id ? previous.outcomes : {}),
            ...next,
          },
        }));
        // Keep the query cache in step so a remount skips the work, and so
        // stored results show at once for signed-in accounts.
        queryClient.setQueryData<CustomMetricStoredResponse>(
          activityMetricResultsQueryKey("activity", detail.id),
          (previous) => {
            const base: CustomMetricStoredResponse = previous ?? {
              saved: response.saved,
              results: [],
            };
            const byKey = new Map<string, StoredCustomMetricOutcome>();
            for (const row of base.results) {
              byKey.set(`${row.metricId}@${row.metricUpdatedAt}`, row);
            }
            for (const item of response.outcomes) {
              const metric = targets.find((entry) => entry.id === item.metricId);
              if (!metric) continue;
              byKey.set(`${metric.id}@${metric.updatedAt}`, {
                metricId: metric.id,
                metricUpdatedAt: metric.updatedAt,
                outcome: item.outcome,
              });
            }
            return {
              saved: response.saved || base.saved,
              results: [...byKey.values()],
            };
          },
        );
      } catch (error) {
        setRunState({
          id: detail.id,
          status: "error",
          message:
            error instanceof Error
              ? error.message
              : "The metrics could not run on the server. Try again.",
        });
      }
    },
    [detail.id, queryClient],
  );

  // New activities get their saved metrics automatically. Runs once per
  // activity and metric version; older activities wait for the button.
  useEffect(() => {
    if (metrics.length === 0 || resultsQuery.isPending || isRunning) return;
    const autoPending = metrics.filter((metric) => {
      const freshEntry = fresh[metric.id];
      if (freshEntry && freshEntry.updatedAt === metric.updatedAt) return false;
      const stored = storedResults?.some(
        (row) =>
          row.metricId === metric.id &&
          row.metricUpdatedAt === metric.updatedAt,
      );
      if (stored) return false;
      return isNewActivity(detail.startDate, metric.updatedAt);
    });
    if (autoPending.length === 0) return;
    const key = `${detail.id}:${autoPending
      .map((metric) => `${metric.id}@${metric.updatedAt}`)
      .join("|")}`;
    if (autoAttemptedRef.current.has(key)) return;
    const timer = window.setTimeout(() => {
      if (autoAttemptedRef.current.has(key)) return;
      autoAttemptedRef.current.add(key);
      void runMetrics(autoPending);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [
    detail.id,
    detail.startDate,
    fresh,
    isRunning,
    metrics,
    resultsQuery.isPending,
    runMetrics,
    storedResults,
  ]);

  const hasAnyOutcome = rows.some((row) => row.outcome !== null);
  const olderPending = pendingMetrics.filter(
    (metric) => !isNewActivity(detail.startDate, metric.updatedAt),
  );
  const showPending = !isRunning && pendingMetrics.length > 0;

  return (
    <section
      aria-labelledby="activity-custom-metrics-heading"
      className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2
            id="activity-custom-metrics-heading"
            className="display-title text-[1.35rem] text-on-surface"
          >
            Custom metrics
          </h2>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted">
            Your saved formulas run on the server against this activity&apos;s
            streams. New activities get results automatically; older ones run
            when you ask.
          </p>
        </div>
        <Link
          href="/activities/metrics"
          className={buttonClassName({ variant: "outline", size: "sm" })}
        >
          <ChartLine aria-hidden="true" className="size-4" />
          Edit metrics
        </Link>
      </div>

      {metrics.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-dashed border-outline px-4 py-4 text-xs leading-relaxed text-muted">
          No saved custom metrics yet.{" "}
          <Link
            href="/activities/metrics"
            className="font-medium text-secondary underline-offset-4 hover:underline"
          >
            Write a formula
          </Link>{" "}
          and its number or chart appears here for every activity.
        </p>
      ) : (
        <>
          {isRunning ? (
            <div
              role="status"
              className="mt-4 flex items-center gap-2 text-sm text-muted"
            >
              <LoaderCircle
                aria-hidden="true"
                className="size-4 animate-spin"
              />
              Running saved metrics on the server...
            </div>
          ) : resultsQuery.isPending && !hasAnyOutcome ? (
            <div
              role="status"
              className="mt-4 flex items-center gap-2 text-sm text-muted"
            >
              <LoaderCircle
                aria-hidden="true"
                className="size-4 animate-spin"
              />
              Loading saved results...
            </div>
          ) : null}

          {hasAnyOutcome ? (
            <ul className="mt-4 space-y-4" aria-live="polite">
              {rows.map(({ metric, outcome }) => {
                if (!outcome) return null;
                if (outcome.kind === "error") {
                  return (
                    <li
                      key={metric.id}
                      className="rounded-2xl border border-[color-mix(in_oklab,var(--error)_30%,transparent)] bg-error-container/40 px-4 py-3 text-xs leading-relaxed text-on-error-container"
                    >
                      <span className="font-semibold">{metric.name}.</span>{" "}
                      {outcome.message}
                    </li>
                  );
                }
                if (outcome.kind === "number") {
                  return (
                    <li
                      key={metric.id}
                      className="rounded-2xl bg-surface-container/45 px-4 py-3"
                    >
                      <p className="text-xs font-medium text-muted">
                        {metric.name}
                      </p>
                      <p className="display-number mt-1 break-words text-[clamp(1.3rem,4.5vw,1.8rem)] leading-tight text-on-surface">
                        {formatNumber(outcome.value)}
                        {metric.unit ? (
                          <span className="ml-1 text-base font-semibold text-muted">
                            {metric.unit}
                          </span>
                        ) : null}
                      </p>
                      {metric.description ? (
                        <p className="mt-1 text-xs leading-relaxed text-muted">
                          {metric.description}
                        </p>
                      ) : null}
                    </li>
                  );
                }
                return (
                  <li
                    key={metric.id}
                    className="rounded-2xl border border-outline px-4 py-3"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                      <p className="text-sm font-semibold text-on-surface">
                        {metric.name}
                      </p>
                      {metric.unit ? (
                        <span className="text-xs text-muted">{metric.unit}</span>
                      ) : null}
                    </div>
                    {metric.description ? (
                      <p className="mt-0.5 text-xs leading-relaxed text-muted">
                        {metric.description}
                      </p>
                    ) : null}
                    <MetricSeriesChart
                      name={metric.name}
                      unit={metric.unit}
                      points={outcome.points}
                    />
                  </li>
                );
              })}
            </ul>
          ) : null}

          {runError ? (
            <InlineAlert tone="error" className="mt-4">
              {runError}
            </InlineAlert>
          ) : null}

          {showPending ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-2xl border border-dashed border-outline px-4 py-3.5">
              <p className="min-w-0 flex-1 basis-56 text-xs leading-relaxed text-muted">
                {olderPending.length > 0
                  ? `This activity was recorded before ${
                      olderPending.length === 1
                        ? "a saved metric was"
                        : "these saved metrics were"
                    } saved. Run ${
                      pendingMetrics.length === 1 ? "it" : "them"
                    } on the server to add ${
                      pendingMetrics.length === 1 ? "a result" : "results"
                    } here.`
                  : "Saved metrics have not run on this activity yet. Run them on the server to add results here."}
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void runMetrics(pendingMetrics)}
                disabled={isRunning}
              >
                <Play aria-hidden="true" className="size-3.5" />
                Run saved metrics
              </Button>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
