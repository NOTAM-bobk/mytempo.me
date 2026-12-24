"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Check, Layers, LoaderCircle } from "lucide-react";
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
import { InlineAlert } from "@/components/ui/inline-alert";
import {
  SegmentedControl,
  type SegmentedOption,
} from "@/components/ui/segmented-control";
import {
  useActivityFileStreamsMany,
  useActivityFilesOverview,
} from "@/hooks/use-activity-files";
import { cleanActivityStreams } from "@/lib/activity-files/clean";
import {
  OVERLAY_MAX_TRACES,
  OVERLAY_METRICS,
  OVERLAY_X_MODES,
  buildOverlayChart,
  overlayColorVar,
  overlaySupportsDistance,
  type OverlayChartModel,
  type OverlayMetricId,
  type OverlayTrace,
  type OverlayXMode,
} from "@/lib/activity-files/overlay";
import type { ActivityFileSummary } from "@/lib/activity-files/types";
import type { ActivityDetail, ActivityStreams } from "@/lib/intervals/types";
import { getSportLabel } from "@/lib/sports";
import { formatDistance, formatDuration, type UnitSystem } from "@/lib/units";
import { cn } from "@/lib/utils";

function fileMeta(file: ActivityFileSummary, unitSystem: UnitSystem): string {
  return [
    file.sport ? getSportLabel(file.sport) : null,
    file.distanceMeters !== null
      ? formatDistance(file.distanceMeters, unitSystem)
      : null,
    file.movingTimeSeconds !== null
      ? formatDuration(file.movingTimeSeconds)
      : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

function OverlayTooltip({
  active,
  payload,
  model,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: Record<string, number | null> }>;
  model: OverlayChartModel;
}) {
  const row = active ? payload?.[0]?.payload : undefined;
  if (!row || typeof row.x !== "number") return null;
  return (
    <ChartTooltipCard
      title={model.formatX(row.x)}
      subtitle={`${model.yUnit}${model.reversed ? " · lower is faster" : ""}`}
      items={model.series.map((series) => {
        const value = row[series.id];
        return {
          key: series.id,
          label: series.label,
          value: typeof value === "number" ? model.formatY(value) : "—",
          color: series.color,
        };
      })}
    />
  );
}

/**
 * Overlay chart on the activity detail page: the open activity is always the
 * first trace, and ready files from the activity file library can be added to
 * compare up to four workouts on one chart.
 */
export function ActivityOverlayPanel({
  activity,
  streams,
  unitSystem,
}: {
  activity: ActivityDetail;
  streams: ActivityStreams;
  unitSystem: UnitSystem;
}) {
  const overviewQuery = useActivityFilesOverview();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [metric, setMetric] = useState<OverlayMetricId>("heartrate");
  const [xMode, setXMode] = useState<OverlayXMode>("elapsed");

  const overview = overviewQuery.data;
  const libraryAvailable = overview?.available === true;
  const readyFiles = useMemo<ActivityFileSummary[]>(
    () =>
      overview && overview.available
        ? overview.files.filter((file) => file.status === "ready")
        : [],
    [overview],
  );

  const currentTrace = useMemo<OverlayTrace | null>(() => {
    const cleaned = cleanActivityStreams(streams, {
      fixZeros: true,
      smoothSpikes: true,
      excludeStoppedTime: false,
    });
    if (cleaned.streams.time.length < 2) return null;
    return {
      id: `current:${activity.id}`,
      label: activity.name,
      source: "library",
      sport: activity.type,
      startedAt: activity.startDate,
      durationSeconds:
        activity.movingTimeSeconds ?? activity.elapsedTimeSeconds,
      distanceMeters: activity.distanceMeters,
      averageHeartRate: activity.averageHeartRate,
      averagePowerWatts: activity.averageWatts,
      streams: cleaned.streams,
    };
  }, [activity, streams]);

  const maxOthers = Math.max(
    0,
    OVERLAY_MAX_TRACES - (currentTrace ? 1 : 0),
  );
  const activeIds = useMemo(
    () =>
      selectedIds
        .filter(
          (id) =>
            readyFiles.some((file) => file.id === id) &&
            id !== `current:${activity.id}`,
        )
        .slice(0, maxOthers),
    [selectedIds, readyFiles, activity.id, maxOthers],
  );
  const streamsQueries = useActivityFileStreamsMany(
    activeIds,
    libraryAvailable && activeIds.length > 0,
  );

  const traces = useMemo<OverlayTrace[]>(() => {
    const library: OverlayTrace[] = [];
    activeIds.forEach((id, index) => {
      const file = readyFiles.find((item) => item.id === id);
      const payload = streamsQueries.data[index];
      if (!file || !payload) return;
      const cleaned = cleanActivityStreams(payload.streams, {
        fixZeros: true,
        smoothSpikes: true,
        excludeStoppedTime: false,
      });
      library.push({
        id: file.id,
        label: file.title,
        source: "library",
        sport: file.sport,
        startedAt: file.startedAt,
        durationSeconds: file.movingTimeSeconds ?? file.durationSeconds,
        distanceMeters: file.distanceMeters,
        averageHeartRate: file.averageHeartRate,
        averagePowerWatts: file.averagePowerWatts,
        streams: cleaned.streams,
      });
    });
    return currentTrace ? [currentTrace, ...library] : library;
  }, [activeIds, readyFiles, streamsQueries.data, currentTrace]);

  const atLimit = activeIds.length >= maxOthers;
  const supportsDistance = overlaySupportsDistance(traces);
  const effectiveXMode: OverlayXMode =
    xMode === "distance" && !supportsDistance ? "elapsed" : xMode;
  const chart = useMemo(
    () =>
      buildOverlayChart({
        traces,
        metric,
        xMode: effectiveXMode,
        unitSystem,
      }),
    [traces, metric, effectiveXMode, unitSystem],
  );

  const metricOptions: readonly SegmentedOption<OverlayMetricId>[] =
    OVERLAY_METRICS.map((item) => ({ value: item.id, label: item.label }));
  const xOptions: readonly SegmentedOption<OverlayXMode>[] =
    OVERLAY_X_MODES.map((item) => ({
      value: item.id,
      label: item.id === "percent" ? "% of total" : item.label,
    }));

  function toggleFile(fileId: string) {
    setSelectedIds((current) => {
      if (current.includes(fileId)) {
        return current.filter((id) => id !== fileId);
      }
      if (activeIds.length >= maxOthers) return current;
      return [...current, fileId];
    });
  }

  return (
    <section
      aria-labelledby="activity-overlay-heading"
      className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2
            id="activity-overlay-heading"
            className="display-title text-[1.35rem] text-on-surface"
          >
            Overlay
          </h2>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted">
            Compare this activity with ready files from your library on one
            chart. Zero readings, dropouts, and spikes are corrected before
            drawing.
          </p>
        </div>
        <Link
          href="/activities/overlay"
          className={buttonClassName({ variant: "outline", size: "sm" })}
        >
          Open full overlay
        </Link>
      </div>

      {overviewQuery.isError ? (
        <InlineAlert tone="error" className="mt-3">
          The activity file library could not load. You can still see this
          activity on the chart.
        </InlineAlert>
      ) : overview?.available === false ? (
        <InlineAlert tone="info" className="mt-3">
          {overview.message} Only this activity is shown. Upload files to the
          library to compare more.
        </InlineAlert>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            id="activity-overlay-metric-label"
            className="text-xs font-medium text-muted"
          >
            Metric
          </span>
          <SegmentedControl
            name="activityOverlayMetric"
            value={metric}
            options={metricOptions}
            onChange={setMetric}
            labelledBy="activity-overlay-metric-label"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            id="activity-overlay-x-label"
            className="text-xs font-medium text-muted"
          >
            X axis
          </span>
          <SegmentedControl
            name="activityOverlayX"
            value={effectiveXMode}
            options={xOptions}
            onChange={setXMode}
            labelledBy="activity-overlay-x-label"
          />
        </div>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,18rem)]">
        <div className="min-w-0">
          {streamsQueries.isError ? (
            <InlineAlert tone="error" className="mb-3">
              One or more workout streams could not load. Try again or remove
              the file.
            </InlineAlert>
          ) : null}
          {streamsQueries.isPending && activeIds.length > 0 ? (
            <div
              role="status"
              className="flex h-[280px] items-center justify-center gap-2 rounded-2xl border border-dashed border-outline text-sm text-muted sm:h-[320px]"
            >
              <LoaderCircle
                aria-hidden="true"
                className="size-4 animate-spin"
              />
              Loading workout streams...
            </div>
          ) : !chart.hasData || traces.length === 0 ? (
            <div className="flex h-[280px] flex-col items-center justify-center rounded-2xl border border-dashed border-outline px-5 text-center sm:h-[320px]">
              <Layers aria-hidden="true" className="size-6 text-muted" />
              <p className="mt-3 text-sm font-semibold text-on-surface">
                No {metric === "speed" ? "pace or speed" : metric} data to
                overlay yet
              </p>
              <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted">
                Pick another metric, or add a ready file from your library.
              </p>
            </div>
          ) : (
            <>
              <div className="summary-chart h-[280px] w-full sm:h-[320px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={chart.rows}
                    margin={{ top: 12, right: 8, bottom: 0, left: -8 }}
                    accessibilityLayer
                    aria-label={`Overlay chart of ${metric} for ${traces.length} workouts`}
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
                      tickFormatter={(value: number) => chart.formatX(value)}
                      tickMargin={8}
                      minTickGap={36}
                    />
                    <YAxis
                      width={48}
                      reversed={chart.reversed}
                      tickLine={false}
                      axisLine={false}
                      tick={{ fill: "var(--chart-axis)", fontSize: 10 }}
                      tickFormatter={(value: number) => chart.formatY(value)}
                      domain={["auto", "auto"]}
                      allowDecimals={false}
                    />
                    <Tooltip
                      cursor={{
                        stroke: "var(--chart-cursor)",
                        strokeDasharray: "3 3",
                        strokeWidth: 1,
                      }}
                      content={<OverlayTooltip model={chart} />}
                      wrapperStyle={{ outline: "none" }}
                      isAnimationActive={false}
                    />
                    {chart.series.map((series) => (
                      <Line
                        key={series.id}
                        type="monotone"
                        dataKey={series.id}
                        name={series.label}
                        stroke={series.color}
                        strokeWidth={2}
                        dot={false}
                        activeDot={{ r: 3.5, strokeWidth: 0 }}
                        connectNulls={false}
                        isAnimationActive={false}
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <ul
                aria-label="Workouts in this overlay"
                className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted"
              >
                {traces.map((trace, index) => (
                  <li key={trace.id} className="flex min-w-0 items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: overlayColorVar(index) }}
                    />
                    <span className="truncate text-on-surface">
                      {trace.label}
                    </span>
                    {trace.id === `current:${activity.id}` ? (
                      <span className="rounded-md border border-outline bg-surface-muted px-1.5 py-0.5 text-[0.62rem] font-medium leading-none">
                        This activity
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        <div className="min-w-0">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-on-surface">
                Add from library
              </h3>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">
                Pick up to {maxOthers} ready {maxOthers === 1 ? "file" : "files"}.
              </p>
            </div>
            <span className="tnum shrink-0 rounded-lg border border-outline bg-surface-muted px-2 py-1 text-[0.68rem] font-medium text-muted">
              {traces.length} / {OVERLAY_MAX_TRACES}
            </span>
          </div>

          {!libraryAvailable ? (
            <p className="mt-3 rounded-2xl border border-dashed border-outline px-4 py-4 text-xs leading-relaxed text-muted">
              Activity files from the library appear here when the library is
              available.
            </p>
          ) : readyFiles.length === 0 ? (
            <p className="mt-3 rounded-2xl border border-dashed border-outline px-4 py-4 text-xs leading-relaxed text-muted">
              No ready activity files yet.{" "}
              <Link
                href="/activities/files"
                className="font-medium text-secondary underline-offset-4 hover:underline"
              >
                Upload a file
              </Link>{" "}
              to compare it with this activity.
            </p>
          ) : (
            <ul className="mt-3 max-h-[18rem] space-y-1.5 overflow-y-auto pr-1">
              {readyFiles.map((file) => {
                const selected = activeIds.includes(file.id);
                return (
                  <li key={file.id}>
                    <button
                      type="button"
                      onClick={() => toggleFile(file.id)}
                      aria-pressed={selected}
                      disabled={!selected && atLimit}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50",
                        selected
                          ? "border-primary/40 bg-surface-muted"
                          : "border-outline bg-surface hover:bg-surface-muted/60",
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "grid size-5 shrink-0 place-items-center rounded-md border",
                          selected
                            ? "border-primary bg-primary text-on-primary"
                            : "border-outline-strong",
                        )}
                      >
                        {selected ? (
                          <Check className="size-3.5" strokeWidth={2.5} />
                        ) : null}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-on-surface">
                          {file.title}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-muted">
                          {fileMeta(file, unitSystem)}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
