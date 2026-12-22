"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  MapPin,
} from "lucide-react";
import { DataError } from "@/components/app/data-error";
import { ActivityHeatmap } from "@/components/calendar/activity-heatmap";
import { SportDropdown } from "@/components/calendar/sport-dropdown";
import { EmptyPanel } from "@/components/fitness/empty-panel";
import { usePreferences } from "@/components/providers/preferences-provider";
import { buttonClassName } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useHeatmapActivities } from "@/hooks/use-calendar-data";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import {
  allHeatmapStart,
  countHeatmapCandidates,
  olderHeatmapStart,
  selectAllHeatmapActivities,
  selectHeatmapActivities,
  selectHeatmapActivitiesWithOlder,
} from "@/lib/activity-heatmap";
import {
  collectSportGroups,
  filterActivitiesBySports,
  getViewWindow,
  shiftCalendarAnchor,
  type DateRange,
} from "@/lib/calendar";
import { formatCalendarTitle, formatDateRange } from "@/lib/calendar-format";
import {
  isValidDateKey,
  MAX_DATE_KEY,
  MIN_DATE_KEY,
  type DateKey,
} from "@/lib/date-keys";
import { orderSportGroups, type SportGroupId } from "@/lib/sports";

const STEP_CLASS =
  "grid size-9 shrink-0 place-items-center rounded-lg text-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-40";

/**
 * Route heatmap of recorded activities. Moved here from the calendar so the
 * map lives with the other training tools. It shows one month at a time and
 * can reach older activities or all activities through the heatmap controls.
 */
