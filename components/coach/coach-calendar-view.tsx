"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { LoaderCircle, RefreshCw, X } from "lucide-react";
import { PageHeading } from "@/components/app/page-heading";
import { CoachSetupPanel } from "@/components/coach/athletes-view";
import { CoachAgendaView } from "@/components/coach/coach-calendar-agenda-view";
import {
  CoachActivityBar,
  CoachPlanBar,
  coachActivityColor,
  coachPlanColor,
  coachSportStyle,
} from "@/components/coach/coach-calendar-chips";
import {
  COACH_ALL_ATHLETES,
  CoachCalendarToolbar,
} from "@/components/coach/coach-calendar-toolbar";
import { CoachWeekView } from "@/components/coach/coach-calendar-week-view";
import { CoachDayDialog } from "@/components/coach/coach-day-dialog";
import { usePreferences } from "@/components/providers/preferences-provider";
import { Button, buttonClassName } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { MascotBadge } from "@/components/ui/mascot";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useCoachCalendarActivities,
  useCoachCalendarPlan,
  useCoachOverview,
} from "@/hooks/use-coach";
import { useCalendarState } from "@/hooks/use-calendar-state";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import {
  getMonthGridDays,
  getViewWindow,
  shiftCalendarAnchor,
  type DateRange,
} from "@/lib/calendar";
import {
  formatCalendarTitle,
  formatDayLong,
  formatDayNumber,
  formatMonthYear,
} from "@/lib/calendar-format";
import {
  filterCoachActivitiesByAthlete,
  filterCoachEventsByAthlete,
  groupCoachActivitiesByDay,
  groupCoachEventsByDay,
  type CoachDayGroup,
} from "@/lib/coach/agenda";
import type {
  CoachAthleteOption,
  CoachCalendarActivity,
} from "@/lib/coach/types";
import {
  MAX_DATE_KEY,
  MIN_DATE_KEY,
  type DateKey,
} from "@/lib/date-keys";
import type { CalendarView as CalendarViewMode } from "@/lib/prefs";
import { cn } from "@/lib/utils";

const WEEKDAY_NAMES = [
  "Sun",
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
] as const;

const DESKTOP_VISIBLE_ITEMS = 4;
const MOBILE_VISIBLE_ITEMS = 2;

type CoachMonthItem =
  | { kind: "plan"; key: string; start: string; group: CoachDayGroup }
  | {
      kind: "activity";
      key: string;
      start: string;
      activity: CoachCalendarActivity;
    };

function coachMonthItems(
  groups: readonly CoachDayGroup[],
  activities: readonly CoachCalendarActivity[],
): CoachMonthItem[] {
  const items: CoachMonthItem[] = [
    ...groups.map((group) => ({
      kind: "plan" as const,
      key: `plan:${group.key}`,
      start: group.event.startDateLocal,
      group,
    })),
    ...activities.map((activity) => ({
      kind: "activity" as const,
      key: `activity:${activity.id}`,
      start: activity.startDateLocal,
      activity,
    })),
  ];
  return items.sort(
    (a, b) => a.start.localeCompare(b.start) || a.key.localeCompare(b.key),
  );
}

function CalendarSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading coach calendar"
      className="space-y-4"
    >
      <span className="skeleton block h-8 w-40 rounded-lg" />
      <span className="skeleton block h-10 w-full rounded-xl" />
      <span className="skeleton block h-[24rem] w-full rounded-2xl" />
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

