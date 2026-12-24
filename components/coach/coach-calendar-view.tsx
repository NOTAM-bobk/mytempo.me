"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Plus,
  Users,
} from "lucide-react";
import { PageHeading } from "@/components/app/page-heading";
import { CoachSetupPanel } from "@/components/coach/athletes-view";
import { CoachDayDialog } from "@/components/coach/coach-day-dialog";
import { usePreferences } from "@/components/providers/preferences-provider";
import { SPORT_COLORS } from "@/components/ui/sport-mark";
import { buttonClassName } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { MascotBadge } from "@/components/ui/mascot";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useCoachCalendarActivities,
  useCoachCalendarPlan,
  useCoachOverview,
} from "@/hooks/use-coach";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import {
  getMonthGridDays,
  shiftCalendarAnchor,
  type DateRange,
} from "@/lib/calendar";
import {
  formatCalendarTitle,
  formatDayLong,
  formatDayNumber,
  getEventTimeLabel,
} from "@/lib/calendar-format";
import {
  filterCoachActivitiesByAthlete,
  filterCoachEventsByAthlete,
  groupCoachActivitiesByDay,
  groupCoachEventsByDay,
  type CoachDayGroup,
} from "@/lib/coach/agenda";
import type { CoachCalendarActivity } from "@/lib/coach/types";
import {
  isValidDateKey,
  MAX_DATE_KEY,
  MIN_DATE_KEY,
  type DateKey,
} from "@/lib/date-keys";
import { getEventCategoryLabel } from "@/lib/planning";
import { getSportGroup, getSportLabel } from "@/lib/sports";
import {
  formatDistanceShort,
  formatDurationShort,
  type UnitSystem,
} from "@/lib/units";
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

const MAX_DESKTOP_GROUPS = 3;
const MAX_MOBILE_DOTS = 4;
const ALL_ATHLETES = "all";

const STEP_CLASS =
  "grid size-9 shrink-0 place-items-center rounded-lg text-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-40";

type PlanStyle = CSSProperties & { "--plan": string };

function planColor(category: string, type: string | null): string {
  if (category === "NOTE") return "var(--sport-other)";
  return SPORT_COLORS[getSportGroup(type)];
}

function whoLabel(group: CoachDayGroup): string {
  if (group.entries.length === 1) return group.entries[0]!.athlete.name;
  return `${group.entries.length} athletes`;
}

/** Under an activity: who it is for, or the time when one athlete is picked. */
function dayCardSubtitle(group: CoachDayGroup, singleAthlete: boolean): string {
  if (!singleAthlete) return whoLabel(group);
  return (
    getEventTimeLabel(group.event.startDateLocal) ??
    getEventCategoryLabel(group.event.category)
  );
}

function activityTone(activity: CoachCalendarActivity): string {
  return SPORT_COLORS[getSportGroup(activity.type)];
}

/** Under a completed activity: who did it, or what they did for one athlete. */
function activitySubtitle(
  activity: CoachCalendarActivity,
  singleAthlete: boolean,
  unitSystem: UnitSystem,
): string {
  if (!singleAthlete) return activity.athlete.name;
  if (activity.distanceMeters !== null && activity.distanceMeters > 0) {
    return formatDistanceShort(activity.distanceMeters, unitSystem);
  }
  if (activity.movingTimeSeconds !== null && activity.movingTimeSeconds > 0) {
    return formatDurationShort(activity.movingTimeSeconds);
  }
  return activity.type ? getSportLabel(activity.type) : "Completed";
}

function CalendarSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading coach calendar" className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-8 w-40" rounded="md" />
        <Skeleton className="h-9 w-28" rounded="md" />
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Skeleton className="h-9 w-64" rounded="md" />
        <Skeleton className="h-9 w-full sm:ml-auto sm:w-52" rounded="md" />
      </div>
      <Skeleton className="h-[26rem] w-full" rounded="lg" />
    </div>
  );
}

/**
 * Coach calendar: one month of planned activities and completed athlete
 * activities for every accepted athlete, or for one athlete picked in the
 * athlete filter. Click a day to see what is planned, what has been done, and
 * add an activity.
 */