export function HeatmapTool({
  intervalsConnected = true,
}: {
  intervalsConnected?: boolean;
}) {
  const todayKey = useTodayKey();
  const unitSystem = useUnitSystem();
  const { preferences } = usePreferences();
  const weekStartsOn = preferences.firstDayOfWeek;

  const [anchorKey, setAnchorKey] = useState<DateKey | null>(null);
  const [olderFrom, setOlderFrom] = useState<DateKey | null>(null);
  const [allLoaded, setAllLoaded] = useState(false);
  const [selectedSports, setSelectedSports] = useState<Set<SportGroupId>>(
    () => new Set(),
  );

  const anchor = anchorKey ?? todayKey;
  const window = useMemo(
    () =>
      anchor && intervalsConnected
        ? getViewWindow("month", anchor, weekStartsOn)
        : null,
    [anchor, intervalsConnected, weekStartsOn],
  );

  const allRange = useMemo<DateRange | null>(() => {
    if (!window || !allLoaded) return null;
    return { from: allHeatmapStart(window.visibleEnd), to: window.visibleEnd };
  }, [allLoaded, window]);

  const olderRange = useMemo<DateRange | null>(() => {
    if (
      !window ||
      allLoaded ||
      !olderFrom ||
      olderFrom >= window.visibleStart
    ) {
      return null;
    }
    return { from: olderFrom, to: window.visibleEnd };
  }, [allLoaded, olderFrom, window]);

  const periodRange = useMemo<DateRange | null>(
    () => (window ? { from: window.visibleStart, to: window.visibleEnd } : null),
    [window],
  );

  const range = allRange ?? olderRange ?? periodRange;
  const query = useHeatmapActivities(range);
  const source = useMemo(() => query.data ?? [], [query.data]);

  const sportGroups = useMemo(
    () => orderSportGroups(new Set(collectSportGroups(source, []))),
    [source],
  );
  const filtered = useMemo(
    () => filterActivitiesBySports(source, selectedSports),
    [source, selectedSports],
  );

  const activities = useMemo(() => {
    if (!window) return [];
    if (allRange) {
      return selectAllHeatmapActivities(
        filtered,
        allRange.from,
        window.visibleEnd,
      );
    }
    if (olderRange) {
      return selectHeatmapActivitiesWithOlder(
        filtered,
        window.visibleStart,
        window.visibleEnd,
        olderRange.from,
      );
    }
    return selectHeatmapActivities(
      filtered,
      window.visibleStart,
      window.visibleEnd,
    );
  }, [allRange, filtered, olderRange, window]);

  const candidateCount = useMemo(() => {
    if (!window) return 0;
    const start = allRange
      ? allRange.from
      : olderRange
        ? olderRange.from
        : window.visibleStart;
    return countHeatmapCandidates(filtered, start, window.visibleEnd);
  }, [allRange, filtered, olderRange, window]);

  const periodLabel =
    anchor && window
      ? allLoaded
        ? "All activities"
        : olderRange && window
          ? formatDateRange(olderRange.from, window.visibleEnd)
          : formatCalendarTitle("month", anchor, weekStartsOn)
      : "";
  const downloadFilename = window
    ? allLoaded
      ? `zone2-heatmap-all-${window.visibleEnd}.png`
      : `zone2-heatmap-${
          olderRange ? olderRange.from : window.visibleStart
        }-to-${window.visibleEnd}.png`
    : "zone2-heatmap.png";

  function resetRange() {
    setOlderFrom(null);
    setAllLoaded(false);
  }

  function setAnchorClamped(next: DateKey) {
    resetRange();
    if (next < MIN_DATE_KEY) setAnchorKey(MIN_DATE_KEY);
    else if (next > MAX_DATE_KEY) setAnchorKey(MAX_DATE_KEY);
    else setAnchorKey(next);
  }

  function shiftMonth(direction: -1 | 1) {
    if (!anchor) return;
    setAnchorClamped(shiftCalendarAnchor("month", anchor, direction));
  }

  function handlePickDate(value: string) {
    if (!isValidDateKey(value)) return;
    setAnchorClamped(value);
  }

  function goToToday() {
    if (todayKey) setAnchorClamped(todayKey);
  }

  function handleLoadOlder() {
    if (!window) return;
    setAllLoaded(false);
    const base =
      olderFrom && olderFrom < window.visibleStart
        ? olderFrom
        : window.visibleStart;
    setOlderFrom(olderHeatmapStart(base));
  }

  function handleLoadAll() {
    setOlderFrom(null);
    setAllLoaded(true);
  }

  const loading = query.isPending || query.isPlaceholderData;
  const showError = query.isError && !query.data;
  const loadingOlder = query.isFetching && olderRange !== null;
  const loadingAll = query.isFetching && allRange !== null;
  const rangeStart = allRange
    ? allRange.from
    : olderRange
      ? olderRange.from
      : (window?.visibleStart ?? null);

  return (
    <section
      aria-labelledby="heatmap-tool-heading"
      className="rounded-xl border border-outline bg-surface p-4 sm:p-6"
    >
      <div className="flex flex-col gap-4">
        <div>
          <h2
            id="heatmap-tool-heading"
            className="text-lg font-semibold text-on-surface"
          >
            Activity heatmap
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
            Every GPS route you recorded, drawn on one map. Brighter lines mean
            more sessions on that route.
          </p>
        </div>

        {!intervalsConnected ? (
          <EmptyPanel
            pose="plan"
            icon={MapPin}
            title="Connect intervals.icu to see your heatmap"
            body="The heatmap reads activities from intervals.icu. Connect your account in Settings, then come back."
          >
            <Link
              href="/settings"
              className={buttonClassName({ variant: "outline", size: "sm" })}
            >
              Open settings
            </Link>
          </EmptyPanel>
        ) : (
          <>
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
              <div className="flex min-w-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  aria-label="Previous month"
                  className={STEP_CLASS}
                >
                  <ChevronLeft aria-hidden="true" className="size-4" />
                </button>
                <label className="relative inline-flex min-w-0 flex-1 items-center sm:flex-none">
                  <span className="sr-only">Jump to date</span>
                  <CalendarDays
                    aria-hidden="true"
                    className="pointer-events-none absolute left-2.5 size-4 text-muted"
                  />
                  <input
                    type="date"
                    aria-label="Jump to date"
                    value={anchor ?? ""}
                    min={MIN_DATE_KEY}
                    max={MAX_DATE_KEY}
                    onChange={(event) => handlePickDate(event.target.value)}
                    className="tnum h-9 w-full min-w-0 rounded-lg border border-outline bg-transparent pl-8 pr-2 text-base font-medium text-on-surface transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:w-[10.5rem] sm:text-sm"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => shiftMonth(1)}
                  aria-label="Next month"
                  className={STEP_CLASS}
                >
                  <ChevronRight aria-hidden="true" className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={goToToday}
                  className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg border border-outline-strong bg-surface px-3 text-[13px] font-medium text-on-surface transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  Today
                </button>
              </div>
              <p className="tnum text-xs text-muted sm:ml-1">{periodLabel}</p>
              {sportGroups.length > 0 ? (
                <SportDropdown
                  groups={sportGroups}
                  selected={selectedSports}
                  onChange={setSelectedSports}
                  className="sm:ml-auto"
                />
              ) : null}
            </div>

            {showError ? (
              <DataError
                title="Could not load your activities for the heatmap"
                error={query.error}
                onRetry={() => void query.refetch()}
                isRetrying={query.isFetching}
              />
            ) : loading || !window ? (
              <div
                aria-busy="true"
                aria-label="Loading activity heatmap"
                className="space-y-3"
              >
                <span className="sr-only">Loading heatmap routes...</span>
                <Skeleton
                  className="h-[420px] w-full sm:h-[520px]"
                  rounded="2xl"
                />
              </div>
            ) : (
              <ActivityHeatmap
                key={allLoaded ? "all" : "period"}
                activities={activities}
                totalCandidates={candidateCount}
                unitSystem={unitSystem}
                periodLabel={periodLabel}
                onLoadOlder={handleLoadOlder}
                loadingOlder={loadingOlder}
                onLoadAll={handleLoadAll}
                loadingAll={loadingAll}
                allLoaded={allLoaded}
                onShowPeriod={
                  allLoaded || olderFrom !== null ? resetRange : undefined
                }
                olderError={
                  query.isError && (olderRange !== null || allRange !== null)
                }
                canLoadOlder={
                  !allLoaded && Boolean(rangeStart && rangeStart > MIN_DATE_KEY)
                }
                canLoadAll={!allLoaded}
                downloadFilename={downloadFilename}
              />
            )}
          </>
        )}
      </div>
    </section>
  );
}
