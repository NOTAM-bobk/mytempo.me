"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  ArrowUpRight,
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
  Lock,
  MapPin,
  RefreshCw,
  TrendingUp,
  Watch,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { ActivityChart } from "@/components/activities/activity-chart";
import { ActivityIntervals } from "@/components/activities/activity-intervals";
import { ActivityMap } from "@/components/activities/activity-map";
import { ActivitySplits } from "@/components/activities/activity-splits";
import { ActivityZones } from "@/components/activities/activity-zones";
import { DataError } from "@/components/app/data-error";
import { buttonClassName } from "@/components/ui/button";
import { LimitedBadge } from "@/components/ui/limited-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { SportTile } from "@/components/ui/sport-mark";
import {
  useActivitiesAround,
  useActivityDetail,
  useActivityIntervals,
  useActivityStreams,
} from "@/hooks/use-activity-detail";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import { ApiClientError } from "@/lib/api-client";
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
import { getActivityDateKey } from "@/lib/calendar";
import {
  formatActivityDate,
  formatDayLong,
  getLocalTimeLabel,
} from "@/lib/calendar-format";
import type { ActivitySummary } from "@/lib/intervals/types";
import { getSportGroup, getSportLabel } from "@/lib/sports";
import {
  formatDistanceShort,
  type UnitSystem,
} from "@/lib/units";
import { cn } from "@/lib/utils";

const GROUP_ICONS: Record<DetailStatGroup["id"], LucideIcon> = {
  overview: Gauge,
  heartRate: HeartPulse,
  power: Zap,
  form: Footprints,
  environment: CloudSun,
  load: TrendingUp,
};

type CopyState = "idle" | "copied" | "error";

function ActivityDetailSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading activity"
      className="space-y-6 sm:space-y-8"
    >
      <span className="sr-only">Loading activity...</span>
      <div aria-hidden="true" className="space-y-6 sm:space-y-8">
        <div className="rounded-[2rem] border border-outline bg-surface p-5 shadow-lift sm:p-7">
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
              <Skeleton className="mt-3 h-9 w-72 max-w-full" rounded="xl" />
              <Skeleton className="mt-3 h-4 w-56 max-w-full" rounded="md" />
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-24" rounded="2xl" />
          ))}
        </div>
        <div className="rounded-[2rem] border border-outline bg-surface p-5 shadow-lift sm:p-6">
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
        className="inline-flex items-center gap-1.5 rounded-full border border-current/30 px-3 py-1.5 text-xs font-semibold transition-colors hover:bg-error-container disabled:opacity-60"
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
      aria-label="Loading laps"
      className="rounded-[2rem] border border-outline bg-surface p-4 shadow-lift sm:p-6"
    >
      <span className="sr-only">Loading laps...</span>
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
      className="rounded-[2rem] border border-outline bg-surface p-6 shadow-lift sm:p-8"
    >
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:gap-6">
        <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-surface-container text-muted">
          <MapPin aria-hidden="true" className="size-5" />
        </div>
        <div className="min-w-0">
          <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-secondary">
            Activity
          </p>
          <h1
            id="activity-not-found"
            className="display-title mt-1 text-[1.7rem] text-on-surface"
          >
            Activity not found
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
            This activity does not exist, or the connected intervals.icu
            account cannot see it. It may have been deleted or belong to
            another athlete.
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
        </div>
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
        "group flex min-w-0 items-center gap-3 rounded-2xl border border-outline bg-surface p-4 shadow-lift transition-colors hover:bg-surface-container",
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
        <span className="block text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-muted">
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

