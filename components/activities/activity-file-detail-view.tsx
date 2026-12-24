"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  CircleAlert,
  Clock,
  Download,
  FileText,
  Gauge,
  HeartPulse,
  LoaderCircle,
  RefreshCw,
  RotateCcw,
  Trash2,
  TrendingUp,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { ActivityChart } from "@/components/activities/activity-chart";
import { ActivityCorrectionPanel } from "@/components/activities/activity-correction-panel";
import { ActivityMap } from "@/components/activities/activity-map";
import { ActivitySplits } from "@/components/activities/activity-splits";
import { DataError } from "@/components/app/data-error";
import { Button, buttonClassName } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { Skeleton } from "@/components/ui/skeleton";
import { SportTile } from "@/components/ui/sport-mark";
import {
  useActivityFileStreams,
  useActivityFileSummary,
  useDeleteActivityFile,
  useRetryActivityFile,
} from "@/hooks/use-activity-files";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import { ApiClientError } from "@/lib/api-client";
import {
  buildSplits,
  getRoutePoints,
  hasStreamData,
} from "@/lib/activity-analysis";
import {
  DEFAULT_ACTIVITY_CLEAN_OPTIONS,
  cleanActivityStreams,
  type ActivityCleanOptions,
} from "@/lib/activity-files/clean";
import {
  activityFileFormatLabel,
  activityFileStatusLabel,
  formatBytes,
  trainingLoadSourceLabel,
} from "@/lib/activity-files/format";
import type { ActivityFileSummary } from "@/lib/activity-files/types";
import {
  formatActivityDate,
  formatDayLong,
  getLocalTimeLabel,
} from "@/lib/calendar-format";
import { isValidDateKey } from "@/lib/date-keys";
import { getSportGroup, getSportLabel } from "@/lib/sports";
import {
  formatDistance,
  formatDuration,
  formatElevation,
  formatSpeed,
  type UnitSystem,
} from "@/lib/units";

const numberFormat = new Intl.NumberFormat("en-US");

type StatItem = { label: string; value: string; hint?: string };

function buildHeroStats(
  file: ActivityFileSummary,
  unitSystem: UnitSystem,
): StatItem[] {
  return [
    { label: "Distance", value: formatDistance(file.distanceMeters, unitSystem) },
    { label: "Moving time", value: formatDuration(file.movingTimeSeconds) },
    {
      label: "Training load",
      value:
        file.trainingLoad !== null ? String(Math.round(file.trainingLoad)) : "—",
      hint: trainingLoadSourceLabel(file.trainingLoadSource) ?? undefined,
    },
    {
      label: "Avg HR",
      value:
        file.averageHeartRate !== null
          ? `${Math.round(file.averageHeartRate)} bpm`
          : "—",
    },
  ];
}

function buildStatGroups(
  file: ActivityFileSummary,
  unitSystem: UnitSystem,
): {
  id: string;
  title: string;
  icon: LucideIcon;
  items: StatItem[];
}[] {
  const loadSource = trainingLoadSourceLabel(file.trainingLoadSource);
  const activity: StatItem[] = [
    { label: "Elapsed time", value: formatDuration(file.durationSeconds) },
    { label: "Moving time", value: formatDuration(file.movingTimeSeconds) },
    {
      label: "Avg speed",
      value: formatSpeed(file.averageSpeedMps, unitSystem),
    },
    {
      label: "Elevation gain",
      value: formatElevation(file.elevationGainMeters, unitSystem),
    },
    {
      label: "Calories",
      value: file.calories !== null ? `${Math.round(file.calories)} kcal` : "—",
    },
  ];
  const body: StatItem[] = [
    {
      label: "Avg HR",
      value:
        file.averageHeartRate !== null
          ? `${Math.round(file.averageHeartRate)} bpm`
          : "—",
    },
    {
      label: "Max HR",
      value:
        file.maxHeartRate !== null
          ? `${Math.round(file.maxHeartRate)} bpm`
          : "—",
    },
    {
      label: "Avg power",
      value:
        file.averagePowerWatts !== null
          ? `${Math.round(file.averagePowerWatts)} W`
          : "—",
    },
    {
      label: "Max power",
      value:
        file.maxPowerWatts !== null
          ? `${Math.round(file.maxPowerWatts)} W`
          : "—",
    },
  ];
  const storage: StatItem[] = [
    {
      label: "Training load",
      value:
        file.trainingLoad !== null
          ? file.trainingLoad.toFixed(1).replace(/\.0$/, "")
          : "—",
      hint: loadSource ?? undefined,
    },
    { label: "Format", value: activityFileFormatLabel(file) },
    { label: "Original size", value: formatBytes(file.fileSizeBytes) },
    {
      label: "Stream samples",
      value:
        file.sampleCount !== null ? numberFormat.format(file.sampleCount) : "—",
    },
    {
      label: "Stream blob",
      value: formatBytes(file.streamBytes),
      hint: "gzip in object storage",
    },
  ];
  return [
    { id: "activity", title: "Activity", icon: Gauge, items: activity },
    { id: "body", title: "Heart rate and power", icon: HeartPulse, items: body },
    { id: "storage", title: "Load and file", icon: TrendingUp, items: storage },
  ];
}

function DetailSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading activity file"
      className="space-y-6"
    >
      <span className="sr-only">Loading activity file...</span>
      <div aria-hidden="true" className="space-y-6">
        <div className="rounded-2xl surface-3d p-5 shadow-panel sm:p-7">
          <Skeleton className="h-4 w-28" rounded="md" />
          <div className="mt-6 flex items-start gap-4">
            <Skeleton className="size-12 shrink-0" rounded="2xl" />
            <div className="min-w-0 flex-1">
              <Skeleton className="h-3 w-24" rounded="full" />
              <Skeleton className="mt-3 h-6 w-64 max-w-full" rounded="md" />
              <Skeleton className="mt-2 h-3 w-48 max-w-full" rounded="md" />
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-24" rounded="2xl" />
          ))}
        </div>
        <div className="rounded-2xl surface-3d p-5 shadow-panel sm:p-6">
          <Skeleton className="h-5 w-28" rounded="md" />
          <Skeleton className="mt-4 h-28 w-full" rounded="2xl" />
          <Skeleton className="mt-4 h-28 w-full" rounded="2xl" />
        </div>
      </div>
    </div>
  );
}

function StreamsSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading stream charts"
      className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
    >
      <span className="sr-only">Loading stream charts...</span>
      <div aria-hidden="true">
        <Skeleton className="h-5 w-32" rounded="md" />
        <Skeleton className="mt-2 h-3 w-72 max-w-full" rounded="md" />
        <Skeleton className="mt-4 h-12 w-full" rounded="2xl" />
        <div className="mt-4 space-y-4">
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-28 w-full" rounded="2xl" />
          ))}
        </div>
      </div>
    </div>
  );
}

function NotFoundPanel() {
  return (
    <section
      aria-labelledby="activity-file-not-found"
      className="rounded-2xl surface-3d p-6 shadow-panel sm:p-8"
    >
      <h1
        id="activity-file-not-found"
        className="display-title text-[1.7rem] text-on-surface"
      >
        File not found
      </h1>
      <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
        This activity file does not exist or belongs to another zone2 account.
      </p>
      <div className="mt-5 flex flex-wrap gap-3">
        <Link href="/activities/files" className={buttonClassName()}>
          Back to activity files
        </Link>
        <Link
          href="/activities"
          className={buttonClassName({ variant: "outline" })}
        >
          All activities
        </Link>
      </div>
    </section>
  );
}

