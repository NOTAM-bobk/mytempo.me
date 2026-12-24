"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChartLine, LoaderCircle } from "lucide-react";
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
import { buttonClassName } from "@/components/ui/button";
import { useCustomMetrics } from "@/hooks/use-custom-metrics";
import type {
  CustomMetric,
  CustomMetricPoint,
  CustomMetricResult,
} from "@/lib/activity-files/custom-metrics";
import {
  disposeMetricSandbox,
  runCustomMetric,
} from "@/lib/activity-files/metric-runner";
import type { ActivityDetail, ActivityStreams } from "@/lib/intervals/types";
import { formatDuration } from "@/lib/units";

const numberFormat = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 2,
});
const MAX_CHART_POINTS = 260;

type MetricOutcome =
  | { metric: CustomMetric; result: CustomMetricResult }
  | { metric: CustomMetric; error: string };

function formatNumber(value: number): string {
  if (Number.isInteger(value)) return numberFormat.format(value);
  return numberFormat.format(Math.round(value * 100) / 100);
}

function looksLikeSeconds(points: readonly CustomMetricPoint[]): boolean {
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
  points: readonly CustomMetricPoint[],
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
  points: readonly CustomMetricPoint[];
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
 * Run every saved custom metric on the open activity's streams and show the
 * numbers and charts inline on the activity page.
 */
export function ActivityCustomMetricsPanel({
  detail,
  streams,
}: {
  detail: ActivityDetail;
  streams: ActivityStreams;
}) {
  const { metrics } = useCustomMetrics();
  const [outcomes, setOutcomes] = useState<MetricOutcome[] | null>(null);
  const [running, setRunning] = useState(false);

  const summary = useMemo<Record<string, unknown>>(
    () => ({
      title: detail.name,
      sport: detail.type,
      format: "intervals",
      startedAt: detail.startDate,
      durationSeconds: detail.elapsedTimeSeconds,
      movingTimeSeconds: detail.movingTimeSeconds,
      distanceMeters: detail.distanceMeters,
      averageHeartRate: detail.averageHeartRate,
      maxHeartRate: detail.maxHeartRate,
      averagePowerWatts: detail.averageWatts,
      maxPowerWatts: detail.maxWatts,
      averageSpeedMps: detail.averageSpeedMps,
      elevationGainMeters: detail.elevationGainMeters,
      calories: detail.calories,
      trainingLoad: detail.trainingLoad,
    }),
    [detail],
  );

  useEffect(
    () => () => {
      disposeMetricSandbox();
    },
    [],
  );

  useEffect(() => {
    if (metrics.length === 0) return;
    let cancelled = false;

    const fit = {
      time: streams.time,
      distance: streams.distance,
      heartrate: streams.heartrate,
      watts: streams.watts,
      speed: streams.speed,
      cadence: streams.cadence,
      altitude: streams.altitude,
      temp: streams.temp,
      latitude: streams.latitude,
      longitude: streams.longitude,
    };

    void (async () => {
      setRunning(true);
      setOutcomes(null);
      const next: MetricOutcome[] = [];
      for (const metric of metrics) {
        if (cancelled) return;
        try {
          const result = await runCustomMetric({
            code: metric.code,
            fit,
            summary,
          });
          next.push({ metric, result });
        } catch (formulaError) {
          next.push({
            metric,
            error:
              formulaError instanceof Error
                ? formulaError.message
                : "The formula failed.",
          });
        }
        if (!cancelled) setOutcomes([...next]);
      }
      if (!cancelled) setRunning(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [metrics, streams, summary]);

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
            Your saved formulas run on this activity&apos;s streams. Formulas
            run in a sandboxed frame in this browser.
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
      ) : outcomes === null ? (
        <div
          role="status"
          className="mt-4 flex items-center gap-2 text-sm text-muted"
        >
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          Running saved metrics...
        </div>
      ) : (
        <>
          <ul className="mt-4 space-y-4" aria-live="polite">
            {outcomes.map((outcome) => {
              if ("error" in outcome) {
                return (
                  <li
                    key={outcome.metric.id}
                    className="rounded-2xl border border-[color-mix(in_oklab,var(--error)_30%,transparent)] bg-error-container/40 px-4 py-3 text-xs leading-relaxed text-on-error-container"
                  >
                    <span className="font-semibold">
                      {outcome.metric.name}.
                    </span>{" "}
                    {outcome.error}
                  </li>
                );
              }
              const { metric, result } = outcome;
              if (result.kind === "number") {
                return (
                  <li
                    key={metric.id}
                    className="rounded-2xl bg-surface-container/45 px-4 py-3"
                  >
                    <p className="text-xs font-medium text-muted">
                      {metric.name}
                    </p>
                    <p className="display-number mt-1 break-words text-[clamp(1.3rem,4.5vw,1.8rem)] leading-tight text-on-surface">
                      {formatNumber(result.value)}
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
                    points={result.points}
                  />
                </li>
              );
            })}
          </ul>
          {running ? (
            <div
              role="status"
              className="mt-3 flex items-center gap-2 text-xs text-muted"
            >
              <LoaderCircle
                aria-hidden="true"
                className="size-3.5 animate-spin"
              />
              Running remaining metrics...
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
