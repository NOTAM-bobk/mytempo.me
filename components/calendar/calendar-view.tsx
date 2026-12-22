"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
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
  Map as MapIcon,
  RefreshCw,
  X,
} from "lucide-react";
import { DataError } from "@/components/app/data-error";
import {
  useTopBarLeadingSlot,
  useTopBarSlot,
} from "@/components/app/top-bar-slot";
import { ActivityHeatmap } from "@/components/calendar/activity-heatmap";
import { ActivityUploadDialog } from "@/components/calendar/activity-upload-dialog";
import { AgendaView } from "@/components/calendar/agenda-view";
import { CalendarSearchDialog } from "@/components/calendar/calendar-search-dialog";
import {
  CalendarModeSwitcher,
  CalendarMoreMenu,
  CalendarTopBar,
  type CalendarScreenMode,
} from "@/components/calendar/calendar-top-bar";
import { SportDropdown } from "@/components/calendar/sport-dropdown";
import { EventDragPreview } from "@/components/calendar/calendar-dnd";
import { DaySheet } from "@/components/calendar/day-sheet";
import {
  EventEditor,
  type EventEditorTarget,
} from "@/components/calendar/event-editor";
import { MonthView } from "@/components/calendar/month-view";
import { WeekView } from "@/components/calendar/week-view";
import { ProgressWeekPill } from "@/components/progress/progress-week-pill";
import { EmptyPanel } from "@/components/fitness/empty-panel";
import { usePreferences } from "@/components/providers/preferences-provider";
import { useCalendarState } from "@/hooks/use-calendar-state";
import { useImportedCalendar } from "@/hooks/use-imported-calendar";
import { toImportedCalendarEvent } from "@/lib/calendar-import";
import { saveCalendarOfflineSnapshot } from "@/lib/offline-snapshot";
import { buttonClassName } from "@/components/ui/button";
import {
  SegmentedControl,
  type SegmentedOption,
} from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import {
  calendarDataQueryKey,
  fetchCalendarData,
  useCalendarData,
  useCalendarGarminDays,
  useHeatmapActivities,
  withoutFutureDayMetrics,
} from "@/hooks/use-calendar-data";
import { useCoachCalendarEvents } from "@/hooks/use-coach";
import { useEventMutations } from "@/hooks/use-planning";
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
  formatDateRange,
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
import { ApiClientError, requestFreshData } from "@/lib/api-client";
import type { CalendarEventSummary } from "@/lib/intervals/types";
import type { ProviderStatus } from "@/lib/providers";
import {
  buildComplianceMap,
  hideCompletedEvents,
  isManageableEvent,
  shiftEventToDay,
  type EventCompliance,
} from "@/lib/planning";
import type { CalendarView as CalendarViewMode } from "@/lib/prefs";
import { orderSportGroups, type SportGroupId } from "@/lib/sports";
import { cn } from "@/lib/utils";

// Opening the site shows the current date. Reset the saved anchor to today once
// per page load, while keeping the saved view and screen mode.
let resetAnchorOnLoad = false;

const VIEW_OPTIONS: readonly SegmentedOption<CalendarViewMode>[] = [
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
  { value: "agenda", label: "Agenda" },
];

