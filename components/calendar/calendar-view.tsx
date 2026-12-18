"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  LoaderCircle,
  RefreshCw,
} from "lucide-react";
import { DataError } from "@/components/app/data-error";
import { PageHeading } from "@/components/app/page-heading";
import { AgendaView } from "@/components/calendar/agenda-view";
import { DaySheet } from "@/components/calendar/day-sheet";
import { MonthView } from "@/components/calendar/month-view";
import { WeekView } from "@/components/calendar/week-view";
import { usePreferences } from "@/components/providers/preferences-provider";
import {
  SegmentedControl,
  type SegmentedOption,
} from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { SportFilter } from "@/components/ui/sport-filter";
import {
  calendarDataQueryKey,
  fetchCalendarData,
  useCalendarData,
} from "@/hooks/use-calendar-data";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import { useAthleteProfile } from "@/hooks/use-athlete";
import {
  collectSportGroups,
  filterActivitiesBySports,
  filterEventsBySports,
  getViewWindow,
  groupActivitiesByDate,
  groupEventsByDate,
  shiftCalendarAnchor,
  type DateRange,
} from "@/lib/calendar";
import { formatCalendarTitle } from "@/lib/calendar-format";
import {
  isValidDateKey,
  MAX_DATE_KEY,
  MIN_DATE_KEY,
  type DateKey,
} from "@/lib/date-keys";
import type { CalendarView as CalendarViewMode } from "@/lib/prefs";
import { orderSportGroups, type SportGroupId } from "@/lib/sports";
import { cn, getFirstName } from "@/lib/utils";

const VIEW_OPTIONS: readonly SegmentedOption<CalendarViewMode>[] = [
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
  { value: "agenda", label: "Agenda" },
];

function CalendarSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading calendar"
      className="overflow-hidden rounded-[2rem] border border-outline bg-surface p-4 shadow-lift sm:p-6"
    >
      <span className="sr-only">Loading your calendar...</span>
      <div aria-hidden="true">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Skeleton className="h-10 w-56" rounded="2xl" />
          <Skeleton className="h-10 w-44" rounded="full" />
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          <Skeleton className="h-10 w-64" rounded="full" />
          <Skeleton className="h-9 w-44" rounded="full" />
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <Skeleton className="h-9 w-16" rounded="full" />
          <Skeleton className="h-9 w-20" rounded="full" />
          <Skeleton className="h-9 w-20" rounded="full" />
          <Skeleton className="h-9 w-24" rounded="full" />
        </div>
        <div className="mt-6 border-t border-outline pt-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="h-20" rounded="2xl" />
            ))}
          </div>
          <div className="mt-5 space-y-2.5">
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="h-20" rounded="2xl" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function CalendarBodySkeleton({ view }: { view: CalendarViewMode }) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading calendar data"
      className="border-t border-outline p-4 sm:p-6"
    >
      <span className="sr-only">Loading sessions and plans...</span>
      <div aria-hidden="true">
        {view === "week" ? (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {Array.from({ length: 4 }, (_, index) => (
                <Skeleton key={index} className="h-20" rounded="2xl" />
              ))}
            </div>
            <div className="mt-5 space-y-2.5">
              {Array.from({ length: 5 }, (_, index) => (
                <div
                  key={index}
                  className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-3 rounded-2xl border border-outline p-3 sm:grid-cols-[4.75rem_minmax(0,1fr)] sm:gap-4"
                >
                  <Skeleton className="mx-auto h-14 w-12" rounded="xl" />
                  <Skeleton className="h-14 w-full" rounded="2xl" />
                </div>
              ))}
            </div>
          </>
        ) : view === "month" ? (
          <>
            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: 7 }, (_, index) => (
                <Skeleton key={index} className="h-7" rounded="lg" />
              ))}
            </div>
            <div className="mt-2 grid grid-cols-7 gap-1.5">
              {Array.from({ length: 35 }, (_, index) => (
                <Skeleton key={index} className="h-20 sm:h-24" rounded="lg" />
              ))}
            </div>
          </>
        ) : (
          <div className="space-y-4">
            {Array.from({ length: 3 }, (_, index) => (
              <div key={index}>
                <Skeleton className="h-12 w-full" rounded="xl" />
                <div className="mt-2.5 space-y-2">
                  <Skeleton className="h-16 w-full" rounded="2xl" />
                  <Skeleton className="h-16 w-full" rounded="2xl" />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function CalendarView() {
  const todayKey = useTodayKey();
  const { preferences } = usePreferences();
  const unitSystem = useUnitSystem();
  const { data: athlete } = useAthleteProfile();
  const queryClient = useQueryClient();

  // Null overrides fall back to today and the saved default view. Once the
  // user navigates or changes view, the override takes over.
  const [anchorOverride, setAnchorOverride] = useState<DateKey | null>(null);
  const [viewOverride, setViewOverride] = useState<CalendarViewMode | null>(
    null,
  );
  const view = viewOverride ?? preferences.defaultCalendarView;
  const anchorKey = anchorOverride ?? todayKey;
  const [selectedSports, setSelectedSports] = useState<Set<SportGroupId>>(
    () => new Set(),
  );
  const [selectedDay, setSelectedDay] = useState<DateKey | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const weekStartsOn = preferences.firstDayOfWeek;

  const calendarWindow = useMemo(
    () =>
      anchorKey
        ? getViewWindow(view, anchorKey, weekStartsOn)
        : null,
    [anchorKey, view, weekStartsOn],
  );

  const range = useMemo<DateRange | null>(
    () =>
      calendarWindow
        ? {
            from: calendarWindow.fetchStart,
            to: calendarWindow.fetchEnd,
          }
        : null,
    [calendarWindow],
  );

  const {
    data,
    isPending,
    isError,
    error,
    refetch,
    isFetching,
    isPlaceholderData,
  } = useCalendarData(range);

  // Warm the previous and next periods once the current one is loaded.
  useEffect(() => {
    if (!data || isPlaceholderData || !anchorKey || !calendarWindow) return;
    for (const direction of [-1, 1] as const) {
      const nextAnchor = shiftCalendarAnchor(view, anchorKey, direction);
      const nextWindow = getViewWindow(view, nextAnchor, weekStartsOn);
      const nextRange = {
        from: nextWindow.fetchStart,
        to: nextWindow.fetchEnd,
      };
      void queryClient.prefetchQuery({
        queryKey: calendarDataQueryKey(nextRange),
        queryFn: () => fetchCalendarData(nextRange),
        staleTime: 5 * 60 * 1_000,
      });
    }
  }, [
    anchorKey,
    calendarWindow,
    data,
    isPlaceholderData,
    queryClient,
    view,
    weekStartsOn,
  ]);

  // Placeholder data from the previous period is only shown when that fetch
  // window already covers every visible day (for example the next week, which
  // sat in the one-week buffer). Otherwise show a skeleton until fresh data
  // arrives.
  const covered = Boolean(
    range &&
      calendarWindow &&
      data &&
      data.range.from <= calendarWindow.visibleStart &&
      data.range.to >= calendarWindow.visibleEnd,
  );

  const activities = useMemo(() => data?.activities ?? [], [data]);
  const events = useMemo(() => data?.events ?? [], [data]);

  const visibleActivities = useMemo(
    () => filterActivitiesBySports(activities, selectedSports),
    [activities, selectedSports],
  );
  const visibleEvents = useMemo(
    () => filterEventsBySports(events, selectedSports),
    [events, selectedSports],
  );

  const activitiesByDate = useMemo(
    () => groupActivitiesByDate(visibleActivities),
    [visibleActivities],
  );
  const eventsByDate = useMemo(
    () => groupEventsByDate(visibleEvents),
    [visibleEvents],
  );
  const allActivitiesByDate = useMemo(
    () => groupActivitiesByDate(activities),
    [activities],
  );
  const allEventsByDate = useMemo(
    () => groupEventsByDate(events),
    [events],
  );

  const sportGroups = useMemo(() => {
    const found = new Set<SportGroupId>(
      collectSportGroups(
        covered ? activities : [],
        covered ? events : [],
      ),
    );
    for (const group of selectedSports) found.add(group);
    return orderSportGroups(found);
  }, [activities, covered, events, selectedSports]);

  const periodTitle =
    anchorKey && calendarWindow
      ? formatCalendarTitle(view, anchorKey, weekStartsOn)
      : "";
  const periodUnit = view === "week" ? "week" : "month";
  const todayInView = Boolean(
    todayKey &&
      calendarWindow &&
      todayKey >= calendarWindow.visibleStart &&
      todayKey <= calendarWindow.visibleEnd,
  );
  const hasSportFilters = selectedSports.size > 0;

  const firstName = athlete ? getFirstName(athlete.name) : null;
  const description = firstName
    ? `${firstName}'s sessions, weekly totals, and planned work.`
    : "Your sessions, weekly totals, and planned work.";

  const showBodyError = isError && !covered;
  const showBodySkeleton =
    !showBodyError && (!covered || isPending || !data);

  function changeView(next: CalendarViewMode) {
    setViewOverride(next);
  }

  function shiftPeriod(direction: -1 | 1) {
    if (!anchorKey) return;
    setAnchorOverride(shiftCalendarAnchor(view, anchorKey, direction));
  }

  function goToToday() {
    if (todayKey) setAnchorOverride(todayKey);
  }

  function handlePickDate(value: string) {
    if (!isValidDateKey(value)) return;
    if (value < MIN_DATE_KEY) setAnchorOverride(MIN_DATE_KEY);
    else if (value > MAX_DATE_KEY) setAnchorOverride(MAX_DATE_KEY);
    else setAnchorOverride(value);
  }

  function clearSports() {
    setSelectedSports(new Set());
  }

  function openWeek(weekStart: DateKey) {
    setAnchorOverride(weekStart);
    setViewOverride("week");
  }

  function handleTouchStart(event: React.TouchEvent<HTMLDivElement>) {
    if (view !== "week" || event.touches.length !== 1) {
      touchStartRef.current = null;
      return;
    }
    const touch = event.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  }

  function handleTouchEnd(event: React.TouchEvent<HTMLDivElement>) {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (view !== "week" || !start) return;
    const touch = event.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) >= 56 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      shiftPeriod(dx < 0 ? 1 : -1);
    }
  }

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeading title="Calendar" description={description} />

      {!todayKey || !anchorKey || !calendarWindow ? (
        <CalendarSkeleton />
      ) : (
        <>
          <section
            aria-label="Training calendar"
            className="overflow-hidden rounded-[2rem] border border-outline bg-surface shadow-lift"
          >
            <div className="flex flex-col gap-4 p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => shiftPeriod(-1)}
                    aria-label={`Previous ${periodUnit}`}
                    className="grid size-10 shrink-0 place-items-center rounded-full border border-outline text-muted transition-colors hover:bg-surface-container hover:text-on-surface"
                  >
                    <ChevronLeft aria-hidden="true" className="size-5" />
                  </button>
                  <h2
                    aria-live="polite"
                    className="display-title tnum min-w-0 px-2 text-[clamp(1.15rem,4.4vw,1.55rem)] text-on-surface"
                  >
                    {periodTitle}
                  </h2>
                  <button
                    type="button"
                    onClick={() => shiftPeriod(1)}
                    aria-label={`Next ${periodUnit}`}
                    className="grid size-10 shrink-0 place-items-center rounded-full border border-outline text-muted transition-colors hover:bg-surface-container hover:text-on-surface"
                  >
                    <ChevronRight aria-hidden="true" className="size-5" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={goToToday}
                    disabled={todayInView}
                    className="inline-flex h-10 items-center justify-center rounded-full border border-outline px-4 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container disabled:pointer-events-none disabled:opacity-50"
                  >
                    Today
                  </button>
                  <label className="relative inline-flex items-center">
                    <span className="sr-only">Jump to date</span>
                    <CalendarDays
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 size-4 text-muted"
                    />
                    <input
                      type="date"
                      aria-label="Jump to date"
                      value={anchorKey}
                      min={MIN_DATE_KEY}
                      max={MAX_DATE_KEY}
                      onChange={(event) => handlePickDate(event.target.value)}
                      className="tnum h-10 w-[11.5rem] rounded-full border border-outline bg-surface pl-9 pr-3 text-sm font-medium text-on-surface transition-colors hover:bg-surface-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
                    />
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <SegmentedControl
                  name="calendarView"
                  value={view}
                  options={VIEW_OPTIONS}
                  onChange={changeView}
                />
                {isFetching && !isPending ? (
                  <span
                    role="status"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-muted"
                  >
                    <LoaderCircle
                      aria-hidden="true"
                      className="size-3.5 animate-spin"
                    />
                    Updating
                  </span>
                ) : null}
              </div>

              {sportGroups.length > 0 ? (
                <div>
                  <p
                    id="calendar-sport-filter-label"
                    className="text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-muted"
                  >
                    Sport
                  </p>
                  <SportFilter
                    className="mt-2"
                    groups={sportGroups}
                    selected={selectedSports}
                    onChange={setSelectedSports}
                    labelledBy="calendar-sport-filter-label"
                  />
                </div>
              ) : null}
            </div>

            {isError && data && covered ? (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 border-t border-outline bg-error-container/60 px-4 py-3 text-sm text-on-error-container sm:px-6"
              >
                <span>{error.message}</span>
                <button
                  type="button"
                  onClick={() => void refetch()}
                  disabled={isFetching}
                  className="inline-flex items-center gap-1.5 rounded-full border border-current/30 px-3 py-1.5 text-xs font-semibold transition-colors hover:bg-error-container disabled:opacity-60"
                >
                  {isFetching ? (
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
            ) : null}

            {showBodyError ? (
              <div className="border-t border-outline p-4 sm:p-6">
                <DataError
                  title="Could not load your calendar"
                  error={error}
                  onRetry={() => void refetch()}
                  isRetrying={isFetching}
                />
              </div>
            ) : showBodySkeleton ? (
              <CalendarBodySkeleton view={view} />
            ) : (
              <div
                onTouchStart={handleTouchStart}
                onTouchEnd={handleTouchEnd}
                className={cn(view === "week" && "touch-pan-y")}
              >
                {view === "week" ? (
                  <WeekView
                    anchorKey={anchorKey}
                    todayKey={todayKey}
                    weekStartsOn={weekStartsOn}
                    activitiesByDate={activitiesByDate}
                    eventsByDate={eventsByDate}
                    visibleActivities={visibleActivities}
                    visibleEvents={visibleEvents}
                    unitSystem={unitSystem}
                    onSelectDay={setSelectedDay}
                    onClearFilters={clearSports}
                    hasSportFilters={hasSportFilters}
                  />
                ) : view === "month" ? (
                  <MonthView
                    anchorKey={anchorKey}
                    todayKey={todayKey}
                    weekStartsOn={weekStartsOn}
                    calendarWindow={calendarWindow}
                    activitiesByDate={activitiesByDate}
                    eventsByDate={eventsByDate}
                    visibleActivities={visibleActivities}
                    visibleEvents={visibleEvents}
                    unitSystem={unitSystem}
                    onSelectDay={setSelectedDay}
                    onOpenWeek={openWeek}
                    onClearFilters={clearSports}
                    onToday={goToToday}
                    hasSportFilters={hasSportFilters}
                  />
                ) : (
                  <AgendaView
                    anchorKey={anchorKey}
                    todayKey={todayKey}
                    calendarWindow={calendarWindow}
                    activitiesByDate={activitiesByDate}
                    eventsByDate={eventsByDate}
                    visibleActivities={visibleActivities}
                    visibleEvents={visibleEvents}
                    unitSystem={unitSystem}
                    onSelectDay={setSelectedDay}
                    onOpenWeek={openWeek}
                    onClearFilters={clearSports}
                    onToday={goToToday}
                    hasSportFilters={hasSportFilters}
                  />
                )}
              </div>
            )}
          </section>

          {selectedDay ? (
            <DaySheet
              dateKey={selectedDay}
              activities={allActivitiesByDate.get(selectedDay) ?? []}
              events={allEventsByDate.get(selectedDay) ?? []}
              onClose={() => setSelectedDay(null)}
            />
          ) : null}
        </>
      )}
    </div>
  );
}
