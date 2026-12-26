"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  ArrowLeft,
  Bookmark,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Link2,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  StickyNote,
  Watch,
} from "lucide-react";
import { ActivityAllFields } from "@/components/activities/activity-all-fields";
import { ActivityIntervalStrip } from "@/components/activities/activity-interval-strip";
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
  buildHeaderStats,
  buildStatGroups,
  formatIntervalType,
  getIntervalName,
  resolveAdjacentActivities,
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
import type { ActivityStreams } from "@/lib/intervals/types";
import { toSavedActivityDraftFromDetail } from "@/lib/saved-activities";
import { getSportGroup, getSportLabel } from "@/lib/sports";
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

type CopyState = "idle" | "copied" | "error";

type IntervalSource = "watch" | "auto";

type ActivityTab = "timeline" | "analysis" | "splits" | "route" | "data";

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
      <div aria-hidden="true" className="space-y-6">
        <div className="rounded-2xl surface-3d p-5 shadow-panel sm:p-7">
          <div className="flex items-center justify-between gap-3">
            <Skeleton className="h-4 w-24" rounded="md" />
            <div className="flex gap-2">
              <Skeleton className="h-9 w-20" rounded="full" />
              <Skeleton className="h-9 w-28" rounded="full" />
            </div>
          </div>
          <div className="mt-5 flex items-start gap-4 sm:gap-5">
            <Skeleton className="size-12 shrink-0" rounded="2xl" />
            <div className="min-w-0 flex-1">
              <Skeleton className="h-7 w-64 max-w-full" rounded="md" />
              <Skeleton className="mt-3 h-4 w-48 max-w-full" rounded="md" />
            </div>
          </div>
          <div className="mt-6 flex flex-wrap gap-x-10 gap-y-4">
            {Array.from({ length: 6 }, (_, index) => (
              <div key={index}>
                <Skeleton className="h-3 w-14" rounded="md" />
                <Skeleton className="mt-2 h-6 w-20" rounded="md" />
              </div>
            ))}
          </div>
          <div className="mt-6 border-b border-outline pb-3">
            <Skeleton className="h-4 w-20" rounded="md" />
          </div>
        </div>
        <div className="flex gap-4 border-b border-outline pb-3">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-4 w-16" rounded="md" />
          ))}
        </div>
        <div className="rounded-2xl surface-3d p-5 shadow-panel sm:p-6">
          <div className="space-y-4">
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
  const [activeTab, setActiveTab] = useState<ActivityTab>("timeline");
  // null = not toggled yet: All fields start open from the md breakpoint
  // (CSS decides, so server and client render the same markup).
  const [fieldsOpen, setFieldsOpen] = useState<boolean | null>(null);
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
  const headerStats = useMemo(
    () => (detail ? buildHeaderStats(detail, unitSystem) : []),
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

  const tabs: { id: ActivityTab; label: string }[] = [
    { id: "timeline", label: "Timeline" },
    { id: "analysis", label: "Analysis" },
  ];
  if (splits.length > 0) tabs.push({ id: "splits", label: "Splits" });
  if (hasRoute || (weatherPoint && detail.startDate)) {
    tabs.push({ id: "route", label: hasRoute ? "Route" : "Weather" });
  }
  tabs.push({ id: "data", label: "Data" });
  const currentTab: ActivityTab = tabs.some((tab) => tab.id === activeTab)
    ? activeTab
    : "timeline";

  function showIntervalsTable() {
    setActiveTab("timeline");
    window.requestAnimationFrame(() => {
      document
        .getElementById("intervals-heading")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function handleStripSelect(index: number) {
    handleSelectInterval(index);
    setActiveTab("timeline");
  }

  const notesButton = (
    <button
      type="button"
      onClick={() => setNotesOpen((open) => !open)}
      aria-pressed={notesOpen}
      aria-controls="activity-notes-panel"
      className={buttonClassName({
        variant: notesOpen ? "tonal" : "ghost",
        size: "sm",
      })}
    >
      <StickyNote aria-hidden="true" className="size-4" />
      <span className="hidden sm:inline">Notes</span>
      <span className="sr-only sm:hidden">Notes</span>
    </button>
  );

  const navButtonClass = buttonClassName({
    variant: "ghost",
    size: "icon",
    className: "size-9 sm:size-8 text-muted hover:text-on-surface",
  });

  return (
    <div className="space-y-6 sm:space-y-8">
      <header className="rounded-2xl surface-3d p-5 shadow-panel sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/activities"
            className="-ml-2 inline-flex h-9 items-center gap-1.5 rounded-full px-2 text-sm font-medium text-muted transition-colors hover:bg-surface-muted hover:text-on-surface"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            Activities
          </Link>

          <div className="flex flex-wrap items-center gap-1.5">
            {!detail.limited ? (
              <button
                type="button"
                onClick={() =>
                  savedActivities.toggle(toSavedActivityDraftFromDetail(detail))
                }
                aria-pressed={isSaved}
                aria-label={
                  isSaved ? "Remove from saved activities" : "Save this activity"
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
                copyState === "copied" ? "Link copied" : "Copy link to this activity"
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
            {detail.limited ? notesButton : null}
          </div>
        </div>

        <span role="status" aria-live="polite" className="sr-only">
          {copyState === "copied"
            ? "Link copied to clipboard."
            : copyState === "error"
              ? "Could not copy link."
              : ""}
        </span>

        <div className="mt-5 flex items-start gap-4 sm:gap-5">
          <SportTile
            group={group}
            size="lg"
            muted={detail.limited}
            className="mt-1"
          />
          <div className="min-w-0 flex-1">
            {editing ? (
              <form
                onSubmit={(event) => void handleSaveEdit(event)}
                noValidate
                aria-label="Edit activity name and description"
                className="space-y-3"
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
                    onChange={(event) => setDescriptionDraft(event.target.value)}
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
                  <Button type="submit" size="sm" disabled={updateActivity.isPending}>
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
                <div className="flex min-w-0 items-start gap-1.5">
                  <h1 className="display-title min-w-0 break-words text-[1.6rem] leading-tight text-on-surface sm:text-[2rem]">
                    {detail.name}
                  </h1>
                  {!detail.limited && !readOnly ? (
                    <button
                      type="button"
                      onClick={openEdit}
                      aria-label="Edit activity name and description"
                      title="Edit name and description"
                      className={buttonClassName({
                        variant: "ghost",
                        size: "icon",
                        className:
                          "mt-0.5 size-9 shrink-0 text-muted hover:text-on-surface sm:mt-1 sm:size-8",
                      })}
                    >
                      <Pencil aria-hidden="true" className="size-3.5" />
                    </button>
                  ) : null}
                </div>
                <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
                  {[dateLabel, timeLabel, sportLabel]
                    .filter((part): part is string => Boolean(part))
                    .map((part, index) => (
                      <span key={part} className="inline-flex items-center gap-2">
                        {index > 0 ? (
                          <span aria-hidden="true" className="text-outline-strong">
                            ·
                          </span>
                        ) : null}
                        <span className="tnum">{part}</span>
                      </span>
                    ))}
                  {detail.limited ? <LimitedBadge /> : null}
                  {badges.map((badge) => (
                    <span
                      key={badge}
                      className="rounded-md border border-outline bg-surface-muted px-1.5 py-0.5 text-[0.68rem] font-medium leading-none text-muted"
                    >
                      {badge}
                    </span>
                  ))}
                </p>
                {detail.description ? (
                  <p className="mt-3 max-w-3xl whitespace-pre-line text-sm leading-relaxed text-on-surface">
                    {detail.description}
                  </p>
                ) : !detail.limited && !readOnly ? (
                  <button
                    type="button"
                    onClick={openEdit}
                    className="-ml-2 mt-1.5 inline-flex h-8 items-center gap-1.5 rounded-full px-2 text-sm font-medium text-muted transition-colors hover:bg-surface-muted hover:text-on-surface"
                  >
                    <Plus aria-hidden="true" className="size-3.5" />
                    Add description
                  </button>
                ) : null}
              </>
            )}
          </div>
        </div>

        {!detail.limited ? (
          <>
            <div className="mt-6 flex flex-wrap items-end gap-x-8 gap-y-4 sm:gap-x-10">
              <nav
                aria-label="Activity navigation"
                className="-ml-2 flex items-center gap-0.5 self-center"
              >
                {adjacent.previous ? (
                  <Link
                    href={`/activities/${encodeURIComponent(adjacent.previous.id)}`}
                    aria-label={`Previous activity: ${adjacent.previous.name}`}
                    title={`Previous: ${adjacent.previous.name}`}
                    className={navButtonClass}
                  >
                    <ChevronLeft aria-hidden="true" className="size-4" />
                  </Link>
                ) : (
                  <span
                    aria-disabled="true"
                    title="No older activity"
                    className={cn(navButtonClass, "pointer-events-none opacity-35")}
                  >
                    <ChevronLeft aria-hidden="true" className="size-4" />
                  </span>
                )}
                {adjacent.next ? (
                  <Link
                    href={`/activities/${encodeURIComponent(adjacent.next.id)}`}
                    aria-label={`Next activity: ${adjacent.next.name}`}
                    title={`Next: ${adjacent.next.name}`}
                    className={navButtonClass}
                  >
                    <ChevronRight aria-hidden="true" className="size-4" />
                  </Link>
                ) : (
                  <span
                    aria-disabled="true"
                    title="No newer activity"
                    className={cn(navButtonClass, "pointer-events-none opacity-35")}
                  >
                    <ChevronRight aria-hidden="true" className="size-4" />
                  </span>
                )}
              </nav>
              {headerStats.length > 0 ? (
                <dl className="contents">
                  {headerStats.map((stat) => (
                    <div key={stat.label} className="min-w-0">
                      <dt className="text-xs font-medium text-muted">
                        {stat.label}
                      </dt>
                      <dd className="display-number mt-1 whitespace-nowrap text-[1.35rem] leading-none text-on-surface sm:text-[1.6rem]">
                        {stat.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : null}
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-b border-outline pb-3">
              <button
                type="button"
                onClick={() =>
                  setFieldsOpen(
                    (open) =>
                      !(open ?? window.matchMedia("(min-width: 768px)").matches),
                  )
                }
                aria-expanded={fieldsOpen ?? undefined}
                aria-controls="activity-all-fields"
                className="-ml-2 inline-flex h-8 items-center gap-1.5 rounded-full px-2 text-sm font-medium text-on-surface transition-colors hover:bg-surface-muted"
              >
                All fields
                <ChevronDown
                  aria-hidden="true"
                  className={cn(
                    "size-4 text-muted transition-transform duration-150",
                    fieldsOpen === null
                      ? "md:rotate-180"
                      : fieldsOpen && "rotate-180",
                  )}
                />
              </button>
              {detail.deviceName ? (
                <span className="inline-flex min-w-0 items-center gap-1.5 text-xs text-muted">
                  <Watch aria-hidden="true" className="size-3.5 shrink-0" />
                  <span className="truncate">{detail.deviceName}</span>
                </span>
              ) : null}
            </div>

            <div
              className={cn(
                "pt-5",
                fieldsOpen === null ? "hidden md:block" : !fieldsOpen && "hidden",
              )}
            >
              <ActivityAllFields id="activity-all-fields" groups={statGroups} />
            </div>

            {enabled && intervals.length > 0 ? (
              <div
                className={
                  fieldsOpen === null ? "mt-4 md:mt-7" : fieldsOpen ? "mt-7" : "mt-4"
                }
              >
                <ActivityIntervalStrip
                  intervals={intervals}
                  selectedIndex={safeSelectedIndex}
                  onSelect={handleStripSelect}
                  onShowAll={showIntervalsTable}
                />
              </div>
            ) : null}
          </>
        ) : null}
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

        <div className="min-w-0 space-y-6">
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
              <div className="flex items-end justify-between gap-3 border-b border-outline">
                <div
                  role="tablist"
                  aria-label="Activity sections"
                  className="-mb-px flex min-w-0 gap-1 overflow-x-auto [scrollbar-width:none]"
                >
                  {tabs.map((tab) => {
                    const selected = tab.id === currentTab;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        id={`activity-tab-${tab.id}`}
                        aria-selected={selected}
                        aria-controls={`activity-tabpanel-${tab.id}`}
                        tabIndex={selected ? 0 : -1}
                        onClick={() => setActiveTab(tab.id)}
                        onKeyDown={(event) => {
                          if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") {
                            return;
                          }
                          event.preventDefault();
                          const index = tabs.findIndex((item) => item.id === currentTab);
                          const step = event.key === "ArrowRight" ? 1 : -1;
                          const next = tabs[(index + step + tabs.length) % tabs.length];
                          if (next) {
                            setActiveTab(next.id);
                            document.getElementById(`activity-tab-${next.id}`)?.focus();
                          }
                        }}
                        className={cn(
                          "h-11 shrink-0 border-b-2 px-3 text-sm font-medium transition-colors",
                          selected
                            ? "border-on-surface text-on-surface"
                            : "border-transparent text-muted hover:text-on-surface",
                        )}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
                <div className="shrink-0 pb-1.5">{notesButton}</div>
              </div>

              <div
                role="tabpanel"
                id={`activity-tabpanel-${currentTab}`}
                aria-labelledby={`activity-tab-${currentTab}`}
                className="space-y-6"
              >
                {currentTab === "timeline" ? (
                  <>
                    {showStreamsSkeleton ? (
                      <div
                        aria-busy="true"
                        aria-label="Loading stream charts"
                        className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
                      >
                        <span className="sr-only">Loading stream charts...</span>
                        <div aria-hidden="true">
                          <Skeleton className="h-12 w-full" rounded="2xl" />
                          <div className="mt-4 space-y-4">
                            {Array.from({ length: 3 }, (_, index) => (
                              <Skeleton key={index} className="h-28 w-full" rounded="2xl" />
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
                      <section
                        aria-label="Stream charts"
                        className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
                      >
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
                        className="rounded-xl border border-dashed border-outline-strong bg-surface px-5 py-5 sm:px-6"
                      >
                        <h2 className="text-sm font-semibold text-on-surface">
                          No stream data recorded
                        </h2>
                        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
                          Charts, the route map, and splits are not available.
                          Fields above come from the activity summary.
                        </p>
                      </section>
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

                    {enabled &&
                    (watchIntervals.length > 0 || autoIntervals.length > 0) ? (
                      <section
                        aria-labelledby="intervals-heading"
                        className="scroll-mt-24 rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
                      >
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0">
                            <h2
                              id="intervals-heading"
                              className="display-title scroll-mt-24 text-[1.35rem] text-on-surface"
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
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={handleClearHighlight}
                              >
                                Clear highlight
                              </Button>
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
                            No watch intervals were recorded for this activity.
                            Switch to Auto intervals to group the stream.
                          </p>
                        )}
                      </section>
                    ) : null}
                  </>
                ) : null}

                {currentTab === "analysis" ? (
                  <>
                    <ActivityAnalytics
                      detail={detail}
                      streams={streams}
                      group={group}
                      unitSystem={unitSystem}
                      streamsLoading={enabled && streamsQuery.isPending}
                    />
                    {enabled ? (
                      <ActivityZonesPace
                        zoneSets={detail.zoneSets}
                        streams={streams}
                        unitSystem={unitSystem}
                        group={group}
                      />
                    ) : null}
                  </>
                ) : null}

                {currentTab === "splits" && splits.length > 0 ? (
                  <section
                    aria-label="Splits"
                    className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
                  >
                    <ActivitySplits splits={splits} unitSystem={unitSystem} />
                  </section>
                ) : null}

                {currentTab === "route" ? (
                  <>
                    {enabled && streams && hasRoute ? (
                      <section
                        aria-label="Route map"
                        className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
                      >
                        <ActivityMap
                          streams={streams}
                          cursorIndex={cursorIndex}
                          highlightRange={highlightRange}
                        />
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
                  </>
                ) : null}

                {currentTab === "data" ? (
                  <>
                    {hasStreams && streams ? (
                      <ActivityCustomMetricsPanel detail={detail} />
                    ) : null}
                    {enabled && streams && hasStreams ? (
                      <ActivityOverlayPanel
                        activity={detail}
                        streams={streams}
                        unitSystem={unitSystem}
                      />
                    ) : null}
                    <ActivityGearCard activity={detail} />
                  </>
                ) : null}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