export function ActivityDetailView({ activityId }: { activityId: string }) {
  const unitSystem = useUnitSystem();
  const todayKey = useTodayKey();
  const detailQuery = useActivityDetail(activityId);
  const aroundQuery = useActivitiesAround(activityId);
  const detail = detailQuery.data;
  const enabled = Boolean(detail && !detail.limited);
  const intervalsQuery = useActivityIntervals(activityId, enabled);
  const streamsQuery = useActivityStreams(activityId, enabled);

  const [selectedIntervalIndex, setSelectedIntervalIndex] = useState<
    number | null
  >(null);
  const [cursorIndex, setCursorIndex] = useState<number | null>(null);
  const [copyState, setCopyState] = useState<CopyState>("idle");
  const copyTimerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    },
    [],
  );

  const streams = streamsQuery.data ?? null;
  const intervals = intervalsQuery.data ?? [];
  const safeSelectedIndex =
    selectedIntervalIndex !== null &&
    selectedIntervalIndex >= 0 &&
    selectedIntervalIndex < intervals.length
      ? selectedIntervalIndex
      : null;
  const selectedInterval =
    safeSelectedIndex !== null ? intervals[safeSelectedIndex] ?? null : null;

  const streamMaximums = useMemo(() => getStreamMaximums(streams), [streams]);
  const heroStats = useMemo(
    () => (detail ? buildHeroStats(detail, unitSystem) : []),
    [detail, unitSystem],
  );
  const statGroups = useMemo(
    () =>
      detail ? buildStatGroups(detail, unitSystem, streamMaximums) : [],
    [detail, streamMaximums, unitSystem],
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
          `Lap ${safeSelectedIndex + 1}`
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

  const externalUrl = `https://intervals.icu/activities/${encodeURIComponent(
    activityId,
  )}`;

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

  function handleClearHighlight() {
    setSelectedIntervalIndex(null);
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

  const badgeLabels: string[] = [];
  const subTypeLabel = formatIntervalType(detail.subType);
  if (subTypeLabel) badgeLabels.push(subTypeLabel);
  if (detail.race) badgeLabels.push("Race");
  if (detail.trainer) badgeLabels.push("Trainer");
  if (detail.commute) badgeLabels.push("Commute");
  const badges = [...new Set(badgeLabels)];

  const hasZones = detail.zoneSets.some(
    (set) =>
      set.totalSeconds > 0 &&
      set.buckets.some((bucket) => bucket.seconds > 0),
  );
  const showStreamsSkeleton = enabled && streamsQuery.isPending;
  const showStreamsError = enabled && streamsQuery.isError;
  const showIntervalsSkeleton = enabled && intervalsQuery.isPending;
  const showIntervalsError = enabled && intervalsQuery.isError;

  return (
    <div className="space-y-6 sm:space-y-8">
      <header className="rounded-[2rem] border border-outline bg-surface p-5 shadow-lift sm:p-7">
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/activities"
              className="inline-flex h-9 items-center gap-1.5 rounded-full px-2 text-sm font-semibold text-muted transition-colors hover:bg-surface-container hover:text-on-surface"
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
              <a
                href={externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonClassName({ variant: "outline", size: "sm" })}
              >
                <span className="hidden sm:inline">Open in intervals.icu</span>
                <span className="sm:hidden">intervals.icu</span>
                <ArrowUpRight aria-hidden="true" className="size-4" />
              </a>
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
                <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-secondary">
                  {sportLabel}
                </p>
                {detail.limited ? <LimitedBadge /> : null}
                {badges.map((badge) => (
                  <span
                    key={badge}
                    className="rounded-full border border-outline px-2 py-0.5 text-[0.62rem] font-semibold uppercase leading-none tracking-[0.08em] text-muted"
                  >
                    {badge}
                  </span>
                ))}
              </div>
              <h1 className="display-title mt-1.5 break-words text-[clamp(1.9rem,6vw,2.7rem)] text-on-surface">
                {detail.name}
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
            </div>
          </div>

          {detail.description ? (
            <p className="whitespace-pre-line rounded-2xl bg-surface-container/45 px-4 py-3 text-sm leading-relaxed text-on-surface">
              {detail.description}
            </p>
          ) : null}
        </div>
      </header>

      {detail.limited ? (
        <section
          aria-labelledby="limited-heading"
          className="rounded-[2rem] border border-dashed border-outline-strong bg-surface p-6 shadow-lift sm:p-8"
        >
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:gap-6">
            <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-surface-container text-muted">
              <Lock aria-hidden="true" className="size-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="limited-heading"
                className="display-title text-[1.5rem] text-on-surface"
              >
                Strava keeps this activity private
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
                intervals.icu only shares a limited entry for Strava
                activities, so Splitline cannot show stats, streams, laps, or
                zones. Open the activity in intervals.icu to see the full
                session.
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <a
                  href={externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonClassName()}
                >
                  Open in intervals.icu
                  <ArrowUpRight aria-hidden="true" className="size-4" />
                </a>
                <Link
                  href="/activities"
                  className={buttonClassName({ variant: "outline" })}
                >
                  Back to activities
                </Link>
              </div>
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
                  className="min-w-0 rounded-2xl border border-outline bg-surface p-4 shadow-lift"
                >
                  <dt className="truncate text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-muted">
                    {stat.label}
                  </dt>
                  <dd className="display-number mt-1.5 break-words text-[clamp(1.3rem,4.5vw,1.8rem)] leading-tight text-on-surface">
                    {stat.value}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}

          {statGroups.length > 0 ? (
            <section
              aria-labelledby="activity-stats-heading"
              className="overflow-hidden rounded-[2rem] border border-outline bg-surface shadow-lift"
            >
              <div className="px-5 pb-4 pt-5 sm:px-6">
                <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-secondary">
                  Details
                </p>
                <h2
                  id="activity-stats-heading"
                  className="display-title mt-1 text-[1.35rem] text-on-surface"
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
                        <span className="grid size-7 place-items-center rounded-lg bg-surface-container text-secondary">
                          <Icon aria-hidden="true" className="size-3.5" />
                        </span>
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
                            <dt className="truncate text-[0.62rem] font-semibold uppercase tracking-[0.1em] text-muted">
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

          {showStreamsSkeleton ? (
            <div
              aria-busy="true"
              aria-label="Loading stream charts"
              className="rounded-[2rem] border border-outline bg-surface p-4 shadow-lift sm:p-6"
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
              className="rounded-[2rem] border border-outline bg-surface p-4 shadow-lift sm:p-6"
            >
              <SectionError
                title="Stream data could not load"
                error={streamsQuery.error}
                onRetry={() => void streamsQuery.refetch()}
                isRetrying={streamsQuery.isFetching}
              />
            </section>
          ) : hasStreams && streams ? (
            <section
              aria-labelledby="streams-heading"
              className="rounded-[2rem] border border-outline bg-surface p-4 shadow-lift sm:p-6"
            >
              <div className="mb-4">
                <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-secondary">
                  Streams
                </p>
                <h2
                  id="streams-heading"
                  className="display-title mt-1 text-[1.35rem] text-on-surface"
                >
                  Charts
                </h2>
                <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
                  Synced panels for every recorded metric. Hover or tap to
                  inspect the same moment across charts and the map.
                </p>
              </div>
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
          ) : enabled ? (
            <section
              aria-label="No stream data"
              className="rounded-[2rem] border border-dashed border-outline bg-surface/60 px-5 py-6 sm:px-6"
            >
              <div className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-container text-muted">
                  <Activity aria-hidden="true" className="size-4" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-on-surface">
                    No stream data recorded
                  </h2>
                  <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
                    This activity has no recorded streams, so charts, the route
                    map, and splits are not available. The stats above come
                    from the activity summary.
                  </p>
                </div>
              </div>
            </section>
          ) : null}

          {enabled && streams && hasRoute ? (
            <section
              aria-labelledby="route-heading"
              className="rounded-[2rem] border border-outline bg-surface p-4 shadow-lift sm:p-6"
            >
              <div className="mb-4">
                <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-secondary">
                  Route
                </p>
                <h2
                  id="route-heading"
                  className="display-title mt-1 text-[1.35rem] text-on-surface"
                >
                  Map
                </h2>
                <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
                  Start and finish markers, with a cursor dot that follows the
                  charts.
                </p>
              </div>
              <ActivityMap
                streams={streams}
                cursorIndex={cursorIndex}
                highlightRange={highlightRange}
              />
            </section>
          ) : null}

          {showIntervalsSkeleton ? <IntervalsSkeleton /> : null}

          {showIntervalsError ? (
            <section
              aria-label="Laps error"
              className="rounded-[2rem] border border-outline bg-surface p-4 shadow-lift sm:p-6"
            >
              <SectionError
                title="Laps could not load"
                error={intervalsQuery.error}
                onRetry={() => void intervalsQuery.refetch()}
                isRetrying={intervalsQuery.isFetching}
              />
            </section>
          ) : null}

          {enabled && intervals.length > 0 ? (
            <section
              aria-labelledby="intervals-heading"
              className="rounded-[2rem] border border-outline bg-surface p-4 shadow-lift sm:p-6"
            >
              <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-secondary">
                    Laps
                  </p>
                  <h2
                    id="intervals-heading"
                    className="display-title mt-1 text-[1.35rem] text-on-surface"
                  >
                    Intervals
                  </h2>
                  <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
                    Select a row to highlight it on the charts and map.
                  </p>
                </div>
                {safeSelectedIndex !== null ? (
                  <button
                    type="button"
                    onClick={handleClearHighlight}
                    className="inline-flex h-9 items-center rounded-full border border-outline px-3.5 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container"
                  >
                    Clear highlight
                  </button>
                ) : null}
              </div>
              <ActivityIntervals
                intervals={intervals}
                selectedIndex={safeSelectedIndex}
                onSelect={handleSelectInterval}
                unitSystem={unitSystem}
                group={group}
              />
            </section>
          ) : null}

          {enabled && hasZones ? (
            <section
              aria-labelledby="zones-heading"
              className="rounded-[2rem] border border-outline bg-surface p-4 shadow-lift sm:p-6"
            >
              <div className="mb-4">
                <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-secondary">
                  Distribution
                </p>
                <h2
                  id="zones-heading"
                  className="display-title mt-1 text-[1.35rem] text-on-surface"
                >
                  Time in zones
                </h2>
                <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
                  Time and share of the session spent in each heart rate,
                  power, and pace zone.
                </p>
              </div>
              <ActivityZones
                zoneSets={detail.zoneSets}
                unitSystem={unitSystem}
                group={group}
              />
            </section>
          ) : null}

          {enabled && splits.length > 0 ? (
            <section
              aria-labelledby="splits-heading"
              className="rounded-[2rem] border border-outline bg-surface p-4 shadow-lift sm:p-6"
            >
              <div className="mb-4">
                <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-secondary">
                  Pace
                </p>
                <h2
                  id="splits-heading"
                  className="display-title mt-1 text-[1.35rem] text-on-surface"
                >
                  Splits
                </h2>
                <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
                  Per {unitSystem === "imperial" ? "mile" : "kilometre"} splits
                  from the distance stream. The fastest split is highlighted,
                  and partial splits are marked.
                </p>
              </div>
              <ActivitySplits splits={splits} unitSystem={unitSystem} />
            </section>
          ) : null}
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
  );
}