function CoachMonthDayCell({
  day,
  inMonth,
  isWeekend,
  isToday,
  groups,
  activities,
  singleAthlete,
  unitSystem,
  onSelectDay,
}: {
  day: DateKey;
  inMonth: boolean;
  isWeekend: boolean;
  isToday: boolean;
  groups: readonly CoachDayGroup[];
  activities: readonly CoachCalendarActivity[];
  singleAthlete: boolean;
  unitSystem: ReturnType<typeof useUnitSystem>;
  onSelectDay: (day: DateKey) => void;
}) {
  const items = coachMonthItems(groups, activities);
  const groupCount = groups.length;
  const activityCount = activities.length;
  const countLabel =
    items.length === 0
      ? "no sessions"
      : `${groupCount} planned, ${activityCount} completed`;
  const open = () => onSelectDay(day);
  const shown = items.slice(0, DESKTOP_VISIBLE_ITEMS);
  const hiddenDesktop = items.length - shown.length;
  const mobileItems = items.slice(0, MOBILE_VISIBLE_ITEMS);
  const hiddenMobile = items.length - mobileItems.length;

  return (
    <section
      data-calendar-day={day}
      aria-label={formatDayLong(day)}
      className={cn(
        "relative flex min-h-16 min-w-0 flex-col rounded-[7px] border transition-colors sm:min-h-[12.5rem] sm:rounded-lg",
        inMonth
          ? isWeekend
            ? "border-outline bg-surface-muted/70"
            : "border-outline bg-surface"
          : "border-outline/60 bg-surface-muted/30",
        isToday &&
          inMonth &&
          "border-ring bg-primary/[0.06] ring-2 ring-inset ring-ring/25 sm:bg-surface-container/60 sm:ring-[3px]",
      )}
    >
      <button
        type="button"
        onClick={open}
        aria-label={`Open ${formatDayLong(day)}, ${countLabel}`}
        className="absolute inset-0 z-0 rounded-lg focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring"
      />
      <div className="pointer-events-none relative z-0 flex items-start justify-between gap-1 px-1 pt-1 sm:items-center sm:gap-1.5 sm:px-2.5 sm:pt-2.5">
        <span
          aria-hidden="true"
          className={cn(
            "tnum grid size-5 place-items-center rounded-full text-[0.68rem] leading-none sm:size-7 sm:text-[0.8rem]",
            isToday
              ? "bg-primary font-semibold text-on-primary"
              : inMonth
                ? "font-semibold text-on-surface"
                : "font-medium text-faint",
          )}
        >
          {formatDayNumber(day)}
        </span>
        {hiddenMobile > 0 ? (
          <span
            aria-hidden="true"
            className="tnum pr-0.5 pt-0.5 text-[0.56rem] font-semibold leading-none text-muted sm:hidden"
          >
            +{hiddenMobile}
          </span>
        ) : null}
        {isToday ? (
          <span
            aria-hidden="true"
            className="hidden text-[0.68rem] font-medium text-primary sm:inline"
          >
            Today
          </span>
        ) : null}
      </div>

      {items.length > 0 ? (
        <>
          <div
            aria-hidden="true"
            className={cn(
              "pointer-events-none relative z-0 mt-0.5 flex min-w-0 flex-col gap-[2px] px-[2px] pb-1 sm:hidden",
              !inMonth && "opacity-60",
            )}
          >
            {mobileItems.map((item) =>
              item.kind === "activity" ? (
                <span
                  key={item.key}
                  style={coachSportStyle(coachActivityColor(item.activity.type))}
                  className="flex min-w-0 overflow-hidden rounded-[3px] bg-[color:color-mix(in_oklab,var(--sport)_16%,var(--surface))]"
                >
                  <span className="w-[2px] shrink-0 self-stretch bg-[color:var(--sport)]" />
                  <span className="block min-w-0 flex-1 truncate px-[2px] py-[1px] text-[0.58rem] font-semibold leading-[1.15] text-on-surface">
                    {item.activity.name}
                  </span>
                </span>
              ) : (
                <span
                  key={item.key}
                  style={coachSportStyle(
                    coachPlanColor(
                      item.group.event.category,
                      item.group.event.type,
                    ),
                  )}
                  className="flex min-w-0 overflow-hidden rounded-[3px] border border-dashed border-[color:color-mix(in_oklab,var(--sport)_55%,transparent)] bg-[color:color-mix(in_oklab,var(--sport)_8%,var(--surface))]"
                >
                  <span className="w-[2px] shrink-0 self-stretch bg-[color:color-mix(in_oklab,var(--sport)_55%,transparent)]" />
                  <span className="block min-w-0 flex-1 truncate px-[2px] py-[1px] text-[0.58rem] font-medium leading-[1.15] text-on-surface">
                    {item.group.event.name}
                  </span>
                </span>
              ),
            )}
          </div>

          <div className="pointer-events-none relative z-0 mt-1 hidden min-w-0 flex-1 flex-col gap-1.5 px-2 pb-2.5 sm:flex">
            {shown.map((item) =>
              item.kind === "activity" ? (
                <div key={item.key} className="min-w-0">
                  <CoachActivityBar
                    activity={item.activity}
                    singleAthlete={singleAthlete}
                    unitSystem={unitSystem}
                  />
                </div>
              ) : (
                <div key={item.key} className="min-w-0">
                  <CoachPlanBar
                    group={item.group}
                    singleAthlete={singleAthlete}
                  />
                </div>
              ),
            )}
            {hiddenDesktop > 0 ? (
              <button
                type="button"
                onClick={open}
                aria-label={`Show all ${items.length} items on ${formatDayLong(day)}`}
                className="pointer-events-auto relative z-10 w-fit rounded-sm px-0.5 text-left text-[0.68rem] font-medium leading-tight text-muted transition-colors hover:text-on-surface"
              >
                +{hiddenDesktop} more
              </button>
            ) : null}
          </div>
        </>
      ) : null}
    </section>
  );
}