// Stable empty list so memoized calendar props do not change every render.
const NO_COACH_EVENTS: CalendarEventSummary[] = [];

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
      className="flex h-full min-h-0 flex-col"
    >
      <span className="sr-only">Loading your calendar...</span>
      <div
        aria-hidden="true"
        className="flex min-h-0 flex-1 flex-col overflow-hidden bg-surface"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline px-3 py-2 sm:px-4">
          <div className="flex gap-2">
            <Skeleton className="h-8 w-16" rounded="md" />
            <Skeleton className="h-8 w-36" rounded="md" />
            <Skeleton className="h-8 w-16" rounded="md" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-8 w-36" rounded="md" />
            <Skeleton className="h-8 w-24" rounded="md" />
          </div>
        </div>
        <div className="flex min-h-0 flex-1 flex-col p-2 sm:p-3">
          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: 7 }, (_, index) => (
              <Skeleton key={index} className="h-6" rounded="md" />
            ))}
          </div>
          <div className="mt-2 grid min-h-0 flex-1 grid-cols-7 gap-1.5">
            {Array.from({ length: 35 }, (_, index) => (
              <Skeleton key={index} className="min-h-16" rounded="lg" />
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
      className="min-h-0 flex-1 overflow-hidden p-4 sm:p-5"
    >
      <span className="sr-only">Loading sessions and plans...</span>
      <div aria-hidden="true" className="flex h-full flex-col">
        {view === "week" ? (
          <>
            <div className="grid grid-cols-7 border-b border-outline pb-2">
              {Array.from({ length: 7 }, (_, index) => (
                <Skeleton key={index} className="mx-2 h-5" rounded="md" />
              ))}
            </div>
            <div className="grid min-h-0 flex-1 grid-cols-7 pt-2">
              {Array.from({ length: 7 }, (_, index) => (
                <div
                  key={index}
                  className="border-r border-outline p-1.5 last:border-r-0"
                >
                  <Skeleton className="h-16 w-full" rounded="lg" />
                </div>
              ))}
            </div>
          </>
        ) : view === "month" ? (
          <>
            <div className="grid grid-cols-7 border-b border-outline pb-2">
              {Array.from({ length: 7 }, (_, index) => (
                <Skeleton key={index} className="mx-auto h-4 w-8" rounded="md" />
              ))}
            </div>
            <div className="mt-2 grid min-h-0 flex-1 grid-cols-7 gap-1.5">
              {Array.from({ length: 35 }, (_, index) => (
                <Skeleton key={index} className="min-h-16" rounded="lg" />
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

export function CalendarView({
  providers,
  initialUploadOpen = false,
  coachEnabled = false,
}: {
  providers: ProviderStatus;
  initialUploadOpen?: boolean;
  /** True for signed-in zone2 accounts: also load planned activities from coaches. */
  coachEnabled?: boolean;
}) {
  const todayKey = useTodayKey();
  const intervalsConnected = providers.intervals;
  const { preferences } = usePreferences();
  const unitSystem = useUnitSystem();
  const queryClient = useQueryClient();

  // The saved month, day, and view stay the same when you come back to the
  // calendar or switch between week, month, and agenda. Missing values fall
  // back to today and the default calendar view setting.
  const { state: savedCalendarState, setState: setCalendarState } =
    useCalendarState();
  const { calendar: importedCalendar } = useImportedCalendar();

  useEffect(() => {
    if (resetAnchorOnLoad || !todayKey) return;
    resetAnchorOnLoad = true;
    if (
      savedCalendarState.anchor !== null &&
      savedCalendarState.anchor !== todayKey
    ) {
      setCalendarState({ anchor: todayKey });
    }
  }, [savedCalendarState.anchor, setCalendarState, todayKey]);

  const view = savedCalendarState.view ?? preferences.defaultCalendarView;
  const anchorKey = savedCalendarState.anchor ?? todayKey;
  const screenMode = savedCalendarState.screenMode;
  const [selectedSports, setSelectedSports] = useState<Set<SportGroupId>>(
    () => new Set(),
  );
  const [selectedDay, setSelectedDay] = useState<DateKey | null>(null);
  const [editor, setEditor] = useState<EventEditorTarget | null>(null);
  const [uploadOpen, setUploadOpen] = useState(
    initialUploadOpen && providers.intervals,
  );
  const [searchOpen, setSearchOpen] = useState(false);
  const [mapOlderFrom, setMapOlderFrom] = useState<DateKey | null>(null);
  const [mapAll, setMapAll] = useState(false);
  const topBarSlot = useTopBarSlot();
  const topBarLeadingSlot = useTopBarLeadingSlot();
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
  const showActivities = preferences.calendarShowActivities;
  const showPlanned = preferences.calendarShowPlanned;
  const showNotes = preferences.calendarShowNotes;
  const showMetrics = preferences.calendarShowMetrics;
  const inverted = preferences.calendarInverted;

  const calendarWindow = useMemo(
    () => (anchorKey ? getViewWindow(view, anchorKey, weekStartsOn) : null),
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
  } = useCalendarData(range, intervalsConnected);
  // Account-only athletes still get a calendar: read-only planned activities
  // from accepted coaches show here with the coach name.
  const { data: coachCalendarEvents } = useCoachCalendarEvents(
    range,
    coachEnabled,
  );

  // Day cards combine intervals wellness with Garmin daily totals (steps,
  // floors, burned calories) when Garmin is connected. The visible range, not
  // the fetch buffer, is enough for the cards.
  const garminRange = useMemo<DateRange | null>(() => {
    if (!providers.garmin || !calendarWindow) return null;
    // Future days have no Garmin data and stay hidden on the calendar, so the
    // request stops at today.
    const to =
      todayKey && calendarWindow.visibleEnd > todayKey
        ? todayKey
        : calendarWindow.visibleEnd;
    if (calendarWindow.visibleStart > to) return null;
    return { from: calendarWindow.visibleStart, to };
  }, [calendarWindow, providers.garmin, todayKey]);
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
    if (
      !intervalsConnected ||
      !data ||
      isPlaceholderData ||
      !anchorKey ||
      !calendarWindow
    ) {
      return;
    }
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
    intervalsConnected,
    isPlaceholderData,
    queryClient,
    view,
    weekStartsOn,
  ]);

  // Placeholder data from the previous period is only shown when that fetch
  // window already covers every visible day (for example the next week, which
  // sat in the one-week buffer). Otherwise show a skeleton until fresh data
  // arrives.
  const covered = intervalsConnected
    ? Boolean(
        range &&
          calendarWindow &&
          data &&
          data.range.from <= calendarWindow.visibleStart &&
          data.range.to >= calendarWindow.visibleEnd,
      )
    : Boolean(range && calendarWindow);

  const activities = useMemo(() => data?.activities ?? [], [data]);
  const importedEvents = useMemo(
    () => importedCalendar?.events.map(toImportedCalendarEvent) ?? [],
    [importedCalendar],
  );
  const coachEvents = coachCalendarEvents ?? NO_COACH_EVENTS;
  const allEvents = useMemo(
    () => [...(data?.events ?? []), ...coachEvents, ...importedEvents],
    [data, coachEvents, importedEvents],
  );

  useEffect(() => {
    if (!preferences.offlineSnapshot || !todayKey || !data || !covered) return;
    void saveCalendarOfflineSnapshot({
      today: todayKey,
      activities,
      events: allEvents,
      unitSystem,
    });
  }, [
    activities,
    allEvents,
    covered,
    data,
    preferences.offlineSnapshot,
    todayKey,
    unitSystem,
  ]);

  const complianceByEvent = useMemo(() => {
    if (!todayKey) return new Map<string, EventCompliance>();
    return buildComplianceMap(allEvents, activities, todayKey);
  }, [activities, allEvents, todayKey]);

  // Done planned workouts leave the calendar. The completed activity shows
  // in their place, so the plan only lists work that is still open.
  const events = useMemo(
    () => hideCompletedEvents(allEvents, complianceByEvent),
    [allEvents, complianceByEvent],
  );

  // Display preferences hide kinds of entries without changing compliance:
  // completed workouts still count as done even when activities are hidden.
  const displayEvents = useMemo(
    () =>
      events.filter((event) =>
        event.category === "NOTE" ? showNotes : showPlanned,
      ),
    [events, showNotes, showPlanned],
  );

  useEffect(() => {
    if (!notice || notice.tone !== "success") return;
    const timer = window.setTimeout(() => setNotice(null), 5_000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  // Return focus after the event editor closes. The event editor can be opened
  // from a button that unmounts with the day sheet, so fall back to the day's
  // open button (or the toolbar Add event button) when the trigger is gone.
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
    () =>
      showActivities
        ? filterActivitiesBySports(activities, selectedSports)
        : [],
    [activities, selectedSports, showActivities],
  );
  const visibleEvents = useMemo(
    () => filterEventsBySports(displayEvents, selectedSports),
    [displayEvents, selectedSports],
  );
  const displayMetricsByDate = useMemo(
    () =>
      showMetrics
        ? withoutFutureDayMetrics(metricsByDate, todayKey)
        : new Map<DateKey, DayMetrics>(),
    [metricsByDate, showMetrics, todayKey],
  );

  const allRange = useMemo<DateRange | null>(() => {
    if (
      !intervalsConnected ||
      screenMode !== "map" ||
      !showActivities ||
      !mapAll ||
      !calendarWindow
    ) {
      return null;
    }
    return {
      from: allHeatmapStart(calendarWindow.visibleEnd),
      to: calendarWindow.visibleEnd,
    };
  }, [calendarWindow, intervalsConnected, mapAll, screenMode, showActivities]);

  const olderRange = useMemo<DateRange | null>(() => {
    if (
      !intervalsConnected ||
      screenMode !== "map" ||
      !showActivities ||
      mapAll ||
      !mapOlderFrom ||
      !calendarWindow ||
      mapOlderFrom >= calendarWindow.visibleStart
    ) {
      return null;
    }
    return { from: mapOlderFrom, to: calendarWindow.visibleEnd };
  }, [
    calendarWindow,
    intervalsConnected,
    mapAll,
    mapOlderFrom,
    screenMode,
    showActivities,
  ]);

  const extendedMapRange = allRange ?? olderRange;

  const {
    data: olderActivities,
    isFetching: olderFetching,
    isError: olderIsError,
  } = useHeatmapActivities(extendedMapRange);

  const mapSourceActivities =
    extendedMapRange && olderActivities ? olderActivities : activities;
  const mapRangeStart = allRange
    ? allRange.from
    : olderRange
      ? olderRange.from
      : (calendarWindow?.visibleStart ?? null);
  const mapFilteredSource = useMemo(
    () =>
      showActivities
        ? filterActivitiesBySports(mapSourceActivities, selectedSports)
        : [],
    [mapSourceActivities, selectedSports, showActivities],
  );
  const mapActivities = useMemo(() => {
    if (!calendarWindow || !showActivities) return [];
    if (allRange) {
      return selectAllHeatmapActivities(
        mapFilteredSource,
        allRange.from,
        calendarWindow.visibleEnd,
      );
    }
    if (olderRange) {
      return selectHeatmapActivitiesWithOlder(
        mapFilteredSource,
        calendarWindow.visibleStart,
        calendarWindow.visibleEnd,
        olderRange.from,
      );
    }
    return selectHeatmapActivities(
      mapFilteredSource,
      calendarWindow.visibleStart,
      calendarWindow.visibleEnd,
    );
  }, [
    allRange,
    calendarWindow,
    mapFilteredSource,
    olderRange,
    showActivities,
  ]);
  const mapCandidateCount = useMemo(() => {
    if (!calendarWindow || !showActivities) return 0;
    const start = allRange
      ? allRange.from
      : olderRange
        ? olderRange.from
        : calendarWindow.visibleStart;
    return countHeatmapCandidates(
      mapFilteredSource,
      start,
      calendarWindow.visibleEnd,
    );
  }, [allRange, calendarWindow, mapFilteredSource, olderRange, showActivities]);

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
        covered && showActivities ? activities : [],
        covered ? displayEvents : [],
      ),
    );
    for (const group of selectedSports) found.add(group);
    return orderSportGroups(found);
  }, [
    activities,
    covered,
    displayEvents,
    selectedSports,
    showActivities,
  ]);

  const periodTitle =
    anchorKey && calendarWindow
      ? formatCalendarTitle(view, anchorKey, weekStartsOn)
      : "";
  const mapPeriodLabel = mapAll
    ? "All activities"
    : olderRange && calendarWindow
      ? formatDateRange(olderRange.from, calendarWindow.visibleEnd)
      : periodTitle;
  const mapDownloadName = calendarWindow
    ? mapAll
      ? `zone2-map-all-${calendarWindow.visibleEnd}.png`
      : `zone2-map-${
          olderRange ? olderRange.from : calendarWindow.visibleStart
        }-to-${calendarWindow.visibleEnd}.png`
    : "zone2-map.png";
  const periodUnit = view === "week" ? "week" : "month";
  const periodControls = [
    { direction: -1 as const, label: `Previous ${periodUnit}`, Icon: ChevronLeft },
    { direction: 1 as const, label: `Next ${periodUnit}`, Icon: ChevronRight },
  ];
  const orderedPeriodControls = inverted
    ? [...periodControls].reverse()
    : periodControls;
  const todayInView = Boolean(
    todayKey &&
      calendarWindow &&
      todayKey >= calendarWindow.visibleStart &&
      todayKey <= calendarWindow.visibleEnd,
  );
  const hasSportFilters = selectedSports.size > 0;

  const showBodyError = intervalsConnected && isError && !covered;
  const showBodySkeleton =
    !showBodyError &&
    (!covered || (intervalsConnected && (isPending || !data)));

  function resetMapRange() {
    setMapAll(false);
    setMapOlderFrom(null);
  }

  function changeView(next: CalendarViewMode) {
    setCalendarState({ view: next });
    resetMapRange();
  }

  function changeScreenMode(next: CalendarScreenMode) {
    setCalendarState({ screenMode: next });
    if (next === "map") setSelectedDay(null);
  }

  function shiftPeriod(direction: -1 | 1) {
    if (!anchorKey) return;
    resetMapRange();
    const next = shiftCalendarAnchor(view, anchorKey, direction);
    if (next < MIN_DATE_KEY) setCalendarState({ anchor: MIN_DATE_KEY });
    else if (next > MAX_DATE_KEY) setCalendarState({ anchor: MAX_DATE_KEY });
    else setCalendarState({ anchor: next });
  }

  function goToToday() {
    resetMapRange();
    if (todayKey) setCalendarState({ anchor: todayKey });
  }

  function handlePickDate(value: string) {
    if (!isValidDateKey(value)) return;
    resetMapRange();
    if (value < MIN_DATE_KEY) setCalendarState({ anchor: MIN_DATE_KEY });
    else if (value > MAX_DATE_KEY) setCalendarState({ anchor: MAX_DATE_KEY });
    else setCalendarState({ anchor: value });
  }

  function clearSports() {
    setSelectedSports(new Set());
  }

  function openWeek(weekStart: DateKey) {
    resetMapRange();
    setCalendarState({ anchor: weekStart, view: "week" });
  }

  function handleRefresh() {
    requestFreshData();
    void queryClient.invalidateQueries({ queryKey: ["calendar"] });
    void queryClient.invalidateQueries({ queryKey: ["coach", "calendar"] });
    void queryClient.invalidateQueries({ queryKey: ["garmin", "calendar"] });
    void queryClient.invalidateQueries({ queryKey: ["heatmap", "activities"] });
    void queryClient.invalidateQueries({ queryKey: ["wellness"] });
  }

  function handleLoadOlder() {
    if (!calendarWindow) return;
    setMapAll(false);
    const base =
      mapOlderFrom && mapOlderFrom < calendarWindow.visibleStart
        ? mapOlderFrom
        : calendarWindow.visibleStart;
    setMapOlderFrom(olderHeatmapStart(base));
  }

  function handleLoadAll() {
    setMapOlderFrom(null);
    setMapAll(true);
  }

  function handleShowPeriod() {
    resetMapRange();
  }

  function handleUploadDone(message: string) {
    setUploadOpen(false);
    showNotice("success", message);
    void queryClient.invalidateQueries({ queryKey: ["calendar"] });
    void queryClient.invalidateQueries({ queryKey: ["heatmap", "activities"] });
    void queryClient.invalidateQueries({ queryKey: ["strava"] });
  }

  function handleSelectSearchDay(day: DateKey) {
    setSearchOpen(false);
    setCalendarState({ anchor: day });
    setSelectedDay(day);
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
          showNotice("error", `Could not move "${dragged.name}".${reason}`);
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
      const forward = dx < 0;
      shiftPeriod(inverted ? (forward ? -1 : 1) : forward ? 1 : -1);
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      {notice ? (
        <div className="pointer-events-none fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] left-3 right-3 z-50 flex sm:left-1/2 sm:right-auto sm:w-full sm:max-w-md sm:-translate-x-1/2 md:bottom-5 md:left-auto md:right-5 md:max-w-sm md:translate-x-0">
          <div
            role={notice.tone === "error" ? "alert" : "status"}
            className={cn(
              "toast-enter pointer-events-auto flex w-full items-start justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-sm shadow-panel backdrop-blur-md",
              notice.tone === "error"
                ? "border-[color-mix(in_oklab,var(--error)_30%,transparent)] bg-[color-mix(in_oklab,var(--error-surface)_88%,transparent)] text-on-error-surface"
                : "border-[color-mix(in_oklab,var(--data)_30%,transparent)] bg-[color-mix(in_oklab,var(--surface)_86%,transparent)] text-on-surface",
            )}
          >
            <span className="min-w-0 break-words pt-1">{notice.message}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Dismiss message"
              className="grid size-8 shrink-0 place-items-center rounded-lg transition-colors hover:bg-surface-muted/70"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </div>
        </div>
      ) : null}

      {topBarLeadingSlot && todayKey && anchorKey && calendarWindow
        ? createPortal(
            <CalendarModeSwitcher
              screenMode={screenMode}
              onScreenModeChange={changeScreenMode}
            />,
            topBarLeadingSlot,
          )
        : null}

      {topBarSlot && todayKey && anchorKey && calendarWindow
        ? createPortal(
            <CalendarTopBar
              onUpload={() => setUploadOpen(true)}
              onSearch={() => setSearchOpen(true)}
              onRefresh={handleRefresh}
              onAddEvent={() => openCreateEditor(anchorKey)}
              refreshing={isFetching || olderFetching}
              addDisabled={!anchorKey}
              addEventButtonRef={addEventButtonRef}
              showUpload={intervalsConnected}
              showAddEvent={intervalsConnected}
            />,
            topBarSlot,
          )
        : null}

      {!todayKey || !anchorKey || !calendarWindow ? (
        <CalendarSkeleton />
      ) : (
        <>
          <section
            aria-label="Training calendar"
            className="flex min-h-0 flex-1 flex-col overflow-hidden bg-surface"
          >
            <div className="border-b border-outline">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2.5 px-3 py-3 md:flex md:flex-wrap md:gap-2 md:px-4 md:py-2">
                <div className="col-span-2 flex min-w-0 items-center gap-1 md:order-1 md:col-span-1 md:flex-none">
                  {orderedPeriodControls.map(({ direction, label, Icon }) => (
                    <button
                      key={direction}
                      type="button"
                      onClick={() => shiftPeriod(direction)}
                      aria-label={label}
                      className="grid size-9 shrink-0 place-items-center rounded-lg text-muted transition-[background-color,color,transform] duration-150 hover:bg-surface-muted hover:text-on-surface active:scale-95 md:size-8"
                    >
                      <Icon aria-hidden="true" className="size-4" />
                    </button>
                  ))}
                  <h2 aria-live="polite" className="sr-only">
                    {periodTitle}
                  </h2>
                  <label className="relative inline-flex min-w-0 flex-1 items-center md:ml-1 md:flex-none">
                    <span className="sr-only">Jump to date</span>
                    <CalendarDays
                      aria-hidden="true"
                      className="pointer-events-none absolute left-2.5 size-4 text-muted md:size-3.5"
                    />
                    <input
                      type="date"
                      aria-label="Jump to date"
                      value={anchorKey}
                      min={MIN_DATE_KEY}
                      max={MAX_DATE_KEY}
                      onChange={(event) => handlePickDate(event.target.value)}
                      className="tnum h-9 w-full min-w-0 rounded-lg border border-outline bg-transparent pl-8 pr-2 text-base font-medium text-on-surface transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary md:h-8 md:w-[10.5rem] md:text-xs"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={goToToday}
                    disabled={todayInView}
                    className={cn(
                      "inline-flex h-9 shrink-0 items-center justify-center rounded-lg border border-outline-strong bg-surface px-3 text-[13px] font-medium text-on-surface transition-[background-color,transform] duration-150 hover:bg-surface-muted active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40 md:h-8 md:text-xs",
                      todayInView && "hidden md:inline-flex",
                    )}
                  >
                    Today
                  </button>
                  <span role="status" className="sr-only">
                    {isFetching && !isPending ? "Updating calendar" : ""}
                  </span>
                </div>

                <div className="flex items-center gap-2 md:order-3 md:ml-auto">
                  {preferences.progressEnabled ? (
                    <span className="hidden sm:inline-flex">
                      <ProgressWeekPill providers={providers} />
                    </span>
                  ) : null}
                  {screenMode === "calendar" ? (
                    <SegmentedControl
                      name="calendarView"
                      value={view}
                      options={VIEW_OPTIONS}
                      onChange={changeView}
                      size="md"
                    />
                  ) : (
                    <p className="tnum text-[13px] font-medium text-muted md:text-xs">
                      {mapPeriodLabel}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-end gap-1 md:order-2 md:ml-1">
                  {sportGroups.length > 0 ? (
                    <SportDropdown
                      groups={sportGroups}
                      selected={selectedSports}
                      onChange={setSelectedSports}
                    />
                  ) : null}
                  <CalendarMoreMenu
                    onUpload={() => setUploadOpen(true)}
                    onSearch={() => setSearchOpen(true)}
                    onRefresh={handleRefresh}
                    refreshing={isFetching || olderFetching}
                    showUpload={intervalsConnected}
                  />
                </div>
              </div>
            </div>

            {isError && data && covered ? (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 border-b border-outline bg-error-container/60 px-4 py-2.5 text-sm text-on-error-container sm:px-5"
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

            {screenMode === "map" ? (
              showBodyError ? (
                <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
                  <DataError
                    title="Could not load your activities for the map"
                    error={error}
                    onRetry={() => void refetch()}
                    isRetrying={isFetching}
                  />
                </div>
              ) : showBodySkeleton ? (
                <div
                  aria-busy="true"
                  aria-label="Loading activity map"
                  className="min-h-0 flex-1 p-3 sm:p-4"
                >
                  <span className="sr-only">Loading map data...</span>
                  <Skeleton
                    className="h-[420px] w-full sm:h-[520px]"
                    rounded="2xl"
                  />
                </div>
              ) : (
                <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
                  {showActivities ? (
                    <ActivityHeatmap
                      key={mapAll ? "all" : "period"}
                      activities={mapActivities}
                      totalCandidates={mapCandidateCount}
                      unitSystem={unitSystem}
                      periodLabel={mapPeriodLabel}
                      onLoadOlder={handleLoadOlder}
                      loadingOlder={olderFetching && olderRange !== null}
                      onLoadAll={handleLoadAll}
                      loadingAll={olderFetching && allRange !== null}
                      allLoaded={mapAll}
                      onShowPeriod={
                        mapAll || mapOlderFrom !== null
                          ? handleShowPeriod
                          : undefined
                      }
                      olderError={olderIsError}
                      canLoadOlder={
                        !mapAll &&
                        Boolean(
                          mapRangeStart && mapRangeStart > MIN_DATE_KEY,
                        )
                      }
                      canLoadAll={!mapAll}
                      downloadFilename={mapDownloadName}
                    />
                  ) : (
                    <div className="rounded-2xl border border-dashed border-outline bg-surface-muted/50 p-4">
                      <EmptyPanel
                        pose="stretch"
                        icon={MapIcon}
                        title="Activities are hidden"
                        body="Turn activities on in Settings → Calendar display to see your routes and heatmap."
                      >
                        <Link
                          href="/settings"
                          className={buttonClassName({
                            variant: "outline",
                            size: "sm",
                          })}
                        >
                          Open settings
                        </Link>
                      </EmptyPanel>
                    </div>
                  )}
                </div>
              )
            ) : showBodyError ? (
              <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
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
                  className={cn(
                    "flex min-h-0 flex-1 flex-col",
                    view === "week" && "touch-pan-y",
                  )}
                >
                  {view === "week" ? (
                    <WeekView
                      anchorKey={anchorKey}
                      todayKey={todayKey}
                      weekStartsOn={weekStartsOn}
                      activitiesByDate={activitiesByDate}
                      eventsByDate={eventsByDate}
                      metricsByDate={displayMetricsByDate}
                      complianceByEvent={complianceByEvent}
                      unitSystem={unitSystem}
                      onSelectDay={handleSelectDay}
                      hasSportFilters={hasSportFilters}
                      inverted={inverted}
                    />
                  ) : view === "month" ? (
                    <MonthView
                      anchorKey={anchorKey}
                      todayKey={todayKey}
                      weekStartsOn={weekStartsOn}
                      activitiesByDate={activitiesByDate}
                      eventsByDate={eventsByDate}
                      metricsByDate={displayMetricsByDate}
                      complianceByEvent={complianceByEvent}
                      unitSystem={unitSystem}
                      onSelectDay={handleSelectDay}
                      onClearFilters={clearSports}
                      hasSportFilters={hasSportFilters}
                      inverted={inverted}
                    />
                  ) : (
                    <AgendaView
                      anchorKey={anchorKey}
                      todayKey={todayKey}
                      calendarWindow={calendarWindow}
                      activitiesByDate={activitiesByDate}
                      eventsByDate={eventsByDate}
                      metricsByDate={displayMetricsByDate}
                      visibleActivities={visibleActivities}
                      visibleEvents={visibleEvents}
                      complianceByEvent={complianceByEvent}
                      unitSystem={unitSystem}
                      onSelectDay={handleSelectDay}
                      onOpenWeek={openWeek}
                      onClearFilters={clearSports}
                      onToday={goToToday}
                      hasSportFilters={hasSportFilters}
                      inverted={inverted}
                    />
                  )}
                </div>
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
              metrics={displayMetricsByDate.get(selectedDay) ?? null}
              showWellness={showMetrics && intervalsConnected}
              complianceByEvent={complianceByEvent}
              onClose={() => setSelectedDay(null)}
              onEditEvent={intervalsConnected ? openEditEditor : undefined}
              onAddEvent={
                intervalsConnected
                  ? (date) => {
                      if (isValidDateKey(date)) openCreateEditor(date);
                    }
                  : undefined
              }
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

          {uploadOpen && intervalsConnected ? (
            <ActivityUploadDialog
              defaultDate={anchorKey}
              stravaConnected={Boolean(providers.strava)}
              intervalsConnected={Boolean(providers.intervals)}
              onClose={() => setUploadOpen(false)}
              onDone={handleUploadDone}
            />
          ) : null}

          {searchOpen ? (
            <CalendarSearchDialog
              activities={visibleActivities}
              events={visibleEvents}
              onClose={() => setSearchOpen(false)}
              onSelectDay={handleSelectSearchDay}
            />
          ) : null}
        </>
      )}
    </div>
  );
}
