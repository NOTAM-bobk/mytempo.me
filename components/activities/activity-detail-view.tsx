"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  ArrowLeft,
  Bookmark,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  CloudSun,
  Footprints,
  Gauge,
  HeartPulse,
  Link2,
  LoaderCircle,
  Pencil,
  RefreshCw,
  StickyNote,
  TrendingUp,
  Watch,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { ActivityCustomMetricsPanel } from "@/components/activities/activity-custom-metrics-panel";
import { ActivityNotesPanel } from "@/components/activities/activity-notes-panel";
import { ActivityIntervals } from "@/components/activities/activity-intervals";
import { ActivityOverlayPanel } from "@/components/activities/activity-overlay-panel";
import { ActivityGearCard } from "@/components/activities/activity-gear-card";
import { ActivitySplits } from "@/components/activities/activity-splits";
import { ActivityWeatherCard } from "@/components/activities/activity-weather-card";
import { ActivityZonesPace } from "@/components/activities/activity-zones";
import { DataError } from "@/components/app/data-error";
import { Button, buttonClassName } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { LimitedBadge } from "@/components/ui/limited-badge";
import { inputClassName } from "@/components/ui/secret-input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { SportTile } from "@/components/ui/sport-mark";
import {
  useActivitiesAround,
  useActivityDetail,
  useActivityIntervals,
  useActivityStreams,
} from "@/hooks/use-activity-detail";
import { useUpdateActivity } from "@/hooks/use-activity-notes";
import { useSavedActivities } from "@/hooks/use-saved-activities";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import { ApiClientError } from "@/lib/api-client";
import { computeAerobicDecoupling } from "@/lib/activity-analytics";
import {
  buildSplits,
  getRoutePoints,
  getStreamMaximums,
  hasStreamData,
  resolveIntervalRange,
} from "@/lib/activity-analysis";
import {
  buildHeroStats,
  buildStatGroups,
  formatIntervalType,
  getIntervalName,
  resolveAdjacentActivities,
  type DetailStatGroup,
} from "@/lib/activity-detail";
import { detectAutoIntervals } from "@/lib/auto-intervals";
import { getActivityDateKey } from "@/lib/calendar";
import {
  formatActivityDate,
  formatDayLong,
  getLocalTimeLabel,
} from "@/lib/calendar-format";
import {
  ACTIVITY_DESCRIPTION_MAX_LENGTH,
  ACTIVITY_NAME_MAX_LENGTH,
} from "@/lib/activity-notes";
import type { ActivityStreams, ActivitySummary } from "@/lib/intervals/types";
import { toSavedActivityDraftFromDetail } from "@/lib/saved-activities";
import { getSportGroup, getSportLabel } from "@/lib/sports";
import {
  formatDistanceShort,
  type UnitSystem,
} from "@/lib/units";
import { cn } from "@/lib/utils";

// Analytics, stream charts, and the Leaflet route map are heavy chunks. Load
// each one on demand so the activity header and stats show right away.
function AnalyticsLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading activity analytics"
      className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
    >
      <span className="sr-only">Loading activity analytics...</span>
      <Skeleton className="h-5 w-36" rounded="md" />
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <Skeleton className="h-20 w-full" rounded="xl" />
        <Skeleton className="h-20 w-full" rounded="xl" />
        <Skeleton className="h-20 w-full" rounded="xl" />
      </div>
    </div>
  );
}

function ChartLoading() {
  return (
    <div aria-busy="true" aria-label="Loading stream charts" className="space-y-4">
      <span className="sr-only">Loading stream charts...</span>
      <Skeleton className="h-12 w-full" rounded="2xl" />
      <Skeleton className="h-28 w-full" rounded="2xl" />
      <Skeleton className="h-28 w-full" rounded="2xl" />
    </div>
  );
}

function MapLoading() {
  return (
    <div aria-busy="true" aria-label="Loading route map">
      <span className="sr-only">Loading route map...</span>
      <Skeleton className="h-72 w-full" rounded="2xl" />
    </div>
  );
}

const ActivityAnalytics = dynamic(
  () =>
    import("@/components/activities/activity-analytics").then(
      (mod) => mod.ActivityAnalytics,
    ),
  { loading: () => <AnalyticsLoading /> },
);

const ActivityChart = dynamic(
  () =>
    import("@/components/activities/activity-chart").then(
      (mod) => mod.ActivityChart,
    ),
  { loading: () => <ChartLoading /> },
);

