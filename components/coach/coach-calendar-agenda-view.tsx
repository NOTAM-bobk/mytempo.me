"use client";

import { useEffect, useRef } from "react";
import { ChevronRight } from "lucide-react";
import {
  CoachActivityCard,
  CoachPlanCard,
} from "@/components/coach/coach-calendar-chips";
import { Button } from "@/components/ui/button";
import { MascotBadge } from "@/components/ui/mascot";
import { getMonthDays, type CalendarWindow } from "@/lib/calendar";
import {
  formatDateRange,
  formatDayLong,
  formatDayShort,
} from "@/lib/calendar-format";
import type { CoachDayGroup } from "@/lib/coach/agenda";
import type { CoachCalendarActivity } from "@/lib/coach/types";
import { addDays, diffDays, type DateKey } from "@/lib/date-keys";
import {
  formatDistanceShort,
  formatDurationShort,
  type UnitSystem,
} from "@/lib/units";
import { cn } from "@/lib/utils";

type CoachAgendaSummary = {
  timeSeconds: number;
  distanceMeters: number;
  load: number;
  plannedTimeSeconds: number | null;
  plannedDistanceMeters: number | null;
  plannedLoad: number | null;
};

function isPlannedWork(category: string): boolean {
  return (
    category === "WORKOUT" ||
    category.startsWith("RACE") ||
    category === "GOAL" ||
    category === "TARGET"
  );
}

function summarizeCoachRange(
  groupsByDay: ReadonlyMap<DateKey, CoachDayGroup[]>,
  activitiesByDay: ReadonlyMap<DateKey, CoachCalendarActivity[]>,
  start: DateKey,
  end: DateKey,
): CoachAgendaSummary {
  let timeSeconds = 0;
  let distanceMeters = 0;
  let load = 0;
  let plannedTime = 0;
  let plannedDistance = 0;
  let plannedLoad = 0;
  let hasPlannedTime = false;
  let hasPlannedDistance = false;
  let hasPlannedLoad = false;

  for (const [day, groups] of groupsByDay) {
    if (day < start || day > end) continue;
    for (const group of groups) {
      for (const entry of group.entries) {
        const { event } = entry;
        if (!isPlannedWork(event.category)) continue;
        if (event.plannedTimeSeconds !== null) {
          plannedTime += event.plannedTimeSeconds;
          hasPlannedTime = true;
        }
        if (event.plannedDistanceMeters !== null) {
          plannedDistance += event.plannedDistanceMeters;
          hasPlannedDistance = true;
        }
        if (event.plannedLoad !== null) {
          plannedLoad += event.plannedLoad;
          hasPlannedLoad = true;
        }
      }
    }
  }

  for (const [day, list] of activitiesByDay) {
    if (day < start || day > end) continue;
    for (const activity of list) {
      timeSeconds += activity.movingTimeSeconds ?? 0;
      distanceMeters += activity.distanceMeters ?? 0;
      load += activity.trainingLoad ?? 0;
    }
  }

  return {
    timeSeconds,
    distanceMeters,
    load,
    plannedTimeSeconds: hasPlannedTime ? plannedTime : null,
    plannedDistanceMeters: hasPlannedDistance ? plannedDistance : null,
    plannedLoad: hasPlannedLoad ? plannedLoad : null,
  };
}

function AgendaStat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <span className="inline-flex items-baseline gap-1 whitespace-nowrap">
      <span className="text-muted">{label}</span>
      <span className="tnum font-semibold text-on-surface">{value}</span>
      {hint ? <span className="tnum text-muted">{hint}</span> : null}
    </span>
  );
}

/**
 * Coach Agenda view: one month grouped by week. Each week shows planned and
 * completed totals, and each day with sessions opens the day panel.
 */