export function ActivityFileDetailView({ fileId }: { fileId: string }) {
  const router = useRouter();
  const unitSystem = useUnitSystem(false);
  const todayKey = useTodayKey();
  const summaryQuery = useActivityFileSummary(fileId);
  const streamsQuery = useActivityFileStreams(
    fileId,
    summaryQuery.data?.status === "ready",
  );
  const deleteMutation = useDeleteActivityFile();
  const retryMutation = useRetryActivityFile();

  const [cursorIndex, setCursorIndex] = useState<number | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [cleanOptions, setCleanOptions] = useState<ActivityCleanOptions>(
    DEFAULT_ACTIVITY_CLEAN_OPTIONS,
  );

  const file = summaryQuery.data ?? null;
  const streamsPayload = streamsQuery.data ?? null;
  const streams = streamsPayload?.streams ?? null;
  const cleaned = useMemo(
    () => (streams ? cleanActivityStreams(streams, cleanOptions) : null),
    [streams, cleanOptions],
  );
  const chartStreams = cleaned?.streams ?? streams;
  const splits = useMemo(
    () => buildSplits(chartStreams, unitSystem),
    [chartStreams, unitSystem],
  );
  const routePoints = useMemo(() => getRoutePoints(chartStreams), [chartStreams]);
  const hasStreams = hasStreamData(streams);
  const hasRoute = routePoints.length >= 2;

  const heroStats = useMemo(
    () => (file ? buildHeroStats(file, unitSystem) : []),
    [file, unitSystem],
  );
  const statGroups = useMemo(
    () => (file ? buildStatGroups(file, unitSystem) : []),
    [file, unitSystem],
  );

  if (summaryQuery.isPending) {
    return <DetailSkeleton />;
  }

  if (summaryQuery.isError) {
    if (
      summaryQuery.error instanceof ApiClientError &&
      summaryQuery.error.status === 404
    ) {
      return <NotFoundPanel />;
    }
    return (
      <DataError
        title="Could not load this activity file"
        error={summaryQuery.error}
        onRetry={() => void summaryQuery.refetch()}
        isRetrying={summaryQuery.isFetching}
      />
    );
  }

  if (!file) {
    return <NotFoundPanel />;
  }

  const day = file.startedAtLocal ? file.startedAtLocal.slice(0, 10) : null;
  const dateLabel =
    day && isValidDateKey(day)
      ? todayKey
        ? formatActivityDate(day, todayKey)
        : formatDayLong(day)
      : null;
  const timeLabel = file.startedAtLocal
    ? getLocalTimeLabel(file.startedAtLocal)
    : null;
  const group = getSportGroup(file.sport);
  const downloadHref = `/api/activity-files/${encodeURIComponent(fileId)}/original`;

  function handleDelete() {
    if (deleteMutation.isPending) return;
    deleteMutation.mutate(fileId, {
      onSuccess: () => {
        router.push("/activities/files");
      },
      onError: () => {
        setConfirmingDelete(false);
      },
    });
  }

  function handleRetry() {
    if (retryMutation.isPending) return;
    retryMutation.mutate(fileId);
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl surface-3d p-5 shadow-panel sm:p-7">
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/activities/files"
              className="inline-flex h-9 items-center gap-1.5 rounded-full px-2 text-sm font-semibold text-muted transition-colors hover:bg-surface-muted hover:text-on-surface"
            >
              <ArrowLeft aria-hidden="true" className="size-4" />
              Activity files
            </Link>

            <div className="flex flex-wrap items-center gap-2">
              <a
                href={downloadHref}
                download={file.fileName}
                className={buttonClassName({ variant: "outline", size: "sm" })}
              >
                <Download aria-hidden="true" className="size-4" />
                Download original
              </a>
              {confirmingDelete ? (
                <>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={handleDelete}
                    disabled={deleteMutation.isPending}
                  >
                    {deleteMutation.isPending ? (
                      <LoaderCircle
                        aria-hidden="true"
                        className="size-4 animate-spin"
                      />
                    ) : (
                      <Trash2 aria-hidden="true" className="size-4" />
                    )}
                    Delete file
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setConfirmingDelete(false)}
                    disabled={deleteMutation.isPending}
                  >
                    Cancel
                  </Button>
                </>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmingDelete(true)}
                  aria-label="Delete file"
                  className="text-muted hover:text-on-surface"
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                  <span className="hidden sm:inline">Delete</span>
                </Button>
              )}
            </div>
          </div>

          {deleteMutation.isError ? (
            <InlineAlert tone="error">
              {deleteMutation.error.message}
            </InlineAlert>
          ) : null}

          <div className="flex items-start gap-4">
            <SportTile group={group} size="lg" className="mt-0.5" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold text-on-surface">
                  {file.sport
                    ? getSportLabel(file.sport)
                    : activityFileStatusLabel(file.status)}
                </p>
                <span className="rounded-md border border-outline bg-surface-muted px-1.5 py-0.5 text-[0.68rem] font-medium leading-none text-muted">
                  {activityFileFormatLabel(file)}
                </span>
              </div>
              <h1 className="display-title mt-1.5 break-words text-[1.55rem] leading-tight text-on-surface sm:text-[1.85rem]">
                {file.title}
              </h1>
              <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
                {dateLabel ? (
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays
                      aria-hidden="true"
                      className="size-3.5 shrink-0"
                    />
                    <span className="tnum">{dateLabel}</span>
                  </span>
                ) : null}
                {timeLabel ? (
                  <span className="tnum inline-flex items-center gap-1.5">
                    <Clock aria-hidden="true" className="size-3.5 shrink-0" />
                    {timeLabel}
                  </span>
                ) : null}
                <span className="inline-flex min-w-0 items-center gap-1.5">
                  <FileText
                    aria-hidden="true"
                    className="size-3.5 shrink-0"
                  />
                  <span className="truncate">{file.fileName}</span>
                </span>
              </p>
            </div>
          </div>
        </div>
      </header>

      {retryMutation.isError ? (
        <InlineAlert tone="error">{retryMutation.error.message}</InlineAlert>
      ) : null}

      {file.status !== "ready" ? (
        <section
          aria-labelledby="activity-file-status-heading"
          className="rounded-2xl surface-3d p-5 shadow-panel sm:p-6"
        >
          {file.status === "failed" ? (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-error-container/60 text-on-error-container">
                  <CircleAlert aria-hidden="true" className="size-5" />
                </span>
                <div className="min-w-0">
                  <h2
                    id="activity-file-status-heading"
                    className="display-title text-[1.35rem] text-on-surface"
                  >
                    Processing failed
                  </h2>
                  <p className="mt-1 max-w-2xl text-sm leading-relaxed text-on-surface">
                    {file.errorMessage ?? "The file could not be processed."}
                  </p>
                  <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted">
                    The original file is kept. Fix the file and upload it
                    again, or delete this file.
                  </p>
                </div>
              </div>
              <Button
                onClick={handleRetry}
                disabled={retryMutation.isPending}
                className="shrink-0"
              >
                {retryMutation.isPending ? (
                  <LoaderCircle
                    aria-hidden="true"
                    className="size-4 animate-spin"
                  />
                ) : (
                  <RotateCcw aria-hidden="true" className="size-4" />
                )}
                {retryMutation.isPending ? "Retrying..." : "Retry processing"}
              </Button>
            </div>
          ) : (
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-muted text-secondary">
                <LoaderCircle
                  aria-hidden="true"
                  className="size-5 animate-spin"
                />
              </span>
              <div className="min-w-0">
                <h2
                  id="activity-file-status-heading"
                  className="display-title text-[1.35rem] text-on-surface"
                >
                  {file.status === "pending"
                    ? "Queued for processing"
                    : "Processing your file"}
                </h2>
                <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
                  Reading the file and building second-by-second streams. Large
                  files can take a few minutes. This page updates on its own;
                  you can close it and come back later.
                </p>
              </div>
            </div>
          )}
        </section>
      ) : null}

      {file.status === "ready" ? (
        <>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {heroStats.map((stat) => (
          <div
            key={stat.label}
            className="min-w-0 rounded-2xl surface-3d p-4 shadow-panel"
          >
            <dt className="truncate text-xs font-medium text-muted">
              {stat.label}
            </dt>
            <dd className="display-number mt-1.5 break-words text-[clamp(1.3rem,4.5vw,1.8rem)] leading-tight text-on-surface">
              {stat.value}
            </dd>
            {stat.hint ? (
              <dd className="mt-0.5 truncate text-[0.68rem] text-muted">
                {stat.hint}
              </dd>
            ) : null}
          </div>
        ))}
      </dl>

      <section
        aria-labelledby="activity-file-stats-heading"
        className="overflow-hidden rounded-2xl surface-3d shadow-panel"
      >
        <div className="px-5 pb-4 pt-5 sm:px-6">
          <h2
            id="activity-file-stats-heading"
            className="display-title text-[1.35rem] text-on-surface"
          >
            Stats
          </h2>
        </div>
        <div className="divide-y divide-outline border-t border-outline">
          {statGroups.map((statGroup) => {
            const Icon = statGroup.icon;
            return (
              <section
                key={statGroup.id}
                aria-labelledby={`file-stat-group-${statGroup.id}`}
                className="px-5 py-5 sm:px-6"
              >
                <div className="flex items-center gap-2">
                  <Icon aria-hidden="true" className="size-3.5 shrink-0 text-muted" />
                  <h3
                    id={`file-stat-group-${statGroup.id}`}
                    className="text-sm font-semibold text-on-surface"
                  >
                    {statGroup.title}
                  </h3>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                  {statGroup.items.map((item) => (
                    <div
                      key={item.label}
                      className="min-w-0 rounded-2xl bg-surface-container/45 px-3.5 py-3"
                    >
                      <dt className="truncate text-[0.62rem] font-semibold text-muted">
                        {item.label}
                      </dt>
                      <dd className="mt-1">
                        <span className="tnum block truncate text-[0.95rem] font-semibold text-on-surface">
                          {item.value}
                        </span>
                        {item.hint ? (
                          <span className="mt-0.5 block truncate text-[0.68rem] text-muted">
                            {item.hint}
                          </span>
                        ) : null}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            );
          })}
        </div>
      </section>
        </>
      ) : null}

      {file.status !== "ready" ? null : streamsQuery.isPending ? (
        <StreamsSkeleton />
      ) : streamsQuery.isError ? (
        <section
          aria-label="Stream data error"
          className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
        >
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[color-mix(in_oklab,var(--error)_35%,transparent)] bg-error-container/60 px-4 py-3 text-sm text-on-error-container"
          >
            <span>
              <span className="font-semibold">Stream data could not load.</span>{" "}
              {streamsQuery.error.message}
            </span>
            <button
              type="button"
              onClick={() => void streamsQuery.refetch()}
              disabled={streamsQuery.isFetching}
              className="inline-flex items-center gap-1.5 rounded-lg border border-current/30 px-3 py-1.5 text-xs font-semibold transition-colors hover:bg-error-container/50 disabled:opacity-60"
            >
              {streamsQuery.isFetching ? (
                <LoaderCircle
                  aria-hidden="true"
                  className="size-3.5 animate-spin"
                />
              ) : (
                <RefreshCw aria-hidden="true" className="size-3.5" />
              )}
              Try again
            </button>
          </div>
        </section>
      ) : hasStreams && chartStreams && streamsPayload ? (
        <>
          {cleaned ? (
            <ActivityCorrectionPanel
              report={cleaned.report}
              options={cleanOptions}
              onChange={setCleanOptions}
              unitSystem={unitSystem}
            />
          ) : null}

          <section
            aria-labelledby="file-streams-heading"
            className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
          >
            <div className="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
              <div className="min-w-0">
                <h2
                  id="file-streams-heading"
                  className="display-title text-[1.35rem] text-on-surface"
                >
                  Stream charts
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  Loaded on demand from a {formatBytes(streamsPayload.bytes)}{" "}
                  gzip blob holding{" "}
                  <span className="tnum">
                    {numberFormat.format(streamsPayload.originalLength)}
                  </span>{" "}
                  samples.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-outline bg-surface-muted px-2 py-1 text-[0.68rem] font-medium text-muted">
                <Zap aria-hidden="true" className="size-3.5" />
                gzip + JSON
              </span>
            </div>
            <ActivityChart
              streams={chartStreams}
              group={group}
              unitSystem={unitSystem}
              syncKey={`activity-file-streams-${fileId}`}
              cursorIndex={cursorIndex}
              onCursorIndexChange={setCursorIndex}
              highlightRange={null}
            />
          </section>

          {hasRoute ? (
            <section
              aria-labelledby="file-route-heading"
              className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
            >
              <h2
                id="file-route-heading"
                className="display-title mb-4 text-[1.35rem] text-on-surface"
              >
                Route
              </h2>
              <ActivityMap
                streams={chartStreams}
                cursorIndex={cursorIndex}
                highlightRange={null}
              />
            </section>
          ) : null}

          {splits.length > 0 ? (
            <section
              aria-labelledby="file-splits-heading"
              className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
            >
              <h2
                id="file-splits-heading"
                className="display-title mb-4 text-[1.35rem] text-on-surface"
              >
                Splits
              </h2>
              <ActivitySplits splits={splits} unitSystem={unitSystem} />
            </section>
          ) : null}
        </>
      ) : (
        <section
          aria-label="No stream data"
          className="rounded-xl border border-dashed border-outline-strong bg-surface px-5 py-5 sm:px-6"
        >
          <h2 className="text-sm font-semibold text-on-surface">
            No chart data recorded
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
            This file has too few samples to draw charts, a route, or splits.
            Stats above come from the file summary.
          </p>
        </section>
      )}
    </div>
  );
}
