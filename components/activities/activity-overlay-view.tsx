"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import { FileUp, Layers, LoaderCircle, Plus, X } from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ActivityFilesTabs } from "@/components/activities/activity-files-tabs";
import { ActivitySourcePicker } from "@/components/activities/activity-source-picker";
import { DataError } from "@/components/app/data-error";
import { ChartTooltipCard } from "@/components/fitness/chart-tooltip";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { MascotBadge } from "@/components/ui/mascot";
import {
  SegmentedControl,
  type SegmentedOption,
} from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useActivityFilesOverview,
  useActivityFileStreamsMany,
} from "@/hooks/use-activity-files";
import { useActivitySourceEntries } from "@/hooks/use-activity-sources";
import { useProviderActivityStreamsMany } from "@/hooks/use-activity-streams";
import { useUnitSystem } from "@/hooks/use-unit-system";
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
import {
  ACTIVITY_FILE_LIBRARY_ACCEPT,
  ACTIVITY_FILE_LIBRARY_MAX_LABEL,
  validateActivityFileLibraryFile,
} from "@/lib/activity-files/upload-rules";
import type { ActivityFileSummary } from "@/lib/activity-files/types";
import {
  activityFileSourceMeta,
  activityOverlayTrace,
  activitySourceKey,
  toActivitySourceOptions,
  type ActivitySourceChoice,
  type ActivitySourceOption,
} from "@/lib/activity-sources";
import { apiJson } from "@/lib/api-client";
import { getSportLabel } from "@/lib/sports";
import { formatDistance, formatDuration } from "@/lib/units";

const numberFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

type OverlayTooltipProps = {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: Record<string, number | null> }>;
  model: OverlayChartModel;
};

function OverlayTooltip({ active, payload, model }: OverlayTooltipProps) {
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

function OverlaySkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading activity files" className="space-y-5">
      <span className="sr-only">Loading activity files...</span>
      <div aria-hidden="true" className="space-y-5">
        <div className="rounded-2xl surface-3d p-5 shadow-panel sm:p-7">
          <Skeleton className="h-6 w-48" rounded="md" />
          <Skeleton className="mt-2 h-3 w-80 max-w-full" rounded="md" />
        </div>
        <div className="grid gap-5 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
          <Skeleton className="h-72 w-full" rounded="2xl" />
          <Skeleton className="h-80 w-full" rounded="2xl" />
        </div>
      </div>
    </div>
  );
}

