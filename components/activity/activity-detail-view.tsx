"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  LoaderCircle,
  Lock,
  RefreshCw,
} from "lucide-react";
import { ActivityCharts } from "@/components/activity/activity-charts";
import { ActivityMap } from "@/components/activity/activity-map";
import { ActivityStatGrid } from "@/components/activity/activity-stat-grid";
import { IntervalsTable } from "@/components/activity/intervals-table";
import { SplitsSection } from "@/components/activity/splits-section";
import { ZonesSection } from "@/components/activity/zones-section";
import { DataError } from "@/components/app/data-error";
import { SportTile } from "@/components/ui/sport-mark";
import { Button, buttonClassName } from "@/components/ui/button";
import { LimitedBadge } from "@/components/ui/limited-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useActivitiesRange } from "@/hooks/use-activities";
import {
  useActivityDetail,
  useActivityIntervals,
  useActivityStreams,
} from "@/hooks/use-activity-detail";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import {
  buildActivityStatGroups,
  buildZoneDistributions,
} from "@/lib/activity-analysis";
import { ApiClientError } from "@/lib/api-client";
import {
  formatActivityDate,
  getLocalTimeLabel,
} from "@/lib/calendar-format";
import { addDays, isValidDateKey, MIN_DATE_KEY } from "@/lib/date-keys";
import type { ActivityDetail } from "@/lib/intervals/types";
import { getSportGroup, getSportLabel } from "@/lib/sports";
import { formatTemperature } from "@/lib/units";

function parseDayKey(detail: ActivityDetail): string | null {
  const value = detail.startDateLocal ?? detail.startDate ?? "";
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(value);
  const key = match?.[1];
  return key && isValidDateKey(key) ? key : null;
}

function DetailSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading activity"
      className="space-y-4 sm:space-y-6"
    >
      <span className="sr-only">Loading activity...</span>
      <div
        aria-hidden="true"
        className="rounded-[2rem] border border-outline bg-surface p-4 shadow-lift sm:p-6"
      >
        <Skeleton className="h-4 w-24" rounded="md" />
        <div className="mt-5 flex items-start gap-4">
          <Skeleton className="size-12 shrink-0" rounded="2xl" />
          <div className="min-w-0 flex-1">
            <Skeleton className="h-6 w-64 max-w-full" rounded="md" />
            <Skeleton className="mt-2.5 h-3.5 w-44 max-w-full" rounded="md" />
          </div>
        </div>
      </div>
      <div
        aria-hidden="true"
        className="grid gap-4 md:grid-cols-2"
      >
        {Array.from({ length: 2 }, (_, index) => (
          <div
            key={index}
            className="rounded-[2rem] border border-outline bg-surface p-4 shadow-lift sm:p-5"
          >
            <Skeleton className="h-3 w-20" rounded="md" />
            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {Array.from({ length: 6 }, (_, cell) => (
                <div
                  key={cell}
                  className="rounded-2xl bg-surface-container/55 px-3.5 py-3"
                >
                  <Skeleton className="h-2.5 w-14" rounded="md" />
                  <Skeleton className="mt-2.5 h-4 w-20 max-w-full" rounded="md" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div
        aria-hidden="true"
        className="rounded-[2rem] border border-outline bg-surface p-4 shadow-lift sm:p-6"
      >
        <Skeleton className="h-4 w-24" rounded="md" />
        <Skeleton className="mt-4 h-36 w-full" rounded="2xl" />
        <Skeleton className="mt-3 h-36 w-full" rounded="2xl" />
      </div>
    </div>
  );
}

function StreamsSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading streams"
      className="rounded-[2rem] border border-outline bg-surface p-4 shadow-lift sm:p-6"
    >
      <span className="sr-only">Loading streams, map and splits...</span>
      <div aria-hidden="true">
        <Skeleton className="h-4 w-24" rounded="md" />
        <Skeleton className="mt-2 h-3 w-64 max-w-full" rounded="md" />
        <Skeleton className="mt-4 h-36 w-full" rounded="2xl" />
        <Skeleton className="mt-3 h-36 w-full" rounded="2xl" />
      </div>
    </div>
  );
}

function ActivityNavLink({
  activity,
  direction,
}: {
  activity: { id: string; name: string; startDateLocal: string | null };
  direction: "older" | "newer";
}) {
  const isOlder = direction === "older";
  return (
    <Link
      href={`/activities/${encodeURIComponent(activity.id)}`}
      className={`group flex min-w-0 items-center gap-3 rounded-2xl border border-outline bg-surface px-4 py-3.5 shadow-lift transition-colors hover:bg-surface-container/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
        isOlder ? "" : "sm:flex-row-reverse sm:text-right"
      }`}
    >
      {isOlder ? (
        <ChevronLeft aria-hidden="true" className="size-4 shrink-0 text-muted" />
      ) : (
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted" />
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-muted">
          {isOlder ? "Older" : "Newer"}
        </span>
        <span className="mt-0.5 block truncate text-sm font-semibold text-on-surface group-hover:underline group-hover:underline-offset-4">
          {activity.name}
        </span>
      </span>
    </Link>
  );
}

export function ActivityDetailView({ activityId }: { activityId: string }) {
  const todayKey = useTodayKey();
  const unitSystem = useUnitSystem();

  const {
    data: detail,
    isPending,
    isError,
    error,
    refetch,
    isFetching,
  } = useActivityDetail(activityId);

  const canLoadDetails = Boolean(detail && !detail.limited);
  const {
    data: intervalsData,
    isPending: intervalsPending,
    isError: intervalsError,
    refetch: refetchIntervals,
    isFetching: intervalsFetching,
  } = useActivityIntervals(activityId, canLoadDetails);
  const canLoadStreams = Boolean(
    detail &&
      !detail.limited &&
      detail.availableStreams.length > 0,
  );
  const {
    data: streamsData,
    isPending: streamsPending,
    isError: streamsError,
    refetch: refetchStreams,
    isFetching: streamsFetching,
  } = useActivityStreams(activityId, canLoadStreams);

  const dayKey = useMemo(
    () => (detail ? parseDayKey(detail) : null),
    [detail],
  );
  const navRange = useMemo(() => {
    if (!dayKey) return null;
    const from = addDays(dayKey, -60);
    return {
      from: from < MIN_DATE_KEY ? MIN_DATE_KEY : from,
      to: addDays(dayKey, 60),
    };
  }, [dayKey]);
  const { data: nearbyActivities } = useActivitiesRange(navRange);
  const { older, newer } = useMemo(() => {
    const list = [...(nearbyActivities ?? [])].sort((a, b) => {
      const left = a.startDateLocal ?? "";
      const right = b.startDateLocal ?? "";
      if (left === right) return a.id.localeCompare(b.id);
      return left < right ? 1 : -1;
    });
    const index = list.findIndex((item) => item.id === activityId);
    if (index === -1) {
      return { older: null, newer: null };
    }
    return {
      older: list[index + 1] ?? null,
      newer: list[index - 1] ?? null,
    };
  }, [nearbyActivities, activityId]);

  const [selectedIntervalId, setSelectedIntervalId] = useState<string | null>(
    null,
  );
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [shareStatus, setShareStatus] = useState<
    "idle" | "copied" | "failed"
  >("idle");
  const shareTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (shareTimer.current !== null) {
        window.clearTimeout(shareTimer.current);
      }
    },
    [],
  );

  const handleHoverIndex = useCallback((index: number | null) => {
    setHoverIndex(index);
  }, []);

  async function handleShare() {
    const url = window.location.href;
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard is not available.");
      }
      await navigator.clipboard.writeText(url);
      setShareStatus("copied");
      if (shareTimer.current !== null) {
        window.clearTimeout(shareTimer.current);
      }
      shareTimer.current = window.setTimeout(() => {
        setShareStatus("idle");
      }, 2500);
    } catch {
      setShareStatus("failed");
    }
  }

  if (!detail && isPending) return <DetailSkeleton />;

  if (!detail) {
    const notFound =
      isError &&
      error instanceof ApiClientError &&
      (error.status === 404 || error.code === "not_found");
    if (notFound) {
      return (
        <section className="flex flex-col items-center rounded-[2rem] border border-outline bg-surface px-5 py-10 text-center shadow-lift sm:px-8 sm:py-12">
          <h1 className="display-title text-[1.5rem] text-on-surface">
            Activity not found
          </h1>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
            This activity does not exist or is not available for your
            intervals.icu account.
          </p>
          <Link href="/activities" className={buttonClassName({ className: "mt-5" })}>
            Back to activities
          </Link>
        </section>
      );
    }
    if (isError && error) {
      return (
        <DataError
          title="Could not load this activity"
          error={error}
          onRetry={() => void refetch()}
          isRetrying={isFetching}
        />
      );
    }
    return <DetailSkeleton />;
  }

  const group = getSportGroup(detail.type);
  const limited = detail.limited;
  const dateLabel = dayKey
    ? formatActivityDate(dayKey, todayKey ?? dayKey)
    : "Date unavailable";
  const timeLabel = dayKey ? getLocalTimeLabel(detail.startDateLocal) : null;
  const weatherTemp = detail.averageWeatherTempC ?? detail.averageTempC;
  const weatherLabel =
    weatherTemp !== null ? formatTemperature(weatherTemp, unitSystem) : null;
  const sportLabel = limited ? "Strava" : getSportLabel(detail.type);
  const metaParts = [sportLabel, dateLabel, timeLabel, weatherLabel].filter(
    Boolean,
  ) as string[];
  const externalUrl = `https://intervals.icu/activities/${encodeURIComponent(
    detail.id,
  )}`;

  const statGroups = limited ? [] : buildActivityStatGroups(detail, unitSystem);
  const zoneDistributions = limited
    ? []
    : buildZoneDistributions(detail, unitSystem);

  const intervals = limited ? [] : (intervalsData ?? []);
  const selectedInterval =
    intervals.find((interval) => interval.id === selectedIntervalId) ?? null;
  const selectedRange =
    selectedInterval &&
    selectedInterval.startIndex !== null &&
    selectedInterval.endIndex !== null &&
    selectedInterval.endIndex >= selectedInterval.startIndex
      ? {
          fromIndex: selectedInterval.startIndex,
          toIndex: selectedInterval.endIndex,
        }
      : null;

  const streams = streamsData?.streams ?? [];
  const streamIndices = streamsData?.indices ?? [];
  const streamLength = streamsData?.length ?? 0;
  const splits = streamsData?.splits ?? null;
  const chosenSplits = splits
    ? unitSystem === "imperial"
      ? splits.mile
      : splits.km
    : null;

  const latlngStream = streams.find((stream) => stream.type === "latlng");
  const lat = latlngStream?.data ?? [];
  const lng = latlngStream?.data2 ?? [];
  let gpsPointCount = 0;
  if (latlngStream) {
    const count = Math.min(lat.length, lng.length);
    for (let position = 0; position < count; position += 1) {
      const latitude = lat[position];
      const longitude = lng[position];
      if (
        typeof latitude === "number" &&
        typeof longitude === "number" &&
        Number.isFinite(latitude) &&
        Number.isFinite(longitude)
      ) {
        gpsPointCount += 1;
      }
    }
  }
  const hasMap = gpsPointCount >= 2;
  const hasCharts = streams.length > 0;
  const streamsReady = Boolean(streamsData);
  const hasAnyStreamContent = hasCharts || hasMap;

  return (
    <div className="space-y-4 sm:space-y-6">
      <header className="rounded-[2rem] border border-outline bg-surface p-4 shadow-lift sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/activities"
            className="inline-flex items-center gap-1.5 rounded-md text-sm font-semibold text-secondary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            Activities
          </Link>
          {!limited && (older || newer) ? (
            <nav aria-label="Nearby activities" className="flex items-center gap-1">
              {newer ? (
                <Link
                  href={`/activities/${encodeURIComponent(newer.id)}`}
                  aria-label={`Newer activity: ${newer.name}`}
                  title={`Newer: ${newer.name}`}
                  className="grid size-9 place-items-center rounded-full border border-outline text-muted transition-colors hover:bg-surface-container hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <ChevronRight aria-hidden="true" className="size-4" />
                </Link>
              ) : null}
              {older ? (
                <Link
                  href={`/activities/${encodeURIComponent(older.id)}`}
                  aria-label={`Older activity: ${older.name}`}
                  title={`Older: ${older.name}`}
                  className="grid size-9 place-items-center rounded-full border border-outline text-muted transition-colors hover:bg-surface-container hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <ChevronLeft aria-hidden="true" className="size-4" />
                </Link>
              ) : null}
            </nav>
          ) : null}
        </div>

        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-start">
          <div className="flex min-w-0 flex-1 items-start gap-3 sm:gap-4">
            <SportTile group={group} size="lg" muted={limited} />
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                <h1 className="display-title min-w-0 break-words text-[clamp(1.5rem,5vw,2rem)] text-on-surface">
                  {detail.name}
                </h1>
                {limited ? <LimitedBadge /> : null}
              </div>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted sm:text-sm">
                {metaParts.map((part, index) => (
                  <span
                    key={`${part}-${index}`}
                    className="inline-flex items-center gap-1.5"
                  >
                    {index > 0 ? <span aria-hidden="true">·</span> : null}
                    <span className={index > 0 ? "tnum" : undefined}>{part}</span>
                  </span>
                ))}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void handleShare()}>
              {shareStatus === "copied" ? (
                <Check aria-hidden="true" className="size-4" />
              ) : (
                <Copy aria-hidden="true" className="size-4" />
              )}
              {shareStatus === "copied" ? "Link copied" : "Share link"}
            </Button>
            <a
              href={externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClassName({ variant: "outline", size: "sm" })}
            >
              Open in intervals.icu
              <ArrowUpRight aria-hidden="true" className="size-4" />
            </a>
          </div>
        </div>

        <p
          role="status"
          aria-live="polite"
          className={
            shareStatus === "failed"
              ? "mt-3 text-xs font-medium text-error"
              : "mt-3 text-xs font-medium text-muted"
          }
        >
          {shareStatus === "copied"
            ? "Link copied to clipboard."
            : shareStatus === "failed"
              ? "Could not copy the link. Copy it from the address bar."
              : ""}
        </p>
      </header>

      {limited ? (
        <section className="rounded-[2rem] border border-dashed border-outline-strong bg-surface p-6 text-center shadow-lift sm:p-10">
          <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-surface-container text-muted">
            <Lock aria-hidden="true" className="size-5" />
          </div>
          <h2 className="display-title mt-4 text-[1.35rem] text-on-surface">
            Details are not available
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
            Strava does not share the details of this activity with other apps.
            You can still open the full activity in intervals.icu.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <a
              href={externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClassName()}
            >
              Open in intervals.icu
              <ArrowUpRight aria-hidden="true" className="size-4" />
            </a>
            <Link href="/activities" className={buttonClassName({ variant: "outline" })}>
              Back to activities
            </Link>
          </div>
        </section>
      ) : (
        <>
          {statGroups.length > 0 ? (
            <ActivityStatGrid groups={statGroups} />
          ) : (
            <p className="rounded-2xl border border-dashed border-outline px-4 py-4 text-sm text-muted">
              This activity has no summary statistics.
            </p>
          )}

          {streamsError && !streamsData ? (
            <section
              aria-label="Streams unavailable"
              className="flex flex-wrap items-center justify-between gap-3 rounded-[2rem] border border-outline bg-surface px-4 py-4 text-sm text-muted shadow-lift sm:px-6"
            >
              <span>
                Charts, map and splits could not load. Summary statistics are
                still available.
              </span>
              <button
                type="button"
                onClick={() => void refetchStreams()}
                disabled={streamsFetching}
                className="inline-flex items-center gap-1.5 rounded-full border border-outline px-3 py-1.5 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container disabled:opacity-60"
              >
                {streamsFetching ? (
                  <LoaderCircle
                    aria-hidden="true"
                    className="size-3.5 animate-spin"
                  />
                ) : (
                  <RefreshCw aria-hidden="true" className="size-3.5" />
                )}
                Try again
              </button>
            </section>
          ) : null}

          {canLoadStreams && streamsPending && !streamsData ? (
            <StreamsSkeleton />
          ) : null}

          {!canLoadStreams && !limited ? (
            <p className="rounded-2xl border border-dashed border-outline px-4 py-4 text-sm text-muted">
              This activity has no recorded streams. Summary statistics and
              zones show what intervals.icu has.
            </p>
          ) : null}

          {streamsReady && !hasAnyStreamContent ? (
            <p className="rounded-2xl border border-dashed border-outline px-4 py-4 text-sm text-muted">
              No stream data was found for this activity.
            </p>
          ) : null}

          {streamsReady && hasCharts ? (
            <ActivityCharts
              streams={streams}
              indices={streamIndices}
              length={streamLength}
              sportGroup={group}
              unitSystem={unitSystem}
              selectedInterval={selectedInterval}
              onHoverIndex={handleHoverIndex}
            />
          ) : null}

          {streamsReady && hasMap ? (
            <section
              aria-labelledby="activity-map-heading"
              className="rounded-[2rem] border border-outline bg-surface p-4 shadow-lift sm:p-6"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <h2
                  id="activity-map-heading"
                  className="text-base font-semibold text-on-surface"
                >
                  Route
                </h2>
                <p className="text-xs text-muted">
                  Map data © OpenStreetMap contributors
                </p>
              </div>
              <div className="mt-4">
                <ActivityMap
                  lat={lat}
                  lng={lng}
                  indices={streamIndices}
                  selectedRange={selectedRange}
                  hoverIndex={hoverIndex}
                  sportGroup={group}
                />
              </div>
            </section>
          ) : null}

          {intervalsError && !intervalsData ? (
            <p className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-outline px-4 py-3 text-xs text-muted">
              Intervals and laps could not load.
              <button
                type="button"
                onClick={() => void refetchIntervals()}
                disabled={intervalsFetching}
                className="rounded-md font-semibold text-secondary underline-offset-4 hover:underline disabled:opacity-60"
              >
                Try again
              </button>
            </p>
          ) : null}

          {!intervalsError && intervalsPending && canLoadDetails ? (
            <div
              aria-busy="true"
              aria-label="Loading intervals"
              className="rounded-[2rem] border border-outline bg-surface p-4 shadow-lift sm:p-6"
            >
              <span className="sr-only">Loading intervals...</span>
              <div aria-hidden="true">
                <Skeleton className="h-4 w-32" rounded="md" />
                <Skeleton className="mt-4 h-10 w-full" rounded="xl" />
                <Skeleton className="mt-2 h-10 w-full" rounded="xl" />
                <Skeleton className="mt-2 h-10 w-full" rounded="xl" />
              </div>
            </div>
          ) : null}

          {intervals.length > 0 ? (
            <IntervalsTable
              intervals={intervals}
              selectedId={selectedIntervalId}
              onSelect={(id) => {
                setSelectedIntervalId(id);
                if (id === null) setHoverIndex(null);
              }}
              sportType={detail.type}
              unitSystem={unitSystem}
            />
          ) : null}

          {zoneDistributions.length > 0 ? (
            <ZonesSection distributions={zoneDistributions} />
          ) : null}

          {chosenSplits && chosenSplits.splits.length > 0 ? (
            <SplitsSection splits={chosenSplits} unitSystem={unitSystem} />
          ) : null}

          {older || newer ? (
            <nav aria-label="Activity navigation" className="grid gap-3 sm:grid-cols-2">
              {older ? (
                <ActivityNavLink activity={older} direction="older" />
              ) : (
                <span aria-hidden="true" className="hidden sm:block" />
              )}
              {newer ? (
                <ActivityNavLink activity={newer} direction="newer" />
              ) : null}
            </nav>
          ) : null}
        </>
      )}
    </div>
  );
}
