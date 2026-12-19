"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  LoaderCircle,
  Plus,
  RefreshCw,
  X,
} from "lucide-react";
import { DataError } from "@/components/app/data-error";
import { PageHeading } from "@/components/app/page-heading";
import { AgendaView } from "@/components/calendar/agenda-view";
import {
  EventDragPreview,
} from "@/components/calendar/calendar-dnd";
import { DaySheet } from "@/components/calendar/day-sheet";
import {
  EventEditor,
  type EventEditorTarget,
} from "@/components/calendar/event-editor";
import { MonthView } from "@/components/calendar/month-view";
import { WeekView } from "@/components/calendar/week-view";
import { usePreferences } from "@/components/providers/preferences-provider";
import { buttonClassName } from "@/components/ui/button";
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
  useCalendarGarminDays,
} from "@/hooks/use-calendar-data";
import { useEventMutations } from "@/hooks/use-planning";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import { useAthleteProfile } from "@/hooks/use-athlete";
import {
  collectSportGroups,
  filterActivitiesBySports,
  filterEventsBySports,
  getEventStartKey,
  getViewWindow,
  groupActivitiesByDate,
  groupEventsByDate,
  shiftCalendarAnchor,
  type DateRange,
} from "@/lib/calendar";
import {
  formatCalendarTitle,
  formatDayLong,
  formatDayShort,
} from "@/lib/calendar-format";
import {
  isValidDateKey,
  MAX_DATE_KEY,
  MIN_DATE_KEY,
  type DateKey,
} from "@/lib/date-keys";
import {
  mergeDayMetrics,
  metricsFromGarmin,
  metricsFromWellness,
  type DayMetrics,
} from "@/lib/day-metrics";
import { ApiClientError } from "@/lib/api-client";
import type { CalendarEventSummary } from "@/lib/intervals/types";
import type { ProviderStatus } from "@/lib/providers";
import {
  buildComplianceMap,
  isManageableEvent,
  shiftEventToDay,
  type EventCompliance,
} from "@/lib/planning";
import type { CalendarView as CalendarViewMode } from "@/lib/prefs";
import { orderSportGroups, type SportGroupId } from "@/lib/sports";
import { cn, getFirstName } from "@/lib/utils";

const VIEW_OPTIONS: readonly SegmentedOption<CalendarViewMode>[] = [
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
  { value: "agenda", label: "Agenda" },
];

// Drag is pointer and touch only; keyboard users reschedule in the event
// editor. Keep dnd-kit's internal live region quiet so our status notice is
// the one screen readers announce after a move.
const DND_ACCESSIBILITY = {
  announcements: {
    onDragStart: () => "",
    onDragOver: () => "",
    onDragEnd: () => "",
    onDragCancel: () => "",
  },
  screenReaderInstructions: { draggable: "" },
};

function CalendarSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading calendar"
      className="overflow-hidden rounded-xl border border-outline bg-surface"
    >
      <span className="sr-only">Loading your calendar...</span>
      <div aria-hidden="true">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline px-4 py-3 sm:px-5">
          <Skeleton className="h-7 w-44" rounded="md" />
          <div className="flex gap-2">
            <Skeleton className="h-8 w-36" rounded="md" />
            <Skeleton className="h-8 w-20" rounded="md" />
            <Skeleton className="h-8 w-36" rounded="md" />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-b border-outline px-4 py-2.5 sm:px-5">
          <Skeleton className="h-4 w-8" rounded="md" />
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton key={index} className="h-7 w-16" rounded="md" />
          ))}
        </div>
        <div className="grid grid-cols-7 border-b border-outline">
          {Array.from({ length: 7 }, (_, index) => (
            <div key={index} className="min-h-40 border-r border-outline p-2 last:border-r-0">
              <Skeleton className="h-3 w-10" rounded="md" />
              <Skeleton className="mt-3 h-10 w-full" rounded="lg" />
            </div>
          ))}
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
      className="p-4 sm:p-5"
    >
      <span className="sr-only">Loading sessions and plans...</span>
      <div aria-hidden="true">
        {view === "week" ? (
          <>
            <div className="flex gap-8">
              {Array.from({ length: 4 }, (_, index) => (
                <div key={index} className="flex-1">
                  <Skeleton className="h-3 w-12" rounded="md" />
                  <Skeleton className="mt-2 h-5 w-20" rounded="md" />
                </div>
              ))}
            </div>
            <div className="mt-5 grid grid-cols-7 border-t border-outline">
              {Array.from({ length: 7 }, (_, index) => (
                <div key={index} className="min-h-64 border-r border-outline p-2 last:border-r-0">
                  <Skeleton className="h-3 w-10" rounded="md" />
                  <Skeleton className="mt-3 h-14 w-full" rounded="lg" />
                </div>
              ))}
            </div>
          </>
        ) : view === "month" ? (
          <>
            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: 7 }, (_, index) => (
                <Skeleton key={index} className="h-7" rounded="md" />
              ))}
            </div>
            <div className="mt-2 grid grid-cols-7 gap-1.5">
              {Array.from({ length: 35 }, (_, index) => (
                <Skeleton key={index} className="h-40 sm:h-36" rounded="lg" />
              ))}
            </div>
          </>
        ) : (
          <div className="space-y-5">
            {Array.from({ length: 3 }, (_, index) => (
              <div key={index}>
                <Skeleton className="h-12 w-full" rounded="md" />
                <div className="mt-2.5 space-y-2">
                  <Skeleton className="h-14 w-full" rounded="lg" />
                  <Skeleton className="h-14 w-full" rounded="lg" />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function CalendarView({ providers }: { providers: ProviderStatus }) {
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
  const [editor, setEditor] = useState<EventEditorTarget | null>(null);
  const [notice, setNotice] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);
  const [draggedEvent, setDraggedEvent] =
    useState<CalendarEventSummary | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const suppressDayClickRef = useRef(false);
  const addEventButtonRef = useRef<HTMLButtonElement | null>(null);
  const editorTriggerRef = useRef<HTMLElement | null>(null);
  const editorReturnDayRef = useRef<DateKey | null>(null);
  const pendingEditorFocusRef = useRef(false);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 180, tolerance: 8 },
    }),
  );
  const { createEvent, updateEvent, deleteEvent, rescheduleEvent } =
    useEventMutations();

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

  // Day cards combine intervals wellness with Garmin daily totals (steps,
  // floors, burned calories) when Garmin is connected. The visible range, not
  // the fetch buffer, is enough for the cards.
  const garminRange = useMemo<DateRange | null>(
    () =>
      providers.garmin && calendarWindow
        ? { from: calendarWindow.visibleStart, to: calendarWindow.visibleEnd }
        : null,
    [calendarWindow, providers.garmin],
  );
  const { data: garminDays } = useCalendarGarminDays(
    garminRange,
    providers.garmin,
  );

  const metricsByDate = useMemo(() => {
    const byDate = new Map<DateKey, DayMetrics>();
    const add = (date: string, partial: Partial<DayMetrics> | null) => {
      if (!partial || !isValidDateKey(date)) return;
      const merged = mergeDayMetrics(byDate.get(date), partial);
      if (merged) byDate.set(date, merged);
    };
    for (const day of data?.wellness ?? []) {
      add(day.date, metricsFromWellness(day));
    }
    for (const day of garminDays ?? []) {
      add(day.date, metricsFromGarmin(day));
    }
    return byDate;
  }, [data?.wellness, garminDays]);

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

  const complianceByEvent = useMemo(() => {
    if (!todayKey) return new Map<string, EventCompliance>();
    return buildComplianceMap(events, activities, todayKey);
  }, [activities, events, todayKey]);

  useEffect(() => {
    if (!notice || notice.tone !== "success") return;
    const timer = window.setTimeout(() => setNotice(null), 5_000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  // Return focus after the event editor closes. The event editor can be opened
  // from a button that unmounts with the day sheet, so fall back to the day's
  // open button (or the header Add event button) when the trigger is gone.
  useEffect(() => {
    if (editor !== null || !pendingEditorFocusRef.current) return;
    pendingEditorFocusRef.current = false;
    const trigger = editorTriggerRef.current;
    editorTriggerRef.current = null;
    const day = editorReturnDayRef.current;
    editorReturnDayRef.current = null;
    if (trigger && trigger.isConnected && trigger.getClientRects().length > 0) {
      trigger.focus();
      return;
    }
    if (day) {
      const label = `Open ${formatDayLong(day)}`;
      const candidates = Array.from(
        document.querySelectorAll<HTMLElement>(
          `button[aria-label="${label}"]`,
        ),
      );
      const target = candidates.find(
        (element) => element.getClientRects().length > 0,
      );
      if (target) {
        target.focus();
        return;
      }
    }
    addEventButtonRef.current?.focus();
  }, [editor]);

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
  const description =
    view === "week"
      ? firstName
        ? `${firstName}'s training week.`
        : "Your training week."
      : firstName
        ? `${firstName}'s training calendar.`
        : "Your training calendar.";

  const showBodyError = isError && !covered;
  const showBodySkeleton =
    !showBodyError && (!covered || isPending || !data);

  function changeView(next: CalendarViewMode) {
    setViewOverride(next);
  }

  function shiftPeriod(direction: -1 | 1) {
    if (!anchorKey) return;
    const next = shiftCalendarAnchor(view, anchorKey, direction);
    if (next < MIN_DATE_KEY) setAnchorOverride(MIN_DATE_KEY);
    else if (next > MAX_DATE_KEY) setAnchorOverride(MAX_DATE_KEY);
    else setAnchorOverride(next);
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

  function showNotice(tone: "success" | "error", message: string) {
    setNotice({ tone, message });
  }

  function handleSelectDay(day: DateKey) {
    if (suppressDayClickRef.current) {
      suppressDayClickRef.current = false;
      return;
    }
    setSelectedDay(day);
  }

  function rememberEditorTrigger(day: DateKey | null) {
    const active = document.activeElement;
    editorTriggerRef.current =
      active instanceof HTMLElement && active !== document.body
        ? active
        : null;
    editorReturnDayRef.current = day;
    pendingEditorFocusRef.current = true;
  }

  function openCreateEditor(date: DateKey) {
    rememberEditorTrigger(date);
    setSelectedDay(null);
    setEditor({ mode: "create", date });
  }

  function openEditEditor(event: CalendarEventSummary) {
    rememberEditorTrigger(selectedDay ?? getEventStartKey(event));
    setSelectedDay(null);
    setEditor({ mode: "edit", event });
  }

  function handleDragStart(event: DragStartEvent) {
    touchStartRef.current = null;
    const activeEvent = event.active.data.current?.event as
      | CalendarEventSummary
      | undefined;
    if (activeEvent) setDraggedEvent(activeEvent);
  }

  function handleDragEnd(event: DragEndEvent) {
    const dragged = draggedEvent;
    setDraggedEvent(null);
    if (!dragged) return;
    suppressDayClickRef.current = true;
    window.setTimeout(() => {
      suppressDayClickRef.current = false;
    }, 250);

    const overId = event.over?.id;
    if (typeof overId !== "string" || !overId.startsWith("day:")) return;
    const targetDay = overId.slice("day:".length);
    if (!isValidDateKey(targetDay)) return;
    if (!isManageableEvent(dragged)) return;
    if (getEventStartKey(dragged) === targetDay) return;
    if (!shiftEventToDay(dragged, targetDay)) {
      showNotice("error", "This event cannot be moved to that day.");
      return;
    }

    const targetLabel = formatDayShort(targetDay);
    rescheduleEvent(
      { event: dragged, targetDay },
      {
        onSuccess: (response) => {
          showNotice(
            "success",
            `Moved "${response.event.name}" to ${targetLabel}.`,
          );
        },
        onError: (error) => {
          const reason =
            error instanceof ApiClientError ? ` ${error.message}` : "";
          showNotice(
            "error",
            `Could not move "${dragged.name}".${reason}`,
          );
        },
      },
    );
  }

  function handleDragCancel() {
    setDraggedEvent(null);
  }

  function handleTouchStart(event: React.TouchEvent<HTMLDivElement>) {
    if (view !== "week" || event.touches.length !== 1) {
      touchStartRef.current = null;
      return;
    }
    const target = event.target;
    if (target instanceof Element && target.closest("[data-drag-item]")) {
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
    <div className="space-y-5 sm:space-y-6">
      <PageHeading title="Calendar" description={description}>
        <button
          ref={addEventButtonRef}
          type="button"
          onClick={() => anchorKey && openCreateEditor(anchorKey)}
          disabled={!anchorKey}
          className={buttonClassName()}
        >
          <Plus aria-hidden="true" className="size-4" />
          Add event
        </button>
      </PageHeading>

      {notice ? (
        <div
          role={notice.tone === "error" ? "alert" : "status"}
          className={cn(
            "flex items-start justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-sm",
            notice.tone === "error"
              ? "border-[color-mix(in_oklab,var(--error)_30%,transparent)] bg-error-surface text-on-error-surface"
              : "border-[color-mix(in_oklab,var(--data)_30%,transparent)] bg-data-soft text-on-surface",
          )}
        >
          <span className="min-w-0 break-words pt-1">{notice.message}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss message"
            className="grid size-8 shrink-0 place-items-center rounded-lg transition-colors hover:bg-surface/40"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>
      ) : null}

      {!todayKey || !anchorKey || !calendarWindow ? (
        <CalendarSkeleton />
      ) : (
        <>
          <section
            aria-label="Training calendar"
            className="overflow-hidden rounded-xl border border-outline bg-surface shadow-panel"
          >
            <div className="border-b border-outline">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 px-4 py-3 sm:px-5">
                <div className="flex min-w-0 items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => shiftPeriod(-1)}
                    aria-label={`Previous ${periodUnit}`}
                    className="grid size-8 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-muted hover:text-on-surface"
                  >
                    <ChevronLeft aria-hidden="true" className="size-4" />
                  </button>
                  <h2
                    aria-live="polite"
                    className="display-title tnum min-w-0 px-1.5 text-[1.05rem] text-on-surface sm:text-[1.2rem]"
                  >
                    {periodTitle}
                  </h2>
                  <button
                    type="button"
                    onClick={() => shiftPeriod(1)}
                    aria-label={`Next ${periodUnit}`}
                    className="grid size-8 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-muted hover:text-on-surface"
                  >
                    <ChevronRight aria-hidden="true" className="size-4" />
                  </button>
                  {isFetching && !isPending ? (
                    <span
                      role="status"
                      className="ml-2 inline-flex items-center gap-1 text-[0.7rem] text-muted"
                    >
                      <LoaderCircle
                        aria-hidden="true"
                        className="size-3 animate-spin"
                      />
                      Updating
                    </span>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <SegmentedControl
                    name="calendarView"
                    value={view}
                    options={VIEW_OPTIONS}
                    onChange={changeView}
                  />
                  <button
                    type="button"
                    onClick={goToToday}
                    disabled={todayInView}
                    className="inline-flex h-8 items-center justify-center rounded-lg border border-outline-strong bg-surface px-3 text-xs font-medium text-on-surface transition-colors hover:bg-surface-muted disabled:pointer-events-none disabled:opacity-40"
                  >
                    Today
                  </button>
                  <label className="relative inline-flex items-center">
                    <span className="sr-only">Jump to date</span>
                    <CalendarDays
                      aria-hidden="true"
                      className="pointer-events-none absolute left-2.5 size-3.5 text-muted"
                    />
                    <input
                      type="date"
                      aria-label="Jump to date"
                      value={anchorKey}
                      min={MIN_DATE_KEY}
                      max={MAX_DATE_KEY}
                      onChange={(event) => handlePickDate(event.target.value)}
                      className="tnum h-8 w-[10.5rem] rounded-lg border border-outline bg-transparent pl-8 pr-2 text-xs font-medium text-on-surface transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    />
                  </label>
                </div>
              </div>

              {sportGroups.length > 0 ? (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-outline/70 px-4 py-2 sm:px-5">
                  <span
                    id="calendar-sport-filter-label"
                    className="text-[0.7rem] font-medium text-muted"
                  >
                    Sport
                  </span>
                  <SportFilter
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
                  className="inline-flex items-center gap-1.5 rounded-lg border border-current/30 px-3 py-1.5 text-xs font-semibold transition-colors hover:bg-error-container/50 disabled:opacity-60"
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
              <DndContext
                sensors={sensors}
                collisionDetection={pointerWithin}
                accessibility={DND_ACCESSIBILITY}
                onDragStart={handleDragStart}
                onDragEnd={handleDragEnd}
                onDragCancel={handleDragCancel}
              >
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
                      metricsByDate={metricsByDate}
                      visibleActivities={visibleActivities}
                      visibleEvents={visibleEvents}
                      complianceByEvent={complianceByEvent}
                      unitSystem={unitSystem}
                      onSelectDay={handleSelectDay}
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
                      metricsByDate={metricsByDate}
                      visibleActivities={visibleActivities}
                      visibleEvents={visibleEvents}
                      complianceByEvent={complianceByEvent}
                      unitSystem={unitSystem}
                      onSelectDay={handleSelectDay}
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
                      metricsByDate={metricsByDate}
                      visibleActivities={visibleActivities}
                      visibleEvents={visibleEvents}
                      complianceByEvent={complianceByEvent}
                      unitSystem={unitSystem}
                      onSelectDay={handleSelectDay}
                      onOpenWeek={openWeek}
                      onClearFilters={clearSports}
                      onToday={goToToday}
                      hasSportFilters={hasSportFilters}
                    />
                  )}
                </div>
                <p className="border-t border-outline px-4 py-2.5 text-[0.7rem] leading-relaxed text-muted sm:px-5">
                  {view === "agenda"
                    ? "Drag a planned session to another listed day. Use Edit to move it to an empty day."
                    : view === "month"
                      ? "Drag a planned session to another day. Select a day to see details and edit it."
                      : "Drag a planned session to another day (press and hold on touch). Select a day to see details and edit it."}
                </p>
                <DragOverlay dropAnimation={null}>
                  {draggedEvent ? (
                    <EventDragPreview event={draggedEvent} />
                  ) : null}
                </DragOverlay>
              </DndContext>
            )}
          </section>

          {selectedDay ? (
            <DaySheet
              dateKey={selectedDay}
              activities={activitiesByDate.get(selectedDay) ?? []}
              events={eventsByDate.get(selectedDay) ?? []}
              metrics={metricsByDate.get(selectedDay) ?? null}
              complianceByEvent={complianceByEvent}
              onClose={() => setSelectedDay(null)}
              onEditEvent={openEditEditor}
              onAddEvent={(date) => {
                if (isValidDateKey(date)) openCreateEditor(date);
              }}
            />
          ) : null}

          {editor ? (
            <EventEditor
              target={editor}
              unitSystem={unitSystem}
              createEvent={createEvent}
              updateEvent={updateEvent}
              deleteEvent={deleteEvent}
              onClose={() => setEditor(null)}
              onSaved={(_event, message) => {
                setEditor(null);
                showNotice("success", message);
              }}
              onDeleted={(deleted) => {
                setEditor(null);
                showNotice("success", `Deleted "${deleted.name}".`);
              }}
            />
          ) : null}
        </>
      )}
    </div>
  );
}