export function CoachCalendarView() {
  const todayKey = useTodayKey();
  const unitSystem = useUnitSystem();
  const { preferences } = usePreferences();
  const weekStartsOn = preferences.firstDayOfWeek;
  const overviewQuery = useCoachOverview();
  const overview = overviewQuery.data ?? null;
  const accepted = useMemo(
    () => (overview?.athletes ?? []).filter((item) => item.status === "accepted"),
    [overview],
  );
  const pendingCount = (overview?.athletes ?? []).filter(
    (item) => item.status === "pending",
  ).length;

  const [anchorKey, setAnchorKey] = useState<DateKey | null>(null);
  const anchor = anchorKey ?? todayKey;
  const days = useMemo(
    () => (anchor ? getMonthGridDays(anchor, weekStartsOn) : []),
    [anchor, weekStartsOn],
  );
  const range = useMemo<DateRange | null>(
    () =>
      days.length > 0
        ? { from: days[0]!, to: days[days.length - 1]! }
        : null,
    [days],
  );
  const planEnabled = Boolean(overview?.configured) && accepted.length > 0;
  const planQuery = useCoachCalendarPlan(range, planEnabled);
  const events = useMemo(() => planQuery.data ?? [], [planQuery.data]);
  const activitiesQuery = useCoachCalendarActivities(range, planEnabled);
  const sharedActivities = useMemo(
    () => activitiesQuery.data ?? [],
    [activitiesQuery.data],
  );

  const [athleteFilter, setAthleteFilter] = useState(ALL_ATHLETES);
  const selectedAthlete =
    accepted.find((item) => item.publicId === athleteFilter) ?? null;
  const visibleEvents = useMemo(
    () => filterCoachEventsByAthlete(events, selectedAthlete?.publicId ?? null),
    [events, selectedAthlete],
  );
  const groupsByDay = useMemo(
    () =>
      range
        ? groupCoachEventsByDay(visibleEvents, range.from, range.to)
        : new Map<DateKey, CoachDayGroup[]>(),
    [visibleEvents, range],
  );
  const visibleActivities = useMemo(
    () =>
      filterCoachActivitiesByAthlete(
        sharedActivities,
        selectedAthlete?.publicId ?? null,
      ),
    [sharedActivities, selectedAthlete],
  );
  const activitiesByDay = useMemo(
    () =>
      range
        ? groupCoachActivitiesByDay(visibleActivities, range.from, range.to)
        : new Map<DateKey, CoachCalendarActivity[]>(),
    [visibleActivities, range],
  );

  const [selectedDay, setSelectedDay] = useState<DateKey | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 5_000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const weekdays = useMemo(
    () =>
      Array.from(
        { length: 7 },
        (_, index) => WEEKDAY_NAMES[(weekStartsOn + index) % 7]!,
      ),
    [weekStartsOn],
  );
  const periodLabel = anchor
    ? formatCalendarTitle("month", anchor, weekStartsOn)
    : "";
  const addDay =
    todayKey && days.includes(todayKey) ? todayKey : anchor;
  const selectedGroups = selectedDay
    ? (groupsByDay.get(selectedDay) ?? [])
    : [];
  const selectedActivities = selectedDay
    ? (activitiesByDay.get(selectedDay) ?? [])
    : [];

  function setAnchorClamped(next: DateKey) {
    if (next < MIN_DATE_KEY) setAnchorKey(MIN_DATE_KEY);
    else if (next > MAX_DATE_KEY) setAnchorKey(MAX_DATE_KEY);
    else setAnchorKey(next);
  }

  function shiftMonth(direction: -1 | 1) {
    if (!anchor) return;
    setAnchorClamped(shiftCalendarAnchor("month", anchor, direction));
  }

  function handlePickDate(value: string) {
    if (isValidDateKey(value)) setAnchorClamped(value);
  }

  function goToToday() {
    if (todayKey) setAnchorClamped(todayKey);
  }

  function handleAthleteFilterChange(value: string) {
    setAthleteFilter(value);
    setSelectedDay(null);
  }

  if (overviewQuery.isPending && !overview) {
    return <CalendarSkeleton />;
  }

  if (overviewQuery.isError && !overview) {
    return (
      <div className="space-y-4">
        <PageHeading title="Calendar" />
        <InlineAlert tone="error">
          {overviewQuery.error instanceof Error
            ? overviewQuery.error.message
            : "Could not load your athletes. Try again."}
        </InlineAlert>
        <button
          type="button"
          className={buttonClassName({ variant: "outline" })}
          onClick={() => void overviewQuery.refetch()}
          disabled={overviewQuery.isFetching}
        >
          {overviewQuery.isFetching ? "Trying again..." : "Try again"}
        </button>
      </div>
    );
  }

  if (overview && !overview.configured) {
    return (
      <div className="space-y-5">
        <PageHeading title="Calendar" />
        <CoachSetupPanel />
      </div>
    );
  }

  if (accepted.length === 0) {
    return (
      <div className="space-y-5">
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
    );
  }

  if (!anchor || days.length === 0) {
    return <CalendarSkeleton />;
  }

  const hasEvents = visibleEvents.length > 0;
  const hasActivities = visibleActivities.length > 0;

  return (
    <div className="space-y-5">
      <PageHeading title="Calendar">
        <button
          type="button"
          onClick={() => {
            if (addDay) setSelectedDay(addDay);
          }}
          disabled={!addDay}
          className={buttonClassName()}
        >
          <Plus aria-hidden="true" className="size-4" strokeWidth={2} />
          Add activity
        </button>
      </PageHeading>

      {notice ? (
        <InlineAlert tone="success" role="status" className="text-sm">
          {notice}
        </InlineAlert>
      ) : null}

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
              value={anchorKey ?? ""}
              min={MIN_DATE_KEY}
              max={MAX_DATE_KEY}
              onChange={(event) => handlePickDate(event.target.value)}
              className="tnum h-9 w-full min-w-0 rounded-lg border border-outline bg-transparent pl-8 pr-2 text-base font-medium text-on-surface transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:w-[10.5rem] sm:text-sm"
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
            className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg border border-outline-strong bg-surface px-3 text-[13px] font-medium text-on-surface transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Today
          </button>
        </div>
        <div className="flex min-w-0 items-center gap-3 sm:contents">
          <p className="tnum shrink-0 text-xs text-muted sm:ml-1">
            {periodLabel}
          </p>
          <label className="relative inline-flex h-9 min-w-0 flex-1 items-center sm:ml-auto sm:w-[13.5rem] sm:flex-none">
            <span className="sr-only">Show activities for</span>
            <Users
              aria-hidden="true"
              className="pointer-events-none absolute left-2.5 size-4 text-muted"
            />
            <select
              value={selectedAthlete?.publicId ?? ALL_ATHLETES}
              onChange={(event) =>
                handleAthleteFilterChange(event.target.value)
              }
              className="h-9 w-full min-w-0 cursor-pointer appearance-none truncate rounded-lg border border-outline-strong bg-surface pl-8 pr-8 text-base font-medium text-on-surface transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:text-sm"
            >
              <option value={ALL_ATHLETES}>All athletes</option>
              {accepted.map((athlete) => (
                <option key={athlete.publicId} value={athlete.publicId}>
                  {athlete.name}
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute right-2.5 size-4 text-muted"
            />
          </label>
        </div>
      </div>

      {planQuery.isError && !planQuery.data ? (
        <div className="space-y-3">
          <InlineAlert tone="error">
            {planQuery.error instanceof Error
              ? planQuery.error.message
              : "Could not load planned activities. Try again."}
          </InlineAlert>
          <button
            type="button"
            className={buttonClassName({ variant: "outline", size: "sm" })}
            onClick={() => void planQuery.refetch()}
            disabled={planQuery.isFetching}
          >
            {planQuery.isFetching ? "Trying again..." : "Try again"}
          </button>
        </div>
      ) : (
        <section
          aria-label="Coach calendar"
          className="overflow-hidden rounded-2xl surface-3d"
        >
          <div className="flex items-center justify-between gap-2 border-b border-outline px-4 py-2.5 sm:px-5">
            <h2 className="text-sm font-semibold text-on-surface">
              {periodLabel}
            </h2>
            <p className="hidden text-xs text-muted sm:block">
              {planQuery.isFetching && !planQuery.isPlaceholderData
                ? "Updating..."
                : hasEvents || hasActivities
                  ? "Click a day to plan"
                  : "Click a day to add an activity"}
            </p>
          </div>
          <div
            aria-hidden="true"
            className="grid grid-cols-7 border-b border-outline bg-surface-muted/40"
          >
            {weekdays.map((name) => (
              <div
                key={name}
                className="py-2 text-center text-xs font-medium text-muted"
              >
                {name}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-px bg-outline">
            {days.map((day) => {
              const inMonth = day.slice(0, 7) === anchor.slice(0, 7);
              const isToday = day === todayKey;
              const groups = groupsByDay.get(day) ?? [];
              const dayActivities = activitiesByDay.get(day) ?? [];
              const totalItems = groups.length + dayActivities.length;
              const shownGroups = groups.slice(0, MAX_DESKTOP_GROUPS);
              const shownActivities = dayActivities.slice(
                0,
                Math.max(0, MAX_DESKTOP_GROUPS - shownGroups.length),
              );
              const hiddenItems =
                totalItems - shownGroups.length - shownActivities.length;
              const mobileGroups = groups.slice(0, MAX_MOBILE_DOTS);
              const mobileActivities = dayActivities.slice(
                0,
                Math.max(0, MAX_MOBILE_DOTS - mobileGroups.length),
              );
              const countLabel = `${groups.length} planned ${
                groups.length === 1 ? "activity" : "activities"
              }, ${dayActivities.length} completed ${
                dayActivities.length === 1 ? "activity" : "activities"
              }`;
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelectedDay(day)}
                  aria-label={`${formatDayLong(day)}, ${countLabel}. Open to plan or add.`}
                  className={cn(
                    "group flex min-h-[4.75rem] min-w-0 flex-col gap-1 p-1.5 text-left transition-colors focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring sm:min-h-[8rem] sm:p-2",
                    inMonth
                      ? "bg-surface hover:bg-surface-muted/50"
                      : "bg-surface-muted/40 hover:bg-surface-muted/70",
                    isToday &&
                      "bg-[color-mix(in_oklab,var(--primary)_6%,var(--surface))]",
                  )}
                >
                  <span
                    className={cn(
                      "tnum grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold leading-none",
                      isToday
                        ? "bg-primary text-on-primary"
                        : inMonth
                          ? "text-on-surface"
                          : "text-muted",
                    )}
                  >
                    {formatDayNumber(day)}
                  </span>

                  {totalItems > 0 ? (
                    <span
                      aria-hidden="true"
                      className="flex flex-wrap items-center gap-1 sm:hidden"
                    >
                      {mobileGroups.map((group) => (
                        <span
                          key={group.key}
                          className="size-1.5 rounded-full"
                          style={{
                            backgroundColor: planColor(
                              group.event.category,
                              group.event.type,
                            ),
                          }}
                        />
                      ))}
                      {mobileActivities.map((activity) => (
                        <span
                          key={activity.id}
                          className="size-1.5 rounded-full"
                          style={{ backgroundColor: activityTone(activity) }}
                        />
                      ))}
                      {totalItems > MAX_MOBILE_DOTS ? (
                        <span className="text-[0.6rem] font-medium leading-none text-muted">
                          +{totalItems - MAX_MOBILE_DOTS}
                        </span>
                      ) : null}
                    </span>
                  ) : null}

                  {totalItems > 0 ? (
                    <span
                      aria-hidden="true"
                      className="hidden min-w-0 flex-col gap-1 sm:flex"
                    >
                      {shownGroups.map((group) => (
                        <span
                          key={group.key}
                          style={
                            {
                              "--plan": planColor(
                                group.event.category,
                                group.event.type,
                              ),
                            } as PlanStyle
                          }
                          className="flex min-w-0 items-center gap-1.5 rounded-md border border-[color-mix(in_oklab,var(--plan)_30%,transparent)] bg-[color-mix(in_oklab,var(--plan)_10%,var(--surface))] px-1.5 py-1"
                        >
                          <span className="size-1.5 shrink-0 rounded-full bg-[var(--plan)]" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[0.7rem] font-medium leading-tight text-on-surface">
                              {group.event.name}
                            </span>
                            <span className="block truncate text-[0.62rem] leading-tight text-muted">
                              {dayCardSubtitle(
                                group,
                                selectedAthlete !== null,
                              )}
                            </span>
                          </span>
                        </span>
                      ))}
                      {shownActivities.map((activity) => (
                        <span
                          key={activity.id}
                          style={{ "--plan": activityTone(activity) } as PlanStyle}
                          className="flex min-w-0 items-center gap-1.5 rounded-md border border-dashed border-[color-mix(in_oklab,var(--plan)_36%,transparent)] bg-[color-mix(in_oklab,var(--plan)_7%,var(--surface))] px-1.5 py-1"
                        >
                          <CircleCheck
                            aria-hidden="true"
                            className="size-3 shrink-0 text-[var(--plan)]"
                            strokeWidth={2}
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[0.7rem] font-medium leading-tight text-on-surface">
                              {activity.name}
                            </span>
                            <span className="block truncate text-[0.62rem] leading-tight text-muted">
                              {activitySubtitle(
                                activity,
                                selectedAthlete !== null,
                                unitSystem,
                              )}
                            </span>
                          </span>
                        </span>
                      ))}
                      {hiddenItems > 0 ? (
                        <span className="px-0.5 text-[0.65rem] font-medium text-muted">
                          +{hiddenItems} more
                        </span>
                      ) : null}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {selectedDay ? (
        <CoachDayDialog
          key={`${selectedDay}:${selectedAthlete?.publicId ?? ALL_ATHLETES}`}
          day={selectedDay}
          groups={selectedGroups}
          activities={selectedActivities}
          athletes={selectedAthlete ? [selectedAthlete] : accepted}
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