const ActivityMap = dynamic(
  () =>
    import("@/components/activities/activity-map").then(
      (mod) => mod.ActivityMap,
    ),
  { loading: () => <MapLoading /> },
);

const GROUP_ICONS: Record<DetailStatGroup["id"], LucideIcon> = {
  overview: Gauge,
  heartRate: HeartPulse,
  power: Zap,
  form: Footprints,
  environment: CloudSun,
  load: TrendingUp,
};

type CopyState = "idle" | "copied" | "error";

type IntervalSource = "watch" | "auto";

const INTERVAL_SOURCE_OPTIONS: readonly {
  value: IntervalSource;
  label: string;
}[] = [
  { value: "watch", label: "Watch intervals" },
  { value: "auto", label: "Auto intervals" },
];

/** First GPS point in the streams, used as the place for activity weather. */
function firstRoutePoint(
  streams: ActivityStreams | null,
): { latitude: number; longitude: number } | null {
  if (!streams) return null;
  for (let index = 0; index < streams.latitude.length; index += 1) {
    const latitude = streams.latitude[index];
    const longitude = streams.longitude[index];
    if (
      typeof latitude === "number" &&
      typeof longitude === "number" &&
      Number.isFinite(latitude) &&
      Number.isFinite(longitude) &&
      Math.abs(latitude) <= 90 &&
      Math.abs(longitude) <= 180
    ) {
      return { latitude, longitude };
    }
  }
  return null;
}

function ActivityDetailSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading activity"
      className="space-y-6 sm:space-y-8"
    >
      <span className="sr-only">Loading activity...</span>
      <div aria-hidden="true" className="space-y-6 sm:space-y-8">
        <div className="rounded-2xl surface-3d p-5 shadow-panel sm:p-7">
          <div className="flex items-center justify-between gap-3">
            <Skeleton className="h-4 w-24" rounded="md" />
            <div className="flex gap-2">
              <Skeleton className="size-9" rounded="full" />
              <Skeleton className="size-9" rounded="full" />
              <Skeleton className="h-9 w-28" rounded="full" />
            </div>
          </div>
          <div className="mt-6 flex items-start gap-4">
            <Skeleton className="size-12 shrink-0" rounded="2xl" />
            <div className="min-w-0 flex-1">
              <Skeleton className="h-3 w-20" rounded="full" />
              <Skeleton className="mt-3 h-4 w-56 max-w-full" rounded="md" />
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
          <div className="mt-4 space-y-4">
            {Array.from({ length: 3 }, (_, index) => (
              <Skeleton key={index} className="h-28 w-full" rounded="2xl" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function SectionError({
  title,
  error,
  onRetry,
  isRetrying,
}: {
  title: string;
  error: Error;
  onRetry: () => void;
  isRetrying: boolean;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[color-mix(in_oklab,var(--error)_35%,transparent)] bg-error-container/60 px-4 py-3 text-sm text-on-error-container"
    >
      <span>
        <span className="font-semibold">{title}.</span> {error.message}
      </span>
      <button
        type="button"
        onClick={onRetry}
        disabled={isRetrying}
        className="inline-flex items-center gap-1.5 rounded-lg border border-current/30 px-3 py-1.5 text-xs font-semibold transition-colors hover:bg-error-container/50 disabled:opacity-60"
      >
        {isRetrying ? (
          <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />
        ) : (
          <RefreshCw aria-hidden="true" className="size-3.5" />
        )}
        Try again
      </button>
    </div>
  );
}

function IntervalsSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading intervals"
      className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
    >
      <span className="sr-only">Loading intervals...</span>
      <div aria-hidden="true">
        <Skeleton className="h-5 w-28" rounded="md" />
        <Skeleton className="mt-2 h-3 w-64 max-w-full" rounded="md" />
        <div className="mt-4 space-y-2">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-12 w-full" rounded="xl" />
          ))}
        </div>
      </div>
    </div>
  );
}

function NotFoundPanel() {
  return (
    <section
      aria-labelledby="activity-not-found"
      className="rounded-2xl surface-3d p-6 shadow-panel sm:p-8"
    >
      <h1
        id="activity-not-found"
        className="display-title text-[1.7rem] text-on-surface"
      >
        Activity not found
      </h1>
      <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
        This activity does not exist or is not visible to the connected
        intervals.icu account.
      </p>
      <div className="mt-5 flex flex-wrap gap-3">
        <Link href="/activities" className={buttonClassName()}>
          Back to activities
        </Link>
        <Link
          href="/calendar"
          className={buttonClassName({ variant: "outline" })}
        >
          Open calendar
        </Link>
      </div>
    </section>
  );
}

