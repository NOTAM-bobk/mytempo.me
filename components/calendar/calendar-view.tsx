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
import { LoaderCircle, RefreshCw, X } from "lucide-react";
import { DataError } from "@/components/app/data-error";
import { ActivityUploadDialog } from "@/components/calendar/activity-upload-dialog";
import { AgendaView } from "@/components/calendar/agenda-view";
import { CalendarSearchDialog } from "@/components/calendar/calendar-search-dialog";
import type { CalendarSources } from "@/components/calendar/calendar-display-menu";
import { CalendarToolbar } from "@/components/calendar/calendar-toolbar";
import { EventDragPreview } from "@/components/calendar/calendar-dnd";
import { DaySheet } from "@/components/calendar/day-sheet";
import {
  EventEditor,
  type EventEditorTarget,
} from "@/components/calendar/event-editor";
import { EventTypePicker } from "@/components/calendar/event-type-picker";
import {
  GoogleTaskDialog,
  type GoogleTaskDialogResult,
} from "@/components/calendar/google-task-dialog";
import { MonthView } from "@/components/calendar/month-view";
import { WeekView } from "@/components/calendar/week-view";
import { ProgressWeekPill } from "@/components/progress/progress-week-pill";
import { usePreferences } from "@/components/providers/preferences-provider";
import { useCalendarState } from "@/hooks/use-calendar-state";
import {
  useGoogleCalendarEvents,
  useGoogleCalendarList,
  useGoogleCalendarSync,
  useGoogleTasks,
} from "@/hooks/use-google-calendar";
import { useImportedCalendar } from "@/hooks/use-imported-calendar";
import { useTodoistTasks } from "@/hooks/use-todoist-tasks";
import { toImportedCalendarEvent } from "@/lib/calendar-import";
import { saveCalendarOfflineSnapshot } from "@/lib/offline-snapshot";
import { Skeleton } from "@/components/ui/skeleton";
import {
  calendarDataQueryKey,
  fetchCalendarData,
  useCalendarData,
  useCalendarGarminDays,
  withoutFutureDayMetrics,
} from "@/hooks/use-calendar-data";
import { useCoachCalendarEvents } from "@/hooks/use-coach";
import { useCoachActivityShare } from "@/hooks/use-coach-activity-share";
import { useEventMutations } from "@/hooks/use-planning";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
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
  formatMonthYear,
} from "@/lib/calendar-format";
import {
  isValidDateKey,
  MAX_DATE_KEY,
  MIN_DATE_KEY,
  type DateKey,
} from "@/lib/date-keys";
import {
  GOOGLE_CALENDAR_EVENT_CATEGORY,
  GOOGLE_TASK_EVENT_CATEGORY,
  TODOIST_EVENT_CATEGORY,
} from "@/lib/external-calendar";
import { GOOGLE_PRIMARY_CALENDAR_ID } from "@/lib/google/shared";
import { formatGoogleSyncResult } from "@/lib/google/sync-state";
import {
  parseGoogleTaskEventId,
  type GoogleTask,
} from "@/lib/google/tasks";
import {
  mergeDayMetrics,
  metricsFromGarmin,
  metricsFromWellness,
  type DayMetrics,
} from "@/lib/day-metrics";
import { ApiClientError, apiJson, requestFreshData } from "@/lib/api-client";
import type { CalendarEventSummary } from "@/lib/intervals/types";
import type { ProviderStatus } from "@/lib/providers";
import {
  buildComplianceMap,
  hideCompletedEvents,
  isManageableEvent,
  shiftEventToDay,
  type EventCompliance,
  type PlannedEventCategory,
} from "@/lib/planning";
import type { CalendarView as CalendarViewMode } from "@/lib/prefs";
import { orderSportGroups, type SportGroupId } from "@/lib/sports";
import { cn } from "@/lib/utils";

// Opening the site shows the current date. Reset the saved anchor to today once
// per page load, while keeping the saved view.
let resetAnchorOnLoad = false;