export function ActivityOverlayView({
  activitiesEnabled = false,
}: {
  /** True when intervals.icu or Garmin is connected (both show as true in demo). */
  activitiesEnabled?: boolean;
}) {
  const unitSystem = useUnitSystem(false);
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
  const [uploaded, setUploaded] = useState<OverlayTrace[]>([]);
  const [metric, setMetric] = useState<OverlayMetricId>("heartrate");
  const [xMode, setXMode] = useState<OverlayXMode>("elapsed");
  const [uploadLabel, setUploadLabel] = useState("");
  const [chosenName, setChosenName] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
  const sourcesByKey = useMemo(() => {
    const map = new Map<string, ActivitySourceChoice>();
    for (const source of [...activityEntries, ...savedEntries, ...fileSources]) {
      map.set(source.key, source);
    }
    return map;
  }, [activityEntries, savedEntries, fileSources]);
  const selectedSources = useMemo(
    () =>
      selectedKeys.flatMap((key) => {
        const source = sourcesByKey.get(key);
        return source ? [source] : [];
      }),
    [selectedKeys, sourcesByKey],
  );
  const activeSourceKeys = useMemo(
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
        // Smooth spikes and fix drops automatically so overlaid lines are clean.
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
    return [...picked, ...uploaded].slice(0, OVERLAY_MAX_TRACES);
  }, [selectedSources, fileStreams.data, activityStreams.data, uploaded]);

  const totalSelected = selectedSources.length + uploaded.length;
  const atLimit = totalSelected >= OVERLAY_MAX_TRACES;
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
  const xOptions: readonly SegmentedOption<OverlayXMode>[] = OVERLAY_X_MODES.map(
    (item) => ({
      value: item.id,
      label: item.id === "percent" ? "% of total" : item.label,
    }),
  );
  const activityOptions = useMemo<ActivitySourceOption[]>(
    () => toActivitySourceOptions(activityEntries),
    [activityEntries],
  );
  const savedOptions = useMemo(
    () => toActivitySourceOptions(savedEntries),
    [savedEntries],
  );
  const fileOptions = useMemo(
    () => toActivitySourceOptions(fileSources),
    [fileSources],
  );

  function toggleSource(key: string) {
    setSelectedKeys((current) => {
      if (current.includes(key)) return current.filter((item) => item !== key);
      const active = current.filter((item) => sourcesByKey.has(item));
      if (active.length + uploaded.length >= OVERLAY_MAX_TRACES) return current;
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

  function removeTrace(trace: OverlayTrace) {
    if (trace.source === "upload") {
      setUploaded((current) => current.filter((item) => item.id !== trace.id));
    } else {
      setSelectedKeys((current) => current.filter((key) => key !== trace.id));
    }
  }

  function traceColor(key: string): string | null {
    const traceIndex = traces.findIndex((trace) => trace.id === key);
    if (traceIndex >= 0) return overlayColorVar(traceIndex);
    const sourceIndex = selectedSources.findIndex(
      (source) => source.key === key,
    );
    return sourceIndex >= 0 ? overlayColorVar(sourceIndex) : null;
  }

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (uploading) return;
    setUploadError(null);
    const file = fileInputRef.current?.files?.[0] ?? null;
    const error = validateActivityFileLibraryFile(
      file ? { name: file.name, size: file.size } : null,
    );
    if (error || !file) {
      setUploadError(error ?? "Choose a FIT, GPX, or TCX file to compare.");
      return;
    }
    if (atLimit) {
      setUploadError(
        `Remove a workout first. The overlay shows up to ${OVERLAY_MAX_TRACES} at once.`,
      );
      return;
    }
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file, file.name);
      const trimmed = uploadLabel.trim();
      if (trimmed.length > 0) form.append("label", trimmed);
      const data = await apiJson<{ trace: OverlayTrace }>(
        "/api/activity-files/overlay-trace",
        { method: "POST", body: form },
      );
      setUploaded((current) => [...current, data.trace]);
      setUploadLabel("");
      setChosenName(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (uploadFailure) {
      setUploadError(
        uploadFailure instanceof Error
          ? uploadFailure.message
          : "The file could not be read. Try again.",
      );
    } finally {
      setUploading(false);
    }
  }

  const header = (
    <section
      aria-labelledby="overlay-heading"
      className="rounded-2xl surface-3d p-5 shadow-panel sm:p-7"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1
            id="overlay-heading"
            className="display-title text-[1.55rem] leading-tight text-on-surface sm:text-[1.85rem]"
          >
            Workout overlay
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
            Stack up to {OVERLAY_MAX_TRACES} workouts on one chart to track
            fitness progression, or add a file from another athlete to compare
            traces. Lines are aligned by elapsed time, distance, or percent of
            the total.
          </p>
        </div>
        <MascotBadge
          pose="run"
          size={40}
          className="hidden shrink-0 sm:inline-grid"
        />
      </div>
    </section>
  );

  if (overviewQuery.isPending) {
    return (
      <div className="space-y-5 sm:space-y-6">
        <ActivityFilesTabs />
        <OverlaySkeleton />
      </div>
    );
  }

  if (overviewQuery.isError) {
    return (
      <div className="space-y-5 sm:space-y-6">
        <ActivityFilesTabs />
        <DataError
          title="Could not load your activity files"
          error={overviewQuery.error}
          onRetry={() => void overviewQuery.refetch()}
          isRetrying={overviewQuery.isFetching}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <ActivityFilesTabs />
      {header}

      {!libraryAvailable ? (
        <InlineAlert tone="info">
          {overview?.available === false
            ? `${overview.message} `
            : "Your activity file library is not available on this deployment. "}
          You can still overlay your activities and compare a file from
          another athlete below.
        </InlineAlert>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,21rem)_minmax(0,1fr)]">
        <div className="space-y-5">
          <section
            aria-labelledby="overlay-pick-heading"
            className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
          >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2
                    id="overlay-pick-heading"
                    className="display-title text-[1.35rem] text-on-surface"
                  >
                    Workouts
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    Pick up to {OVERLAY_MAX_TRACES} activities, saved
                    activities, or ready files.
                  </p>
                </div>
                <span className="tnum shrink-0 rounded-lg border border-outline bg-surface-muted px-2 py-1 text-[0.68rem] font-medium text-muted">
                  {totalSelected} / {OVERLAY_MAX_TRACES}
                </span>
              </div>

              <div className="mt-3">
                <span id="overlay-pick-label" className="sr-only">
                  Workout source
                </span>
                <ActivitySourcePicker
                  idPrefix="overlay-source"
                  labelledBy="overlay-pick-label"
                  activities={activityOptions}
                  saved={savedOptions}
                  files={fileOptions}
                  selectedKeys={activeSourceKeys}
                  onToggle={toggleSource}
                  limit={Math.max(0, OVERLAY_MAX_TRACES - uploaded.length)}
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
            </section>

          <section
            aria-labelledby="overlay-compare-heading"
            className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
          >
            <h2
              id="overlay-compare-heading"
              className="display-title text-[1.35rem] text-on-surface"
            >
              Compare another athlete
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Add a FIT, GPX, or TCX file from a friend or coach. It is parsed
              for this chart only and is not saved to your library.
            </p>
            <form onSubmit={handleUpload} className="mt-3 space-y-3" noValidate>
              <div>
                <input
                  ref={fileInputRef}
                  id="overlay-compare-input"
                  type="file"
                  accept={ACTIVITY_FILE_LIBRARY_ACCEPT}
                  onChange={(event) =>
                    setChosenName(event.target.files?.[0]?.name ?? null)
                  }
                  className="peer sr-only"
                  aria-describedby="overlay-compare-hint"
                />
                <label
                  htmlFor="overlay-compare-input"
                  className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-outline-strong bg-surface-container/35 px-4 py-4 text-center text-sm text-on-surface transition-colors hover:bg-surface-muted peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring"
                >
                  <FileUp
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted"
                  />
                  <span className="truncate">
                    {chosenName ?? "Choose a file to compare"}
                  </span>
                </label>
                <p
                  id="overlay-compare-hint"
                  className="mt-1.5 text-xs leading-relaxed text-muted"
                >
                  Up to {ACTIVITY_FILE_LIBRARY_MAX_LABEL}, optionally .gz.
                </p>
              </div>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-muted">
                  Athlete or label (optional)
                </span>
                <input
                  type="text"
                  value={uploadLabel}
                  maxLength={80}
                  onChange={(event) => setUploadLabel(event.target.value)}
                  placeholder="For example: Alex tempo run"
                  className="h-9 w-full rounded-lg border border-outline-strong bg-surface px-3 text-sm text-on-surface placeholder:text-muted transition-colors hover:border-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                />
              </label>
              <Button
                type="submit"
                variant="outline"
                size="sm"
                disabled={uploading || atLimit}
              >
                {uploading ? (
                  <LoaderCircle
                    aria-hidden="true"
                    className="size-4 animate-spin"
                  />
                ) : (
                  <Plus aria-hidden="true" className="size-4" />
                )}
                {uploading ? "Reading file..." : "Add to overlay"}
              </Button>
              {uploadError ? (
                <InlineAlert tone="error">{uploadError}</InlineAlert>
              ) : null}
            </form>
          </section>
        </div>

        <div className="min-w-0 space-y-5">
          <section
            aria-labelledby="overlay-chart-heading"
            className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
              <div className="min-w-0">
                <h2
                  id="overlay-chart-heading"
                  className="display-title text-[1.35rem] text-on-surface"
                >
                  Overlay chart
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  Zero readings, dropouts, and spikes are corrected before
                  drawing. Hover a point to compare values.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <span
                    id="overlay-metric-label"
                    className="text-xs font-medium text-muted"
                  >
                    Metric
                  </span>
                  <SegmentedControl
                    name="overlayMetric"
                    value={metric}
                    options={metricOptions}
                    onChange={setMetric}
                    labelledBy="overlay-metric-label"
                  />
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <span
                  id="overlay-x-label"
                  className="text-xs font-medium text-muted"
                >
                  X axis
                </span>
                <SegmentedControl
                  name="overlayX"
                  value={effectiveXMode}
                  options={xOptions}
                  onChange={setXMode}
                  labelledBy="overlay-x-label"
                />
              </div>
              {xMode === "distance" && !supportsDistance ? (
                <span className="text-xs text-muted">
                  No distance recorded yet. Showing time.
                </span>
              ) : null}
            </div>

            {fileStreams.isError || activityStreams.isError ? (
              <InlineAlert tone="error" className="mt-4">
                One or more workout streams could not load. Try again or remove
                the workout.
              </InlineAlert>
            ) : ((fileStreams.isPending && selectedFileIds.length > 0) ||
                (activityStreams.isPending && selectedActivityIds.length > 0)) &&
              selectedSources.length > 0 ? (
              <div
                role="status"
                className="mt-4 flex h-[300px] items-center justify-center gap-2 rounded-2xl border border-dashed border-outline text-sm text-muted sm:h-[360px]"
              >
                <LoaderCircle
                  aria-hidden="true"
                  className="size-4 animate-spin"
                />
                Loading workout streams...
              </div>
            ) : traces.length === 0 ? (
              <div className="mt-4 flex flex-col items-center justify-center rounded-2xl border border-dashed border-outline px-5 py-10 text-center">
                <Layers aria-hidden="true" className="size-6 text-muted" />
                <p className="mt-3 text-sm font-semibold text-on-surface">
                  Nothing to overlay yet
                </p>
                <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted">
                  Choose at least two workouts from your activities, saved
                  activities, or files, or add a file from another athlete, to
                  see their traces on one chart.
                </p>
              </div>
            ) : !chart.hasData ? (
              <div className="mt-4 rounded-2xl border border-dashed border-outline px-5 py-10 text-center">
                <p className="text-sm font-semibold text-on-surface">
                  No {metric === "speed" ? "pace or speed" : metric} data in these workouts
                </p>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  Pick another metric or choose different workouts.
                </p>
              </div>
            ) : (
              <>
                <div className="summary-chart mt-3 h-[300px] w-full sm:h-[360px]">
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
                <p className="mt-2 text-xs leading-relaxed text-muted">
                  {chart.pace
                    ? "Pace is shown as time per distance, so lower values are faster."
                    : `Values are shown in ${chart.yUnit}. The x axis is ${chart.xUnit}.`}
                </p>
              </>
            )}
          </section>

          {traces.length > 0 ? (
            <section
              aria-labelledby="overlay-traces-heading"
              className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
            >
              <h2
                id="overlay-traces-heading"
                className="display-title text-[1.35rem] text-on-surface"
              >
                Workouts in this overlay
              </h2>
              <ul className="mt-3 divide-y divide-outline rounded-2xl border border-outline">
                {traces.map((trace, index) => (
                  <li
                    key={trace.id}
                    className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3"
                  >
                    <span
                      aria-hidden="true"
                      className="size-3 shrink-0 rounded-full"
                      style={{ backgroundColor: overlayColorVar(index) }}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-on-surface">
                        <span className="break-words">{trace.label}</span>
                        {trace.source === "upload" ? (
                          <span className="rounded-md border border-outline bg-surface-muted px-1.5 py-0.5 text-[0.65rem] font-medium leading-none text-muted">
                            Uploaded
                          </span>
                        ) : null}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-muted">
                        {[
                          trace.sport ? getSportLabel(trace.sport) : null,
                          `Distance ${formatDistance(trace.distanceMeters, unitSystem)}`,
                          formatDuration(trace.durationSeconds),
                          `Avg HR ${
                            trace.averageHeartRate !== null
                              ? `${Math.round(trace.averageHeartRate)} bpm`
                              : "—"
                          }`,
                          `Avg power ${
                            trace.averagePowerWatts !== null
                              ? `${numberFormat.format(trace.averagePowerWatts)} W`
                              : "—"
                          }`,
                        ].join(" · ")}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeTrace(trace)}
                      aria-label={`Remove ${trace.label} from overlay`}
                      className="grid size-8 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      <X aria-hidden="true" className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