function ActivityNavCard({
  activity,
  direction,
  unitSystem,
  todayKey,
}: {
  activity: ActivitySummary;
  direction: "previous" | "next";
  unitSystem: UnitSystem;
  todayKey: string | null;
}) {
  const day = getActivityDateKey(activity);
  const dateLabel = day
    ? todayKey
      ? formatActivityDate(day, todayKey)
      : formatDayLong(day)
    : null;
  const meta = [
    getSportLabel(activity.type),
    dateLabel,
    activity.distanceMeters !== null
      ? formatDistanceShort(activity.distanceMeters, unitSystem)
      : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Link
      href={`/activities/${encodeURIComponent(activity.id)}`}
      className={cn(
        "group flex min-w-0 items-center gap-3 bg-surface p-4 rounded-xl shadow-panel transition-colors hover:bg-surface-muted",
        direction === "next" && "sm:flex-row-reverse sm:text-right",
      )}
    >
      {direction === "previous" ? (
        <ChevronLeft
          aria-hidden="true"
          className="size-5 shrink-0 text-muted transition-colors group-hover:text-on-surface"
        />
      ) : (
        <ChevronRight
          aria-hidden="true"
          className="size-5 shrink-0 text-muted transition-colors group-hover:text-on-surface"
        />
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-medium text-muted">
          {direction === "previous" ? "Previous activity" : "Next activity"}
        </span>
        <span className="mt-1 block truncate text-sm font-semibold text-on-surface">
          {activity.name}
        </span>
        {meta ? (
          <span className="mt-0.5 block truncate text-xs text-muted">
            {meta}
          </span>
        ) : null}
      </span>
    </Link>
  );
}

export function ActivityDetailView({
  activityId,
  readOnly = false,
}: {
  activityId: string;
  /** Demo sessions are read-only. */
  readOnly?: boolean;
}) {
  const unitSystem = useUnitSystem();
  const todayKey = useTodayKey();
  const detailQuery = useActivityDetail(activityId);
  const updateActivity = useUpdateActivity(activityId);
  const aroundQuery = useActivitiesAround(activityId);
  const savedActivities = useSavedActivities();
  const detail = detailQuery.data;
  const enabled = Boolean(detail && !detail.limited);
  const intervalsQuery = useActivityIntervals(activityId, enabled);
  const streamsQuery = useActivityStreams(activityId, enabled);

  const [intervalSource, setIntervalSource] = useState<IntervalSource>("watch");
  const [selectedIntervalIndex, setSelectedIntervalIndex] = useState<
    number | null
  >(null);
  const [cursorIndex, setCursorIndex] = useState<number | null>(null);
  const [copyState, setCopyState] = useState<CopyState>("idle");
  const copyTimerRef = useRef<number | null>(null);
  const [notesOpen, setNotesOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [descriptionDraft, setDescriptionDraft] = useState("");
  const [editError, setEditError] = useState<string | null>(null);

  useEffect(
    () => () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    },
    [],
  );

  const streams = streamsQuery.data ?? null;
  const weatherPoint = firstRoutePoint(streams);
  const watchIntervals = intervalsQuery.data ?? [];
  const autoIntervals = useMemo(
    () =>
      streams && detail
        ? detectAutoIntervals({
            streams,
            sportGroup: getSportGroup(detail.type),
            ftpWatts: detail.ftpWatts,
            weightedAverageWatts: detail.weightedAverageWatts,
            maxHeartRate: detail.maxHeartRate,
          })
        : [],
    [detail, streams],
  );
  // Use auto intervals by default when the watch recorded none.
  const effectiveIntervalSource: IntervalSource =
    intervalSource === "watch" &&
    watchIntervals.length === 0 &&
    autoIntervals.length > 0
      ? "auto"
      : intervalSource;
  const intervals =
    effectiveIntervalSource === "auto" ? autoIntervals : watchIntervals;
  const safeSelectedIndex =
    selectedIntervalIndex !== null &&
    selectedIntervalIndex >= 0 &&
    selectedIntervalIndex < intervals.length
      ? selectedIntervalIndex
      : null;
  const selectedInterval =
    safeSelectedIndex !== null ? intervals[safeSelectedIndex] ?? null : null;

  const streamMaximums = useMemo(() => getStreamMaximums(streams), [streams]);
  const streamDecoupling = useMemo(
    () =>
      detail && detail.decouplingPercent === null
        ? computeAerobicDecoupling(streams)
        : null,
    [detail, streams],
  );
  const statsDetail = useMemo(
    () =>
      detail && streamDecoupling !== null
        ? { ...detail, decouplingPercent: streamDecoupling }
        : detail,
    [detail, streamDecoupling],
  );
  const heroStats = useMemo(
    () => (detail ? buildHeroStats(detail, unitSystem) : []),
    [detail, unitSystem],
  );
  const statGroups = useMemo(
    () =>
      statsDetail
        ? buildStatGroups(statsDetail, unitSystem, streamMaximums)
        : [],
    [statsDetail, streamMaximums, unitSystem],
  );
  const splits = useMemo(
    () => buildSplits(streams, unitSystem),
    [streams, unitSystem],
  );
  const routePoints = useMemo(() => getRoutePoints(streams), [streams]);
  const hasRoute = routePoints.length >= 2;
  const hasStreams = hasStreamData(streams);
  const highlightRange = useMemo(
    () =>
      selectedInterval && streams
        ? resolveIntervalRange(selectedInterval, streams)
        : null,
    [selectedInterval, streams],
  );
  const highlightLabel =
    selectedInterval && safeSelectedIndex !== null
      ? `interval ${safeSelectedIndex + 1}${
          getIntervalName(selectedInterval, safeSelectedIndex) ===
          `Interval ${safeSelectedIndex + 1}`
            ? ""
            : ` · ${getIntervalName(selectedInterval, safeSelectedIndex)}`
        }`
      : null;

  const adjacent = useMemo(
    () =>
      resolveAdjacentActivities(
        aroundQuery.data ?? [],
        activityId,
        detail?.startDateLocal ?? null,
        detail?.startDate ?? null,
      ),
    [
      activityId,
      aroundQuery.data,
      detail?.startDate,
      detail?.startDateLocal,
    ],
  );

  async function handleCopyLink() {
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard is not available.");
      }
      await navigator.clipboard.writeText(window.location.href);
      setCopyState("copied");
    } catch {
      setCopyState("error");
    }
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopyState("idle");
      copyTimerRef.current = null;
    }, 2_200);
  }

  function handleSelectInterval(index: number) {
    setSelectedIntervalIndex((previous) =>
      previous === index ? null : index,
    );
  }

  function handleIntervalSourceChange(next: IntervalSource) {
    setIntervalSource(next);
    setSelectedIntervalIndex(null);
  }

  function handleClearHighlight() {
    setSelectedIntervalIndex(null);
  }

  function openEdit() {
    if (!detail) return;
    setNameDraft(detail.name);
    setDescriptionDraft(detail.description ?? "");
    setEditError(null);
    setEditing(true);
  }

  function cancelEdit() {
    setEditing(false);
    setEditError(null);
  }

  async function handleSaveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (updateActivity.isPending) return;
    setEditError(null);
    try {
      await updateActivity.mutateAsync({
        name: nameDraft,
        description: descriptionDraft,
      });
      setEditing(false);
    } catch (caught) {
      setEditError(
        caught instanceof Error
          ? caught.message
          : "Could not save changes. Try again.",
      );
    }
  }

  if (detailQuery.isPending) {
    return <ActivityDetailSkeleton />;
  }

  if (detailQuery.isError) {
    if (
      detailQuery.error instanceof ApiClientError &&
      detailQuery.error.status === 404
    ) {
      return <NotFoundPanel />;
    }
    return (
      <DataError
        title="Could not load this activity"
        error={detailQuery.error}
        onRetry={() => void detailQuery.refetch()}
        isRetrying={detailQuery.isFetching}
      />
    );
  }

  if (!detail) {
    return <NotFoundPanel />;
  }

  const group = getSportGroup(detail.type);
  const dayKey = getActivityDateKey(detail);
  const dateLabel = dayKey
    ? todayKey
      ? formatActivityDate(dayKey, todayKey)
      : formatDayLong(dayKey)
    : null;
  const timeLabel = getLocalTimeLabel(detail.startDateLocal);
  const sportLabel = detail.limited
    ? "Strava"
    : getSportLabel(detail.type);
  const isSaved = savedActivities.isSaved(detail.id);

  const badgeLabels: string[] = [];
  const subTypeLabel = formatIntervalType(detail.subType);
  if (subTypeLabel) badgeLabels.push(subTypeLabel);
  if (detail.race) badgeLabels.push("Race");
  if (detail.trainer) badgeLabels.push("Trainer");
  if (detail.commute) badgeLabels.push("Commute");
  const badges = [...new Set(badgeLabels)];

  const showStreamsSkeleton = enabled && streamsQuery.isPending;
  const showStreamsError = enabled && streamsQuery.isError;
  const showIntervalsSkeleton = enabled && intervalsQuery.isPending;
  const showIntervalsError = enabled && intervalsQuery.isError;

  return (
    <div className="space-y-6 sm:space-y-8">
      <header className="rounded-2xl surface-3d p-5 shadow-panel sm:p-7">
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/activities"
              className="inline-flex h-9 items-center gap-1.5 rounded-full px-2 text-sm font-semibold text-muted transition-colors hover:bg-surface-muted hover:text-on-surface"
            >
              <ArrowLeft aria-hidden="true" className="size-4" />
              Activities
            </Link>

            <div className="flex flex-wrap items-center gap-2">
              {adjacent.previous ? (
                <Link
                  href={`/activities/${encodeURIComponent(adjacent.previous.id)}`}
                  aria-label={`Previous activity: ${adjacent.previous.name}`}
                  title={`Previous: ${adjacent.previous.name}`}
                  className={buttonClassName({
                    variant: "outline",
                    size: "sm",
                    className: "w-9 px-0",
                  })}
                >
                  <ChevronLeft aria-hidden="true" className="size-4" />
                </Link>
              ) : (
                <span
                  aria-disabled="true"
                  title="No older activity"
                  className={cn(
                    buttonClassName({
                      variant: "outline",
                      size: "sm",
                      className: "w-9 px-0",
                    }),
                    "pointer-events-none opacity-40",
                  )}
                >
                  <ChevronLeft aria-hidden="true" className="size-4" />
                </span>
              )}
              {adjacent.next ? (
                <Link
                  href={`/activities/${encodeURIComponent(adjacent.next.id)}`}
                  aria-label={`Next activity: ${adjacent.next.name}`}
                  title={`Next: ${adjacent.next.name}`}
                  className={buttonClassName({
                    variant: "outline",
                    size: "sm",
                    className: "w-9 px-0",
                  })}
                >
                  <ChevronRight aria-hidden="true" className="size-4" />
                </Link>
              ) : (
                <span
                  aria-disabled="true"
                  title="No newer activity"
                  className={cn(
                    buttonClassName({
                      variant: "outline",
                      size: "sm",
                      className: "w-9 px-0",
                    }),
                    "pointer-events-none opacity-40",
                  )}
                >
                  <ChevronRight aria-hidden="true" className="size-4" />
                </span>
              )}
              {!detail.limited ? (
                <button
                  type="button"
                  onClick={() =>
                    savedActivities.toggle(toSavedActivityDraftFromDetail(detail))
                  }
                  aria-pressed={isSaved}
                  aria-label={
                    isSaved
                      ? "Remove from saved activities"
                      : "Save this activity"
                  }
                  className={buttonClassName({ variant: "outline", size: "sm" })}
                >
                  <Bookmark
                    aria-hidden="true"
                    className={cn("size-4", isSaved && "fill-current")}
                  />
                  <span className="hidden sm:inline">
                    {isSaved ? "Saved" : "Save"}
                  </span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => void handleCopyLink()}
                aria-label={
                  copyState === "copied"
                    ? "Link copied"
                    : "Copy link to this activity"
                }
                className={buttonClassName({ variant: "outline", size: "sm" })}
              >
                {copyState === "copied" ? (
                  <Check aria-hidden="true" className="size-4" />
                ) : (
                  <Link2 aria-hidden="true" className="size-4" />
                )}
                <span className="hidden sm:inline">
                  {copyState === "copied"
                    ? "Link copied"
                    : copyState === "error"
                      ? "Copy failed"
                      : "Copy link"}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setNotesOpen((open) => !open)}
                aria-pressed={notesOpen}
                aria-controls="activity-notes-panel"
                className={buttonClassName({
                  variant: notesOpen ? "tonal" : "outline",
                  size: "sm",
                })}
              >
                <StickyNote aria-hidden="true" className="size-4" />
                <span className="hidden sm:inline">Notes</span>
                <span className="sr-only sm:hidden">Notes</span>
              </button>
            </div>
          </div>

          <span role="status" aria-live="polite" className="sr-only">
            {copyState === "copied"
              ? "Link copied to clipboard."
              : copyState === "error"
                ? "Could not copy link."
                : ""}
          </span>

          <div className="flex items-start gap-4">
            <SportTile
              group={group}
              size="lg"
              muted={detail.limited}
              className="mt-0.5"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold text-on-surface">
                  {sportLabel}
                </p>
                {detail.limited ? <LimitedBadge /> : null}
                {badges.map((badge) => (
                  <span
                    key={badge}
                    className="rounded-md border border-outline bg-surface-muted px-1.5 py-0.5 text-[0.68rem] font-medium leading-none text-muted"
                  >
                    {badge}
                  </span>
                ))}
              </div>

              {editing ? (
                <form
                  onSubmit={(event) => void handleSaveEdit(event)}
                  noValidate
                  aria-label="Edit activity name and description"
                  className="mt-3 space-y-3"
                >
                  <div>
                    <label
                      htmlFor="activity-edit-name"
                      className="block text-xs font-medium text-on-surface"
                    >
                      Activity name
                    </label>
                    <input
                      id="activity-edit-name"
                      type="text"
                      value={nameDraft}
                      onChange={(event) => setNameDraft(event.target.value)}
                      maxLength={ACTIVITY_NAME_MAX_LENGTH}
                      autoComplete="off"
                      className={inputClassName(false, "mt-1.5 h-10 w-full text-sm")}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="activity-edit-description"
                      className="block text-xs font-medium text-on-surface"
                    >
                      Description
                    </label>
                    <textarea
                      id="activity-edit-description"
                      value={descriptionDraft}
                      onChange={(event) =>
                        setDescriptionDraft(event.target.value)
                      }
                      maxLength={ACTIVITY_DESCRIPTION_MAX_LENGTH}
                      rows={4}
                      placeholder="Add a short description for this activity."
                      className={inputClassName(
                        false,
                        "mt-1.5 min-h-24 w-full py-2 text-sm",
                      )}
                    />
                  </div>
                  {editError ? (
                    <InlineAlert tone="error">{editError}</InlineAlert>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="submit"
                      size="sm"
                      disabled={updateActivity.isPending}
                    >
                      {updateActivity.isPending ? "Saving..." : "Save changes"}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={cancelEdit}
                      disabled={updateActivity.isPending}
                    >
                      Cancel
                    </Button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="mt-1.5 flex flex-wrap items-start justify-between gap-2">
                    <h1 className="display-title min-w-0 break-words text-[1.6rem] leading-tight text-on-surface sm:text-[1.9rem]">
                      {detail.name}
                    </h1>
                    {!detail.limited ? (
                      <button
                        type="button"
                        onClick={openEdit}
                        disabled={readOnly}
                        aria-label="Edit activity name and description"
                        title={
                          readOnly
                            ? "Connect your account to edit activities."
                            : "Edit name and description"
                        }
                        className={buttonClassName({
                          variant: "outline",
                          size: "sm",
                        })}
                      >
                        <Pencil aria-hidden="true" className="size-3.5" />
                        <span className="hidden sm:inline">Edit</span>
                      </button>
                    ) : null}
                  </div>
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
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
                        <Clock
                          aria-hidden="true"
                          className="size-3.5 shrink-0"
                        />
                        {timeLabel}
                      </span>
                    ) : null}
                    {detail.deviceName ? (
                      <span className="inline-flex items-center gap-1.5">
                        <Watch
                          aria-hidden="true"
                          className="size-3.5 shrink-0"
                        />
                        {detail.deviceName}
                      </span>
                    ) : null}
                  </p>
                  {detail.description ? (
                    <p className="mt-3 whitespace-pre-line rounded-2xl bg-surface-container/45 px-4 py-3 text-sm leading-relaxed text-on-surface">
                      {detail.description}
                    </p>
                  ) : null}
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      <div
        className={cn(
          "grid gap-6",
          notesOpen &&
            "xl:grid-cols-[minmax(0,1fr)_22rem] 2xl:grid-cols-[minmax(0,1fr)_25rem] xl:items-start",
        )}
      >
        {notesOpen ? (
          <aside
            id="activity-notes-panel"
            className="order-first min-w-0 xl:order-last xl:sticky xl:top-6"
          >
            <ActivityNotesPanel
              activityId={activityId}
              activityName={detail.name}
              activityDate={detail.startDateLocal ?? detail.startDate ?? ""}
              readOnly={readOnly}
              onClose={() => setNotesOpen(false)}
            />
          </aside>
        ) : null}

        <div className="min-w-0 space-y-6 sm:space-y-8">
      {detail.limited ? (
        <section
          aria-labelledby="limited-heading"
          className="rounded-xl border border-dashed border-outline-strong bg-surface p-6 shadow-panel sm:p-8"
        >
          <div className="min-w-0">
            <h2
              id="limited-heading"
              className="display-title text-[1.5rem] text-on-surface"
            >
              Strava keeps this activity private
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
              intervals.icu shares only a limited entry for Strava activities.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                href="/activities"
                className={buttonClassName({ variant: "outline" })}
              >
                Back to activities
              </Link>
            </div>
          </div>
        </section>
      ) : (
        <>
          {heroStats.length > 0 ? (
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {heroStats.map((stat) => (
                <div
                  key={stat.label}
                  className="min-w-0 bg-surface p-4 rounded-xl shadow-panel"
                >
                  <dt className="truncate text-xs font-medium text-muted">
                    {stat.label}
                  </dt>
                  <dd className="display-number mt-1.5 break-words text-[clamp(1.3rem,4.5vw,1.8rem)] leading-tight text-on-surface">
                    {stat.value}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}

          <ActivityAnalytics
            detail={detail}
            streams={streams}
            group={group}
            unitSystem={unitSystem}
            streamsLoading={enabled && streamsQuery.isPending}
          />

          {showStreamsSkeleton ? (
            <div
              aria-busy="true"
              aria-label="Loading stream charts"
              className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
            >
              <span className="sr-only">Loading stream charts...</span>
              <div aria-hidden="true">
                <Skeleton className="h-5 w-28" rounded="md" />
                <Skeleton className="mt-2 h-3 w-72 max-w-full" rounded="md" />
                <Skeleton className="mt-4 h-12 w-full" rounded="2xl" />
                <div className="mt-4 space-y-4">
                  {Array.from({ length: 3 }, (_, index) => (
                    <Skeleton
                      key={index}
                      className="h-28 w-full"
                      rounded="2xl"
                    />
                  ))}
                </div>
              </div>
            </div>
          ) : showStreamsError ? (
            <section
              aria-label="Stream data error"
              className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
            >
              <SectionError
                title="Stream data could not load"
                error={streamsQuery.error}
                onRetry={() => void streamsQuery.refetch()}
                isRetrying={streamsQuery.isFetching}
              />
            </section>
          ) : hasStreams && streams ? (
            <>
              <section
                aria-labelledby="streams-heading"
                className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
              >
                <h2
                  id="streams-heading"
                  className="display-title mb-4 text-[1.35rem] text-on-surface"
                >
                  Stream charts
                </h2>
                <ActivityChart
                  streams={streams}
                  group={group}
                  unitSystem={unitSystem}
                  syncKey={`activity-streams-${activityId}`}
                  cursorIndex={cursorIndex}
                  onCursorIndexChange={setCursorIndex}
                  highlightRange={highlightRange}
                  highlightLabel={highlightLabel}
                  onClearHighlight={handleClearHighlight}
                />
              </section>
              <ActivityCustomMetricsPanel detail={detail} streams={streams} />
            </>
          ) : enabled ? (
            <section
              aria-label="No stream data"
              className="rounded-xl border border-dashed border-outline-strong bg-surface px-5 py-5 sm:px-6"
            >
              <h2 className="text-sm font-semibold text-on-surface">
                No stream data recorded
              </h2>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
                Charts, the route map, and splits are not available. Stats
                above come from the activity summary.
              </p>
            </section>
          ) : null}

          {enabled && streams && hasRoute ? (
            <section
              aria-labelledby="route-heading"
              className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
            >
              <h2
                id="route-heading"
                className="display-title mb-4 text-[1.35rem] text-on-surface"
              >
                Route
              </h2>
              <ActivityMap
                streams={streams}
                cursorIndex={cursorIndex}
                highlightRange={highlightRange}
              />
            </section>
          ) : null}

          {enabled && streams && hasStreams ? (
            <ActivityOverlayPanel
              activity={detail}
              streams={streams}
              unitSystem={unitSystem}
            />
          ) : null}

          {showIntervalsSkeleton ? <IntervalsSkeleton /> : null}

          {showIntervalsError ? (
            <section
              aria-label="Intervals error"
              className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
            >
              <SectionError
                title="Intervals could not load"
                error={intervalsQuery.error}
                onRetry={() => void intervalsQuery.refetch()}
                isRetrying={intervalsQuery.isFetching}
              />
            </section>
          ) : null}

          {enabled && (watchIntervals.length > 0 || autoIntervals.length > 0) ? (
            <section
              aria-labelledby="intervals-heading"
              className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2
                    id="intervals-heading"
                    className="display-title text-[1.35rem] text-on-surface"
                  >
                    Intervals
                  </h2>
                  <p className="mt-0.5 text-xs text-muted">
                    {effectiveIntervalSource === "auto"
                      ? "Grouped from power, pace, and heart rate."
                      : "Intervals recorded on your watch."}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span id="intervals-source-label" className="sr-only">
                    Interval source
                  </span>
                  <SegmentedControl
                    name="intervals-source"
                    value={effectiveIntervalSource}
                    options={INTERVAL_SOURCE_OPTIONS}
                    onChange={handleIntervalSourceChange}
                    labelledBy="intervals-source-label"
                  />
                  {safeSelectedIndex !== null ? (
                    <button
                      type="button"
                      onClick={handleClearHighlight}
                      className="inline-flex h-9 items-center rounded-xl border border-outline-strong bg-surface px-3.5 text-xs font-medium text-on-surface transition-colors hover:bg-surface-muted"
                    >
                      Clear highlight
                    </button>
                  ) : null}
                </div>
              </div>
              {intervals.length > 0 ? (
                <ActivityIntervals
                  intervals={intervals}
                  selectedIndex={safeSelectedIndex}
                  onSelect={handleSelectInterval}
                  unitSystem={unitSystem}
                  group={group}
                />
              ) : (
                <p className="rounded-xl border border-dashed border-outline-strong bg-surface px-4 py-4 text-sm text-muted">
                  No watch intervals were recorded for this activity. Switch to
                  Auto intervals to group the stream.
                </p>
              )}
            </section>
          ) : null}

          {enabled ? (
            <ActivityZonesPace
              zoneSets={detail.zoneSets}
              streams={streams}
              unitSystem={unitSystem}
              group={group}
            />
          ) : null}

          {enabled && splits.length > 0 ? (
            <section
              aria-labelledby="splits-heading"
              className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
            >
              <h2
                id="splits-heading"
                className="display-title mb-4 text-[1.35rem] text-on-surface"
              >
                Splits
              </h2>
              <ActivitySplits splits={splits} unitSystem={unitSystem} />
            </section>
          ) : null}

          {statGroups.length > 0 ? (
            <section
              aria-labelledby="activity-stats-heading"
              className="overflow-hidden rounded-2xl surface-3d shadow-panel"
            >
              <div className="px-5 pb-4 pt-5 sm:px-6">
                <h2
                  id="activity-stats-heading"
                  className="display-title text-[1.35rem] text-on-surface"
                >
                  Stats
                </h2>
              </div>
              <div className="divide-y divide-outline border-t border-outline">
                {statGroups.map((statGroup) => {
                  const Icon = GROUP_ICONS[statGroup.id];
                  return (
                    <section
                      key={statGroup.id}
                      aria-labelledby={`stat-group-${statGroup.id}`}
                      className="px-5 py-5 sm:px-6"
                    >
                      <div className="flex items-center gap-2">
                        <Icon
                          aria-hidden="true"
                          className="size-3.5 shrink-0 text-muted"
                        />
                        <h3
                          id={`stat-group-${statGroup.id}`}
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
          ) : null}

          {weatherPoint && detail.startDate ? (
            <ActivityWeatherCard
              activityId={activityId}
              latitude={weatherPoint.latitude}
              longitude={weatherPoint.longitude}
              at={detail.startDate}
              unitSystem={unitSystem}
            />
          ) : null}

          <ActivityGearCard activity={detail} />
        </>
      )}

          {adjacent.previous || adjacent.next ? (
            <nav aria-label="Activity navigation" className="grid gap-3 sm:grid-cols-2">
              {adjacent.previous ? (
                <ActivityNavCard
                  activity={adjacent.previous}
                  direction="previous"
                  unitSystem={unitSystem}
                  todayKey={todayKey}
                />
              ) : null}
              {adjacent.next ? (
                <ActivityNavCard
                  activity={adjacent.next}
                  direction="next"
                  unitSystem={unitSystem}
                  todayKey={todayKey}
                />
              ) : null}
            </nav>
          ) : null}
        </div>
      </div>
    </div>
  );
}