export function CoachAgendaView({
  anchorKey,
  todayKey,
  calendarWindow,
  groupsByDay,
  activitiesByDay,
  singleAthlete,
  unitSystem,
  onSelectDay,
  onOpenWeek,
  onToday,
}: {
  anchorKey: DateKey;
  todayKey: DateKey;
  calendarWindow: CalendarWindow;
  groupsByDay: ReadonlyMap<DateKey, CoachDayGroup[]>;
  activitiesByDay: ReadonlyMap<DateKey, CoachCalendarActivity[]>;
  singleAthlete: boolean;
  unitSystem: UnitSystem;
  onSelectDay: (day: DateKey) => void;
  onOpenWeek: (weekStart: DateKey) => void;
  onToday: () => void;
}) {
  const monthDays = getMonthDays(anchorKey);
  const monthStart = monthDays[0] ?? anchorKey;
  const monthEnd = monthDays[monthDays.length - 1] ?? anchorKey;

  const groups = calendarWindow.weeks
    .map((weekStart) => {
      const weekEnd = addDays(weekStart, 6);
      const groupStart = weekStart < monthStart ? monthStart : weekStart;
      const groupEnd = weekEnd > monthEnd ? monthEnd : weekEnd;
      const days = monthDays.filter((day) => {
        if (day < weekStart || day > weekEnd) return false;
        return (
          (groupsByDay.get(day)?.length ?? 0) +
            (activitiesByDay.get(day)?.length ?? 0) >
          0
        );
      });
      return {
        weekStart,
        groupStart,
        groupEnd,
        days,
        summary: summarizeCoachRange(
          groupsByDay,
          activitiesByDay,
          groupStart,
          groupEnd,
        ),
      };
    })
    .filter((group) => group.days.length > 0);

  let focusWeekStart: DateKey | null = null;
  let focusDistance = Number.POSITIVE_INFINITY;
  for (const group of groups) {
    const weekEnd = addDays(group.weekStart, 6);
    const distance =
      anchorKey < group.weekStart
        ? diffDays(group.weekStart, anchorKey)
        : anchorKey > weekEnd
          ? diffDays(anchorKey, weekEnd)
          : 0;
    if (distance < focusDistance) {
      focusDistance = distance;
      focusWeekStart = group.weekStart;
    }
  }

  const scrollRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef(new Map<DateKey, HTMLElement>());
  const todayInAgenda = groups.some((group) =>
    group.days.includes(todayKey),
  );

  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    const todayRow = todayInAgenda
      ? container.querySelector<HTMLElement>(`[data-agenda-day="${todayKey}"]`)
      : null;
    const section = sectionRefs.current.get(focusWeekStart ?? "");
    const target = todayRow ?? section;
    if (!target) return;
    const top =
      target.getBoundingClientRect().top -
      container.getBoundingClientRect().top +
      container.scrollTop;
    container.scrollTop = Math.max(0, top - (todayRow ? 8 : 0));
  }, [anchorKey, todayKey, todayInAgenda, focusWeekStart]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="calendar-scroll-blur flex min-h-0 flex-1 flex-col">
        <div
          ref={scrollRef}
          className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain"
        >
          {groups.length === 0 ? (
            <div className="flex min-h-full flex-col items-center justify-center px-5 py-10 text-center">
              <MascotBadge pose="stretch" size={72} className="mb-4" />
              <h3 className="display-title text-[1.15rem] text-on-surface">
                No sessions this month.
              </h3>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <Button size="sm" onClick={onToday}>
                  Go to today
                </Button>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-outline">
              {groups.map(
                ({ weekStart, groupStart, groupEnd, days, summary }) => (
                  <section
                    key={weekStart}
                    id={`coach-agenda-week-${weekStart}`}
                    ref={(node) => {
                      if (node) sectionRefs.current.set(weekStart, node);
                      else sectionRefs.current.delete(weekStart);
                    }}
                    aria-label={formatDateRange(groupStart, groupEnd)}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 bg-surface-muted/60 px-4 py-3.5 sm:px-5">
                      <div className="min-w-0">
                        <p className="text-[0.8125rem] font-semibold text-on-surface">
                          {formatDateRange(groupStart, groupEnd)}
                        </p>
                        <div className="tnum mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:gap-x-4">
                          <AgendaStat
                            label="Time"
                            value={formatDurationShort(summary.timeSeconds)}
                            hint={
                              summary.plannedTimeSeconds !== null
                                ? `of ${formatDurationShort(summary.plannedTimeSeconds)} planned`
                                : undefined
                            }
                          />
                          <AgendaStat
                            label="Distance"
                            value={formatDistanceShort(
                              summary.distanceMeters,
                              unitSystem,
                            )}
                            hint={
                              summary.plannedDistanceMeters !== null
                                ? `of ${formatDistanceShort(
                                    summary.plannedDistanceMeters,
                                    unitSystem,
                                  )} planned`
                                : undefined
                            }
                          />
                          <AgendaStat
                            label="Load"
                            value={String(Math.round(summary.load))}
                            hint={
                              summary.plannedLoad !== null
                                ? `of ${Math.round(summary.plannedLoad)} planned`
                                : undefined
                            }
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenWeek(weekStart)}
                        className="inline-flex h-10 shrink-0 items-center gap-1 rounded-lg border border-outline-strong bg-surface px-3.5 text-xs font-medium text-on-surface transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:h-8 sm:px-3"
                      >
                        Open week
                        <ChevronRight
                          aria-hidden="true"
                          className="size-3.5"
                        />
                      </button>
                    </div>

                    <ul className="divide-y divide-outline">
                      {days.map((day) => {
                        const dayGroups = groupsByDay.get(day) ?? [];
                        const dayActivities =
                          activitiesByDay.get(day) ?? [];
                        const isToday = day === todayKey;
                        const dayLabel = formatDayLong(day);
                        return (
                          <li
                            key={day}
                            data-agenda-day={day}
                            className={cn(
                              "relative px-4 py-4 sm:px-5",
                              isToday &&
                                "bg-[color-mix(in_oklab,var(--primary)_5%,transparent)]",
                            )}
                          >
                            {isToday ? (
                              <span
                                aria-hidden="true"
                                className="absolute inset-y-0 left-0 w-[3px] bg-primary"
                              />
                            ) : null}
                            <button
                              type="button"
                              onClick={() => onSelectDay(day)}
                              aria-label={`Open ${dayLabel}`}
                              className="group flex min-h-10 w-full items-center justify-between gap-2 rounded-lg py-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                            >
                              <span className="inline-flex flex-wrap items-center gap-2">
                                <span
                                  className={cn(
                                    "text-[0.85rem]",
                                    isToday
                                      ? "font-semibold text-primary"
                                      : "font-medium text-on-surface",
                                  )}
                                >
                                  {formatDayShort(
                                    day,
                                    day.slice(0, 4) !== todayKey.slice(0, 4),
                                  )}
                                </span>
                                {isToday ? (
                                  <span className="text-xs font-medium text-primary">
                                    Today
                                  </span>
                                ) : null}
                              </span>
                              <ChevronRight
                                aria-hidden="true"
                                className="size-4 shrink-0 text-muted transition-colors group-hover:text-on-surface"
                              />
                            </button>

                            <div className="mt-2.5 flex flex-col gap-2">
                              {dayGroups.map((group) => (
                                <CoachPlanCard
                                  key={group.key}
                                  group={group}
                                  singleAthlete={singleAthlete}
                                  unitSystem={unitSystem}
                                  onOpenDay={() => onSelectDay(day)}
                                />
                              ))}
                              {dayActivities.map((activity) => (
                                <CoachActivityCard
                                  key={activity.id}
                                  activity={activity}
                                  singleAthlete={singleAthlete}
                                  unitSystem={unitSystem}
                                  onOpenDay={() => onSelectDay(day)}
                                />
                              ))}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ),
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
