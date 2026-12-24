"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Layers, LoaderCircle } from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ActivitySourcePicker } from "@/components/activities/activity-source-picker";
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
import { useActivitySourceEntries } from "@/hooks/use-activity-sources";
import { useProviderActivityStreamsMany } from "@/hooks/use-activity-streams";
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
import {
  activityFileSourceMeta,
  activityOverlayTrace,
  activitySourceKey,
  toActivitySourceOptions,
  type ActivitySourceChoice,
  type ActivitySourceOption,
} from "@/lib/activity-sources";
import type { ActivityDetail, ActivityStreams } from "@/lib/intervals/types";
import type { UnitSystem } from "@/lib/units";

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
 * first trace, and other activities, saved activities, or ready files can be
 * added to compare up to four workouts on one chart.
 */
export function ActivityOverlayPanel({
  activity,
  streams,
  unitSystem,
  activitiesEnabled = true,
}: {
  activity: ActivityDetail;
  streams: ActivityStreams;
  unitSystem: UnitSystem;
  /** False when no provider is connected, so only the open activity and files can load. */
  activitiesEnabled?: boolean;
}) {
  const overviewQuery = useActivityFilesOverview();
  const {
    activities: activityEntries,
    saved: savedEntries,
    activitiesPending,
    activitiesError,
    activitiesRetrying,
    activitiesRefetch,
  } = useActivitySourceEntries(activitiesEnabled);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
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
  const fileSources = useMemo<ActivitySourceChoice[]>(
    () =>
      readyFiles.map((file) => ({
        key: activitySourceKey("file", file.id),
        kind: "file",
        id: file.id,
        title: file.title,
        meta: activityFileSourceMeta(file, unitSystem),
        file,
      })),
    [readyFiles, unitSystem],
  );
  // The open activity is already the first trace, so it is left out of the lists.
  const otherEntries = useMemo(
    () =>
      [...activityEntries, ...savedEntries].filter(
        (source) => source.id !== activity.id,
      ),
    [activityEntries, savedEntries, activity.id],
  );
  const sourcesByKey = useMemo(() => {
    const map = new Map<string, ActivitySourceChoice>();
    for (const source of [...otherEntries, ...fileSources]) {
      map.set(source.key, source);
    }
    return map;
  }, [otherEntries, fileSources]);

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
  const selectedSources = useMemo(
    () =>
      selectedKeys
        .flatMap((key) => {
          const source = sourcesByKey.get(key);
          return source ? [source] : [];
        })
        .slice(0, maxOthers),
    [selectedKeys, sourcesByKey, maxOthers],
  );
  const activeKeys = useMemo(
    () => selectedSources.map((source) => source.key),
    [selectedSources],
  );
  const selectedFileIds = useMemo(
    () =>
      selectedSources
        .filter((source) => source.kind === "file" && source.file)
        .map((source) => source.id),
    [selectedSources],
  );
  const selectedActivityIds = useMemo(
    () =>
      selectedSources
        .filter((source) => source.kind !== "file" && source.activity)
        .map((source) => source.id),
    [selectedSources],
  );
  const fileStreams = useActivityFileStreamsMany(
    selectedFileIds,
    libraryAvailable && selectedFileIds.length > 0,
  );
  const activityStreams = useProviderActivityStreamsMany(
    selectedActivityIds,
    activitiesEnabled && selectedActivityIds.length > 0,
  );

  const traces = useMemo<OverlayTrace[]>(() => {
    const picked: OverlayTrace[] = [];
    let fileIndex = 0;
    let activityIndex = 0;
    for (const source of selectedSources) {
      if (source.kind === "file") {
        const payload = fileStreams.data[fileIndex];
        fileIndex += 1;
        if (!source.file || !payload) continue;
        const cleaned = cleanActivityStreams(payload.streams, {
          fixZeros: true,
          smoothSpikes: true,
          excludeStoppedTime: false,
        });
        picked.push({
          id: source.key,
          label: source.file.title,
          source: "library",
          sport: source.file.sport,
          startedAt: source.file.startedAt,
          durationSeconds:
            source.file.movingTimeSeconds ?? source.file.durationSeconds,
          distanceMeters: source.file.distanceMeters,
          averageHeartRate: source.file.averageHeartRate,
          averagePowerWatts: source.file.averagePowerWatts,
          streams: cleaned.streams,
        });
      } else {
        const payload = activityStreams.data[activityIndex];
        activityIndex += 1;
        if (!source.activity || !payload) continue;
        const cleaned = cleanActivityStreams(payload, {
          fixZeros: true,
          smoothSpikes: true,
          excludeStoppedTime: false,
        });
        picked.push(
          activityOverlayTrace(source.key, source.activity, cleaned.streams),
        );
      }
    }
    return currentTrace ? [currentTrace, ...picked] : picked;
  }, [
    selectedSources,
    fileStreams.data,
    activityStreams.data,
    currentTrace,
  ]);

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
  const activityOptions = useMemo<ActivitySourceOption[]>(
    () =>
      toActivitySourceOptions(
        otherEntries.filter((source) => source.kind === "activity"),
      ),
    [otherEntries],
  );
  const savedOptions = useMemo(
    () =>
      toActivitySourceOptions(
        otherEntries.filter((source) => source.kind === "saved"),
      ),
    [otherEntries],
  );
  const fileOptions = useMemo(
    () => toActivitySourceOptions(fileSources),
    [fileSources],
  );

  function toggleSource(key: string) {
    setSelectedKeys((current) => {
      if (current.includes(key)) return current.filter((item) => item !== key);
      const active = current
        .filter((item) => sourcesByKey.has(item))
        .slice(0, maxOthers);
      if (active.length >= maxOthers) return current;
      const next = sourcesByKey.get(key);
      if (!next) return current;
      // The same provider activity can be listed as both recent and saved.
      const withoutSameActivity =
        next.kind === "file"
          ? active
          : active.filter((item) => {
              const source = sourcesByKey.get(item);
              return !source || source.kind === "file" || source.id !== next.id;
            });
      return [...withoutSameActivity, key];
    });
  }

  function traceColor(key: string): string | null {
    const traceIndex = traces.findIndex((trace) => trace.id === key);
    if (traceIndex >= 0) return overlayColorVar(traceIndex);
    const sourceIndex = selectedSources.findIndex(
      (source) => source.key === key,
    );
    if (sourceIndex < 0) return null;
    return overlayColorVar(sourceIndex + (currentTrace ? 1 : 0));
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
            Compare this activity with your other activities, saved
            activities, or ready files from your library on one chart. Zero
            readings, dropouts, and spikes are corrected before drawing.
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
          The activity file library could not load. You can still compare your
          activities on the chart.
        </InlineAlert>
      ) : overview?.available === false ? (
        <InlineAlert tone="info" className="mt-3">
          {overview.message} Compare with your other activities, or upload
          files to the library to compare more.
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
          {fileStreams.isError || activityStreams.isError ? (
            <InlineAlert tone="error" className="mb-3">
              One or more workout streams could not load. Try again or remove
              the workout.
            </InlineAlert>
          ) : null}
          {((fileStreams.isPending && selectedFileIds.length > 0) ||
            (activityStreams.isPending && selectedActivityIds.length > 0)) &&
          selectedSources.length > 0 ? (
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
                Pick another metric, or add another activity or file.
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
                Add workouts
              </h3>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">
                Pick up to {maxOthers} more{" "}
                {maxOthers === 1 ? "workout" : "workouts"} to compare.
              </p>
            </div>
            <span className="tnum shrink-0 rounded-lg border border-outline bg-surface-muted px-2 py-1 text-[0.68rem] font-medium text-muted">
              {traces.length} / {OVERLAY_MAX_TRACES}
            </span>
          </div>

          <div className="mt-3">
            <span id="activity-overlay-pick-label" className="sr-only">
              Workout source
            </span>
            <ActivitySourcePicker
              idPrefix="activity-overlay-source"
              labelledBy="activity-overlay-pick-label"
              activities={activityOptions}
              saved={savedOptions}
              files={fileOptions}
              selectedKeys={activeKeys}
              onToggle={toggleSource}
              limit={maxOthers}
              activitiesEnabled={activitiesEnabled}
              savedEnabled={activitiesEnabled}
              activitiesPending={activitiesPending}
              activitiesError={
                activitiesError ? activitiesError.message : null
              }
              activitiesRetrying={activitiesRetrying}
              onRetryActivities={activitiesRefetch}
              filesPending={overviewQuery.isPending}
              filesAvailable={libraryAvailable}
              filesUnavailableMessage={
                overview?.available === false
                  ? overview.message
                  : "Your activity file library is not available on this deployment."
              }
              selectedColor={traceColor}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