// Stable empty list so memoized calendar props do not change every render.
const NO_COACH_EVENTS: CalendarEventSummary[] = [];
const NO_TODOIST_EVENTS: CalendarEventSummary[] = [];
const NO_GOOGLE_TASK_EVENTS: CalendarEventSummary[] = [];
const NO_GOOGLE_CALENDAR_EVENTS: CalendarEventSummary[] = [];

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
  const [selectedSports, setSelectedSports] = useState<Set<SportGroupId>>(
    () => new Set(),
  );
  const [selectedDay, setSelectedDay] = useState<DateKey | null>(null);
  const [typePickerDate, setTypePickerDate] = useState<DateKey | null>(null);
  const [editor, setEditor] = useState<EventEditorTarget | null>(null);
  const [uploadOpen, setUploadOpen] = useState(
    initialUploadOpen && providers.intervals,
  );
  const [searchOpen, setSearchOpen] = useState(false);
  const [taskDialogDate, setTaskDialogDate] = useState<DateKey | null>(null);
  const [editingTask, setEditingTask] = useState<GoogleTask | null>(null);
  const [taskCompletingId, setTaskCompletingId] = useState<string | null>(null);
  const [periodDirection, setPeriodDirection] = useState<
    "next" | "previous" | "fade"
  >("fade");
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
  // Todoist tasks with a due date show as read-only events. The person can
  // hide them in Settings without removing the connection.
  const { data: todoistEvents } = useTodoistTasks(
    range,
    providers.todoist && preferences.calendarShowTodoist,
  );
  // Google Tasks and Google Calendar events show as read-only entries. Each
  // has its own visibility toggle in Settings.
  const googleTasksEnabled =
    providers.googleTasks && preferences.calendarShowGoogleTasks;
  const googleCalendarEnabled =
    providers.googleCalendar && preferences.calendarShowGoogleCalendar;
  const { data: googleCalendarList } = useGoogleCalendarList(
    providers.googleCalendar,
  );
  const calendarSources = useMemo<CalendarSources>(
    () => ({
      googleTasks: providers.googleTasks,
      todoist: providers.todoist,
      googleCalendar: providers.googleCalendar,
      googleCalendars: googleCalendarList?.calendars ?? [],
      googleCalendarDefaultId:
        googleCalendarList?.selectedId ?? GOOGLE_PRIMARY_CALENDAR_ID,
    }),
    [
      providers.googleTasks,
      providers.todoist,
      providers.googleCalendar,
      googleCalendarList,
    ],
  );
  const {
    data: googleTaskEvents,
    isError: googleTasksFailed,
    error: googleTasksError,
    refetch: refetchGoogleTasks,
    isFetching: googleTasksFetching,
  } = useGoogleTasks(range, googleTasksEnabled);
  const {
    data: googleCalendarEvents,
    isError: googleCalendarFailed,
    error: googleCalendarError,
    refetch: refetchGoogleCalendar,
    isFetching: googleCalendarFetching,
  } = useGoogleCalendarEvents(
    range,
    googleCalendarEnabled,
    preferences.googleCalendarOverlayIds,
  );
  // Planned training is copied to Google Calendar for the visible range and
  // again after each calendar edit.
  const { syncNow: syncGoogleCalendar, error: googleSyncError } =
    useGoogleCalendarSync(range, providers.googleCalendar);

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
  // Signed-in athletes with an accepted coach share the loaded activity
  // summaries so the coach calendar can show them as completed workouts.
  useCoachActivityShare({ activities, enabled: coachEnabled });
  const importedEvents = useMemo(
    () => importedCalendar?.events.map(toImportedCalendarEvent) ?? [],
    [importedCalendar],
  );
  const coachEvents = coachCalendarEvents ?? NO_COACH_EVENTS;
  const todoistCalendarEvents = todoistEvents ?? NO_TODOIST_EVENTS;
  const googleTaskCalendarEvents = googleTaskEvents ?? NO_GOOGLE_TASK_EVENTS;
  const googleCalendarCalendarEvents =
    googleCalendarEvents ?? NO_GOOGLE_CALENDAR_EVENTS;
  const allEvents = useMemo(
    () => [
      ...(data?.events ?? []),
      ...coachEvents,
      ...importedEvents,
      ...todoistCalendarEvents,
      ...googleTaskCalendarEvents,
      ...googleCalendarCalendarEvents,
    ],
    [
      data,
      coachEvents,
      importedEvents,
      todoistCalendarEvents,
      googleTaskCalendarEvents,
      googleCalendarCalendarEvents,
    ],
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
      events.filter((event) => {
        if (event.category === "NOTE") return showNotes;
        if (event.category === GOOGLE_TASK_EVENT_CATEGORY) {
          return preferences.calendarShowGoogleTasks;
        }
        if (event.category === TODOIST_EVENT_CATEGORY) {
          return preferences.calendarShowTodoist;
        }
        if (event.category === GOOGLE_CALENDAR_EVENT_CATEGORY) {
          return preferences.calendarShowGoogleCalendar;
        }
        return showPlanned;
      }),
    [
      events,
      preferences.calendarShowGoogleCalendar,
      preferences.calendarShowGoogleTasks,
      preferences.calendarShowTodoist,
      showNotes,
      showPlanned,
    ],
  );

  useEffect(() => {
    if (!notice || notice.tone !== "success") return;
    const timer = window.setTimeout(() => setNotice(null), 5_000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  // Return focus after the event type picker or the event editor closes. Both
  // can be opened from a button that unmounts with the day sheet, so fall back
  // to the day's open button (or the toolbar Add event button) when the
  // trigger is gone.
  useEffect(() => {
    if (
      editor !== null ||
      typePickerDate !== null ||
      !pendingEditorFocusRef.current
    ) {
      return;
    }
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
    const visibleAdd = Array.from(
      document.querySelectorAll<HTMLElement>("[data-calendar-add]"),
    ).find((element) => element.getClientRects().length > 0);
    (visibleAdd ?? addEventButtonRef.current)?.focus();
  }, [editor, typePickerDate]);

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
  const hasSportFilters = selectedSports.size > 0;

  const showBodyError = intervalsConnected && isError && !covered;
  const showBodySkeleton =
    !showBodyError &&
    (!covered || (intervalsConnected && (isPending || !data)));
  const googleIssueParts: string[] = [];
  if (googleTasksEnabled && googleTasksFailed) {
    googleIssueParts.push(
      googleTasksError?.message ?? "Could not load Google Tasks.",
    );
  }
  if (googleCalendarEnabled && googleCalendarFailed) {
    googleIssueParts.push(
      googleCalendarError?.message ?? "Could not load Google Calendar events.",
    );
  }
  if (providers.googleCalendar && googleSyncError) {
    googleIssueParts.push(googleSyncError);
  }
  const googleIssue = googleIssueParts.join(" ");
  const googleRetrying = googleTasksFetching || googleCalendarFetching;

  function handleRetryGoogle() {
    if (googleTasksEnabled && googleTasksFailed) void refetchGoogleTasks();
    if (googleCalendarEnabled && googleCalendarFailed) {
      void refetchGoogleCalendar();
    }
    if (providers.googleCalendar && googleSyncError) {
      void syncGoogleCalendar();
    }
  }

  function changeView(next: CalendarViewMode) {
    if (next !== view) setPeriodDirection("fade");
    setCalendarState({ view: next });
  }

  function moveToAnchor(next: DateKey) {
    if (anchorKey) {
      setPeriodDirection(
        next === anchorKey ? "fade" : next > anchorKey ? "next" : "previous",
      );
    }
    if (next < MIN_DATE_KEY) setCalendarState({ anchor: MIN_DATE_KEY });
    else if (next > MAX_DATE_KEY) setCalendarState({ anchor: MAX_DATE_KEY });
    else setCalendarState({ anchor: next });
  }

  function shiftPeriod(direction: -1 | 1) {
    if (!anchorKey) return;
    setPeriodDirection(direction === 1 ? "next" : "previous");
    moveToAnchor(shiftCalendarAnchor(view, anchorKey, direction));
  }

  function goToToday() {
    if (todayKey) moveToAnchor(todayKey);
  }

  function handlePickMonth(year: number, monthIndex: number) {
    const month = String(monthIndex + 1).padStart(2, "0");
    const monthPrefix = `${String(year).padStart(4, "0")}-${month}`;
    // A month pick keeps today when it is in that month. Other months open on
    // their first day, which is also the first week in week view.
    const next =
      todayKey && todayKey.startsWith(`${monthPrefix}-`)
        ? todayKey
        : `${monthPrefix}-01`;
    moveToAnchor(next);
  }

  function clearSports() {
    setSelectedSports(new Set());
  }

  function openWeek(weekStart: DateKey) {
    setPeriodDirection("fade");
    setCalendarState({ anchor: weekStart, view: "week" });
  }

  function handleRefresh() {
    requestFreshData();
    const syncResult = syncGoogleCalendar().then((result) => {
      if (result) {
        showNotice(
          "success",
          `Google Calendar sync finished. ${formatGoogleSyncResult(result)}`,
        );
      }
      return result;
    });
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: ["calendar"] }),
      queryClient.invalidateQueries({ queryKey: ["coach", "calendar"] }),
      queryClient.invalidateQueries({ queryKey: ["garmin", "calendar"] }),
      queryClient.invalidateQueries({ queryKey: ["todoist"] }),
      queryClient.invalidateQueries({ queryKey: ["google-tasks"] }),
      queryClient.invalidateQueries({ queryKey: ["google-calendar"] }),
      queryClient.invalidateQueries({ queryKey: ["wellness"] }),
      syncResult,
    ]);
  }

  function handleTaskChanged({ task, action }: GoogleTaskDialogResult) {
    setTaskDialogDate(null);
    setEditingTask(null);
    void queryClient.invalidateQueries({ queryKey: ["google-tasks"] });
    if (action === "created") {
      showNotice("success", `Added "${task.title}" to Google Tasks.`);
      if (task.dueDate && task.dueDate !== anchorKey) {
        moveToAnchor(task.dueDate);
      }
      return;
    }
    if (action === "updated") {
      showNotice("success", `Updated "${task.title}" in Google Tasks.`);
      return;
    }
    if (action === "completed") {
      showNotice("success", `Completed "${task.title}".`);
      return;
    }
    showNotice("success", `Deleted "${task.title}" from Google Tasks.`);
  }

  async function handleCompleteTask(event: CalendarEventSummary) {
    const ref = parseGoogleTaskEventId(event.id);
    if (!ref) {
      showNotice(
        "error",
        "Could not find this Google Task. Refresh and try again.",
      );
      return;
    }
    if (taskCompletingId) return;
    setTaskCompletingId(event.id);
    try {
      await apiJson<{ task: GoogleTask }>("/api/google/tasks", {
        method: "PATCH",
        body: JSON.stringify({
          taskId: ref.taskId,
          listId: ref.listId,
          completed: true,
        }),
      });
      void queryClient.invalidateQueries({ queryKey: ["google-tasks"] });
      showNotice("success", `Completed "${event.name}".`);
    } catch (error) {
      showNotice(
        "error",
        error instanceof ApiClientError
          ? error.message
          : "Could not complete the task. Try again.",
      );
    } finally {
      setTaskCompletingId(null);
    }
  }

  function handleEditTask(event: CalendarEventSummary) {
    const ref = parseGoogleTaskEventId(event.id);
    const due = event.startDateLocal?.slice(0, 10) ?? "";
    if (!ref || !isValidDateKey(due)) {
      showNotice(
        "error",
        "Could not open this Google Task. Refresh and try again.",
      );
      return;
    }
    setSelectedDay(null);
    setTaskDialogDate(null);
    setEditingTask({
      id: ref.taskId,
      listId: ref.listId,
      title: event.name,
      notes: event.description,
      dueDate: due,
      completed: false,
    });
  }

  function handleUploadDone(message: string) {
    setUploadOpen(false);
    showNotice("success", message);
    void queryClient.invalidateQueries({ queryKey: ["calendar"] });
    void queryClient.invalidateQueries({ queryKey: ["strava"] });
  }

  function handleSelectSearchDay(day: DateKey) {
    setSearchOpen(false);
    moveToAnchor(day);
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
    setTypePickerDate(date);
  }

  function handlePickEventType(category: PlannedEventCategory) {
    if (!typePickerDate) return;
    const date = typePickerDate;
    setTypePickerDate(null);
    setEditor({ mode: "create", date, category });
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
          void syncGoogleCalendar();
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
    if (event.touches.length !== 1) {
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
    if (!start) return;
    const touch = event.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) >= 56 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      // A swipe moves the period. Ignore the click it may leave behind on a day.
      suppressDayClickRef.current = true;
      window.setTimeout(() => {
        suppressDayClickRef.current = false;
      }, 300);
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

      <>
          <section
            aria-label="Training calendar"
            className="calendar-edge-blur flex min-h-0 flex-1 flex-col overflow-hidden bg-surface"
          >
            {todayKey && anchorKey && calendarWindow ? (
              <CalendarToolbar
                periodTitle={periodTitle}
                monthLabel={formatMonthYear(anchorKey)}
                anchorKey={anchorKey}
                todayKey={todayKey}
                onSelectMonth={handlePickMonth}
                onToday={goToToday}
                onShiftPeriod={shiftPeriod}
                onAddEvent={() => openCreateEditor(anchorKey)}
                addEventButtonRef={addEventButtonRef}
                showAddEvent={intervalsConnected}
                onAddTask={() => setTaskDialogDate(anchorKey ?? todayKey)}
                showAddTask={providers.googleTasks}
                onUpload={() => setUploadOpen(true)}
                showUpload={intervalsConnected}
                onSearch={() => setSearchOpen(true)}
                onSync={handleRefresh}
                syncing={isFetching}
                view={view}
                onViewChange={changeView}
                sportGroups={sportGroups}
                selectedSports={selectedSports}
                onSportsChange={setSelectedSports}
                sources={calendarSources}
              >
                {preferences.progressEnabled ? (
                  <span className="hidden sm:inline-flex">
                    <ProgressWeekPill providers={providers} />
                  </span>
                ) : null}
              </CalendarToolbar>
            ) : (
              <div
                aria-hidden="true"
                className="flex items-center gap-2 border-b border-outline px-3 py-2 md:px-4"
              >
                <Skeleton className="h-9 w-9" rounded="lg" />
                <Skeleton className="h-9 w-28" rounded="lg" />
                <div className="ml-auto flex gap-2">
                  <Skeleton className="h-9 w-36" rounded="lg" />
                  <Skeleton className="h-9 w-20" rounded="lg" />
                </div>
              </div>
            )}

            <span role="status" className="sr-only">
              {isFetching && !isPending ? "Updating calendar" : ""}
            </span>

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

            {googleIssue ? (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 border-b border-outline bg-surface-muted px-4 py-2.5 text-sm text-on-surface sm:px-5"
              >
                <span className="min-w-0 break-words">{googleIssue}</span>
                <button
                  type="button"
                  onClick={handleRetryGoogle}
                  disabled={googleRetrying}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-current/30 px-3 py-1.5 text-xs font-semibold transition-colors hover:bg-surface-container disabled:opacity-60"
                >
                  {googleRetrying ? (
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
              <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
                <DataError
                  title="Could not load your calendar"
                  error={error}
                  onRetry={() => void refetch()}
                  isRetrying={isFetching}
                />
              </div>
            ) : showBodySkeleton || !anchorKey || !todayKey || !calendarWindow ? (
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
                  className="flex min-h-0 flex-1 touch-pan-y flex-col"
                >
                  <div
                    key={`${view}:${anchorKey}`}
                    data-calendar-grid=""
                    data-direction={
                      inverted && periodDirection !== "fade"
                        ? periodDirection === "next"
                          ? "previous"
                          : "next"
                        : periodDirection
                    }
                    className="calendar-period-enter flex min-h-0 flex-1 flex-col"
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
                        onRefresh={handleRefresh}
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
                        onRefresh={handleRefresh}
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
                        onRefresh={handleRefresh}
                        onToday={goToToday}
                        hasSportFilters={hasSportFilters}
                        inverted={inverted}
                      />
                    )}
                  </div>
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
              onAddTask={
                providers.googleTasks
                  ? (date) => {
                      if (isValidDateKey(date)) {
                        setSelectedDay(null);
                        setTaskDialogDate(date);
                      }
                    }
                  : undefined
              }
              onCompleteTask={
                providers.googleTasks
                  ? (event) => void handleCompleteTask(event)
                  : undefined
              }
              onEditTask={providers.googleTasks ? handleEditTask : undefined}
              taskBusyId={taskCompletingId}
            />
          ) : null}

          {typePickerDate ? (
            <EventTypePicker
              date={typePickerDate}
              onPick={handlePickEventType}
              onClose={() => setTypePickerDate(null)}
            />
          ) : null}

          {editor ? (
            <EventEditor
              target={editor}
              unitSystem={unitSystem}
              createEvent={createEvent}
              updateEvent={updateEvent}
              deleteEvent={deleteEvent}
              syncTargets={{
                googleCalendar: providers.googleCalendar,
                intervals: intervalsConnected,
              }}
              onClose={() => setEditor(null)}
              onSaved={(_event, message) => {
                setEditor(null);
                showNotice("success", message);
                void syncGoogleCalendar();
              }}
              onDeleted={(deleted) => {
                setEditor(null);
                showNotice("success", `Deleted "${deleted.name}".`);
                void syncGoogleCalendar();
              }}
            />
          ) : null}

          {taskDialogDate || editingTask ? (
            <GoogleTaskDialog
              date={taskDialogDate ?? undefined}
              task={editingTask ?? undefined}
              onClose={() => {
                setTaskDialogDate(null);
                setEditingTask(null);
              }}
              onChanged={handleTaskChanged}
            />
          ) : null}

          {uploadOpen && intervalsConnected && anchorKey ? (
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
    </div>
  );
}