function CoachMonthView({
  anchorKey,
  todayKey,
  weekStartsOn,
  groupsByDay,
  activitiesByDay,
  singleAthlete,
  unitSystem,
  onSelectDay,
}: {
  anchorKey: DateKey;
  todayKey: DateKey;
  weekStartsOn: 0 | 1;
  groupsByDay: ReadonlyMap<DateKey, CoachDayGroup[]>;
  activitiesByDay: ReadonlyMap<DateKey, CoachCalendarActivity[]>;
  singleAthlete: boolean;
  unitSystem: ReturnType<typeof useUnitSystem>;
  onSelectDay: (day: DateKey) => void;
}) {
  const days = getMonthGridDays(anchorKey, weekStartsOn);
  const anchorMonth = anchorKey.slice(0, 7);
  const weekdayLabels = Array.from(
    { length: 7 },
    (_, index) => WEEKDAY_NAMES[(weekStartsOn + index) % 7]!,
  );
  const weeks: DateKey[][] = [];
  for (let index = 0; index < days.length; index += 7) {
    weeks.push(days.slice(index, index + 7));
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="grid shrink-0 grid-cols-7 gap-[3px] px-1 pb-1 pt-1 sm:gap-1.5 sm:px-2 sm:pt-1.5">
        {weekdayLabels.map((label) => (
          <span
            key={label}
            className="py-1 text-center text-[0.68rem] font-medium text-muted sm:py-1.5 sm:text-xs"
          >
            {label}
          </span>
        ))}
      </div>

      <div className="calendar-scroll-blur flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-1.5 sm:px-2 sm:pb-2">
          <div className="flex min-h-full flex-col gap-[3px] sm:gap-1.5">
            {weeks.map((week) => (
              <div
                key={week[0]}
                className="grid grid-cols-7 gap-[3px] sm:flex-1 sm:gap-1.5"
              >
                {week.map((day) => {
                  const weekdayNumber = new Date(
                    `${day}T00:00:00Z`,
                  ).getUTCDay();
                  return (
                    <CoachMonthDayCell
                      key={day}
                      day={day}
                      inMonth={day.slice(0, 7) === anchorMonth}
                      isWeekend={weekdayNumber === 0 || weekdayNumber === 6}
                      isToday={day === todayKey}
                      groups={groupsByDay.get(day) ?? []}
                      activities={activitiesByDay.get(day) ?? []}
                      singleAthlete={singleAthlete}
                      unitSystem={unitSystem}
                      onSelectDay={onSelectDay}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Coach calendar: Week, Month, and Agenda views of planned activities and
 * completed athlete activities for every accepted athlete, or for one
 * athlete picked in the filter. It uses the same toolbar and layout as the
 * athlete calendar. Click a day to see details or add a planned activity.
 */
export function CoachCalendarView() {
  const todayKey = useTodayKey();
  const unitSystem = useUnitSystem();
  const { preferences } = usePreferences();
  const weekStartsOn = preferences.firstDayOfWeek;
  const overviewQuery = useCoachOverview();
  const overview = overviewQuery.data ?? null;
  const accepted = useMemo(
    () =>
      (overview?.athletes ?? []).filter((item) => item.status === "accepted"),
    [overview],
  );
  const pendingCount = (overview?.athletes ?? []).filter(
    (item) => item.status === "pending",
  ).length;

  // The coach calendar remembers its own month, day, and view. Missing
  // values fall back to today's date and the default calendar view setting.
  const { state: savedCalendarState, setState: setCalendarState } =
    useCalendarState("coach");
  const view = savedCalendarState.view ?? preferences.defaultCalendarView;
  const anchor = savedCalendarState.anchor ?? todayKey;
  const [athleteFilter, setAthleteFilter] = useState(COACH_ALL_ATHLETES);
  const [selectedDay, setSelectedDay] = useState<DateKey | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const calendarWindow = useMemo(
    () => (anchor ? getViewWindow(view, anchor, weekStartsOn) : null),
    [anchor, view, weekStartsOn],
  );
  const fetchRange = useMemo<DateRange | null>(
    () =>
      calendarWindow
        ? {
            from: calendarWindow.fetchStart,
            to: calendarWindow.fetchEnd,
          }
        : null,
    [calendarWindow],
  );
  const planEnabled = Boolean(overview?.configured) && accepted.length > 0;
  const planQuery = useCoachCalendarPlan(fetchRange, planEnabled);
  const activitiesQuery = useCoachCalendarActivities(fetchRange, planEnabled);
  const events = useMemo(() => planQuery.data ?? [], [planQuery.data]);
  const sharedActivities = useMemo(
    () => activitiesQuery.data ?? [],
    [activitiesQuery.data],
  );

  const selectedAthlete =
    accepted.find((item) => item.publicId === athleteFilter) ?? null;
  const visibleEvents = useMemo(
    () => filterCoachEventsByAthlete(events, selectedAthlete?.publicId ?? null),
    [events, selectedAthlete],
  );
  const visibleActivities = useMemo(
    () =>
      filterCoachActivitiesByAthlete(
        sharedActivities,
        selectedAthlete?.publicId ?? null,
      ),
    [sharedActivities, selectedAthlete],
  );
  const groupsByDay = useMemo(
    () =>
      calendarWindow
        ? groupCoachEventsByDay(
            visibleEvents,
            calendarWindow.visibleStart,
            calendarWindow.visibleEnd,
          )
        : new Map<DateKey, CoachDayGroup[]>(),
    [visibleEvents, calendarWindow],
  );
  const activitiesByDay = useMemo(
    () =>
      calendarWindow
        ? groupCoachActivitiesByDay(
            visibleActivities,
            calendarWindow.visibleStart,
            calendarWindow.visibleEnd,
          )
        : new Map<DateKey, CoachCalendarActivity[]>(),
    [visibleActivities, calendarWindow],
  );
  const addDay = useMemo(() => {
    if (!anchor || !calendarWindow) return null;
    if (
      todayKey &&
      todayKey >= calendarWindow.visibleStart &&
      todayKey <= calendarWindow.visibleEnd
    ) {
      return todayKey;
    }
    return anchor;
  }, [anchor, calendarWindow, todayKey]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 5_000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function clampAnchor(next: DateKey): DateKey {
    if (next < MIN_DATE_KEY) return MIN_DATE_KEY;
    if (next > MAX_DATE_KEY) return MAX_DATE_KEY;
    return next;
  }

  function setAnchorClamped(next: DateKey) {
    setCalendarState({ anchor: clampAnchor(next) });
  }

  function changeView(next: CalendarViewMode) {
    if (next !== view) setCalendarState({ view: next });
  }

  function shiftPeriod(direction: -1 | 1) {
    if (!anchor) return;
    setAnchorClamped(shiftCalendarAnchor(view, anchor, direction));
  }

  function goToToday() {
    if (todayKey) setAnchorClamped(todayKey);
  }

  function handlePickMonth(year: number, monthIndex: number) {
    const month = String(monthIndex + 1).padStart(2, "0");
    const monthPrefix = `${String(year).padStart(4, "0")}-${month}`;
    const next =
      todayKey && todayKey.startsWith(`${monthPrefix}-`)
        ? todayKey
        : `${monthPrefix}-01`;
    setAnchorClamped(next);
  }

  function handleAthleteFilterChange(value: string) {
    setAthleteFilter(value);
    setSelectedDay(null);
  }

  function handleOpenWeek(weekStart: DateKey) {
    setCalendarState({ view: "week", anchor: clampAnchor(weekStart) });
  }

  if (overviewQuery.isPending && !overview) {
    return (
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[1160px] px-4 py-5 sm:px-6 sm:py-6 md:px-8">
          <CalendarSkeleton />
        </div>
      </div>
    );
  }

  if (overviewQuery.isError && !overview) {
    return (
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[1160px] space-y-4 px-4 py-5 sm:px-6 sm:py-6 md:px-8">
          <PageHeading title="Calendar" />
          <InlineAlert tone="error">
            {overviewQuery.error instanceof Error
              ? overviewQuery.error.message
              : "Could not load your athletes. Try again."}
          </InlineAlert>
          <Button
            variant="outline"
            onClick={() => void overviewQuery.refetch()}
            disabled={overviewQuery.isFetching}
          >
            {overviewQuery.isFetching ? "Trying again..." : "Try again"}
          </Button>
        </div>
      </div>
    );
  }

  if (overview && !overview.configured) {
    return (
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[1160px] space-y-5 px-4 py-5 sm:px-6 sm:py-6 md:px-8">
          <PageHeading title="Calendar" />
          <CoachSetupPanel />
        </div>
      </div>
    );
  }

  if (accepted.length === 0) {
    return (
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[1160px] space-y-5 px-4 py-5 sm:px-6 sm:py-6 md:px-8">
          <PageHeading title="Calendar" />
          <div className="rounded-2xl border border-dashed border-outline bg-surface-muted/40 px-5 py-9 text-center">
            <MascotBadge pose="plan" size={56} className="mx-auto" />
            <h2 className="display-title mt-3 text-xl text-on-surface">
              {pendingCount > 0
                ? "No accepted athletes yet"
                : "Add an athlete to plan activities"}
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-muted">
              {pendingCount > 0
                ? "Your requests are pending. As soon as an athlete accepts, click a day here to add activities to their calendar."
                : "Add an athlete and wait for them to accept. Then click a day here to add activities to their calendar."}
            </p>
            <Link
              href="/athletes"
              className={buttonClassName({ className: "mt-4" })}
            >
              Open athletes
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!todayKey || !anchor || !calendarWindow) {
    return (
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[1160px] px-4 py-5 sm:px-6 sm:py-6 md:px-8">
          <CalendarSkeleton />
        </div>
      </div>
    );
  }

  const periodTitle = formatCalendarTitle(view, anchor, weekStartsOn);
  const monthLabel = formatMonthYear(anchor);
  const singleAthlete = selectedAthlete !== null;
  const dialogAthletes: readonly CoachAthleteOption[] = selectedAthlete
    ? [selectedAthlete]
    : accepted;
  const selectedGroups = selectedDay
    ? (groupsByDay.get(selectedDay) ?? [])
    : [];
  const selectedActivities = selectedDay
    ? (activitiesByDay.get(selectedDay) ?? [])
    : [];
  const planFailed = planQuery.isError && !planQuery.data;
  const bodyLoading =
    planEnabled &&
    ((planQuery.isPending && !planQuery.data) ||
      (activitiesQuery.isPending && !activitiesQuery.data));

  return (
    <div className="flex h-full min-h-0 flex-col">
      {notice ? (
        <div className="pointer-events-none fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] left-3 right-3 z-50 flex sm:left-1/2 sm:right-auto sm:w-full sm:max-w-md sm:-translate-x-1/2 md:bottom-5 md:left-auto md:right-5 md:max-w-sm md:translate-x-0">
          <div
            role="status"
            className="toast-enter pointer-events-auto flex w-full items-start justify-between gap-3 rounded-lg border border-[color-mix(in_oklab,var(--data)_30%,transparent)] bg-[color-mix(in_oklab,var(--surface)_86%,transparent)] px-3.5 py-2.5 text-sm text-on-surface shadow-panel backdrop-blur-md"
          >
            <span className="min-w-0 break-words pt-1">{notice}</span>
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

      <section
        aria-label="Coach calendar"
        className="calendar-edge-blur flex min-h-0 flex-1 flex-col overflow-hidden bg-surface"
      >
        <CoachCalendarToolbar
          view={view}
          onViewChange={changeView}
          anchorKey={anchor}
          todayKey={todayKey}
          periodTitle={periodTitle}
          monthLabel={monthLabel}
          onToday={goToToday}
          onShiftPeriod={shiftPeriod}
          onSelectMonth={handlePickMonth}
          onAdd={() => {
            if (addDay) setSelectedDay(addDay);
          }}
          athletes={accepted}
          athleteFilter={athleteFilter}
          onAthleteFilterChange={handleAthleteFilterChange}
        />

        <span role="status" className="sr-only">
          {planQuery.isFetching && !planQuery.isPending
            ? "Updating calendar"
            : ""}
        </span>

        {planFailed ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 border-b border-outline bg-error-container/60 px-4 py-2.5 text-sm text-on-error-container sm:px-5"
          >
            <span>
              {planQuery.error instanceof Error
                ? planQuery.error.message
                : "Could not load planned activities. Try again."}
            </span>
            <button
              type="button"
              onClick={() => void planQuery.refetch()}
              disabled={planQuery.isFetching}
              className="inline-flex items-center gap-1.5 rounded-lg border border-current/30 px-3 py-1.5 text-xs font-semibold transition-colors hover:bg-error-container/50 disabled:opacity-60"
            >
              {planQuery.isFetching ? (
                <LoaderCircle
                  aria-hidden="true"
                  className="size-3.5 animate-spin motion-reduce:animate-none"
                />
              ) : (
                <RefreshCw aria-hidden="true" className="size-3.5" />
              )}
              Try again
            </button>
          </div>
        ) : null}

        {bodyLoading ? (
          <CalendarBodySkeleton view={view} />
        ) : (
          <div
            key={`${view}:${anchor}`}
            data-calendar-grid=""
            className="calendar-period-enter flex min-h-0 flex-1 flex-col"
          >
            {view === "week" ? (
              <CoachWeekView
                anchorKey={anchor}
                todayKey={todayKey}
                weekStartsOn={weekStartsOn}
                groupsByDay={groupsByDay}
                activitiesByDay={activitiesByDay}
                singleAthlete={singleAthlete}
                unitSystem={unitSystem}
                onSelectDay={setSelectedDay}
              />
            ) : view === "month" ? (
              <CoachMonthView
                anchorKey={anchor}
                todayKey={todayKey}
                weekStartsOn={weekStartsOn}
                groupsByDay={groupsByDay}
                activitiesByDay={activitiesByDay}
                singleAthlete={singleAthlete}
                unitSystem={unitSystem}
                onSelectDay={setSelectedDay}
              />
            ) : (
              <CoachAgendaView
                anchorKey={anchor}
                todayKey={todayKey}
                calendarWindow={calendarWindow}
                groupsByDay={groupsByDay}
                activitiesByDay={activitiesByDay}
                singleAthlete={singleAthlete}
                unitSystem={unitSystem}
                onSelectDay={setSelectedDay}
                onOpenWeek={handleOpenWeek}
                onToday={goToToday}
              />
            )}
          </div>
        )}
      </section>

      {selectedDay ? (
        <CoachDayDialog
          key={`${selectedDay}:${selectedAthlete?.publicId ?? COACH_ALL_ATHLETES}`}
          day={selectedDay}
          groups={selectedGroups}
          activities={selectedActivities}
          athletes={dialogAthletes}
          onClose={() => setSelectedDay(null)}
          onSaved={(message) => {
            setSelectedDay(null);
            setNotice(message);
          }}
          onRemoved={(message) => {
            setSelectedDay(null);
            setNotice(message);
          }}
        />
      ) : null}
    </div>
  );
}
