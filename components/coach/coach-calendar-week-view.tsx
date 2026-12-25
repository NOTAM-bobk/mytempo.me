"use client";

import { ChevronRight, Plus } from "lucide-react";
import {
  CoachActivityCard,
  CoachPlanCard,
} from "@/components/coach/coach-calendar-chips";
import { getWeekDays } from "@/lib/calendar";
import {
  formatDayLong,
  formatDayNumber,
  formatWeekdayShort,
} from "@/lib/calendar-format";
import type { CoachDayGroup } from "@/lib/coach/agenda";
import type { CoachCalendarActivity } from "@/lib/coach/types";
import type { DateKey } from "@/lib/date-keys";
import type { UnitSystem } from "@/lib/units";
import { cn } from "@/lib/utils";

/**
 * Coach Week view: seven day columns for planned sessions and completed
 * athlete activities. Phones show a vertical day list, like the athlete
 * calendar. Every day opens the day panel to view details or add a session.
 */
export function CoachWeekView({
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
  unitSystem: UnitSystem;
  onSelectDay: (day: DateKey) => void;
}) {
  const weekDays = getWeekDays(anchorKey, weekStartsOn);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="calendar-scroll-blur flex min-h-0 flex-1 flex-col md:hidden">
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <div className="divide-y divide-outline">
            {weekDays.map((day) => {
              const groups = groupsByDay.get(day) ?? [];
              const activities = activitiesByDay.get(day) ?? [];
              const isToday = day === todayKey;
              const dayLabel = formatDayLong(day);
              const empty = groups.length === 0 && activities.length === 0;
              return (
                <section
                  key={day}
                  data-week-day={day}
                  aria-label={dayLabel}
                  className={cn(
                    "relative",
                    isToday &&
                      "bg-[color-mix(in_oklab,var(--primary)_5%,transparent)]",
                  )}
                >
                  {isToday ? (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-primary"
                    />
                  ) : null}
                  <button
                    type="button"
                    onClick={() => onSelectDay(day)}
                    aria-label={`Open ${dayLabel}`}
                    className="flex w-full items-center justify-between gap-2 px-4 pb-2 pt-3 text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
                  >
                    <span className="flex min-w-0 items-baseline gap-2">
                      <span
                        className={cn(
                          "text-sm font-medium",
                          isToday ? "text-primary" : "text-muted",
                        )}
                      >
                        {formatWeekdayShort(day)}
                      </span>
                      <span
                        className={cn(
                          "tnum text-base font-semibold",
                          isToday ? "text-primary" : "text-on-surface",
                        )}
                      >
                        {formatDayNumber(day)}
                      </span>
                      {isToday ? (
                        <span className="text-xs font-medium text-primary">
                          Today
                        </span>
                      ) : null}
                    </span>
                    <ChevronRight
                      aria-hidden="true"
                      className="size-4 shrink-0 text-muted"
                    />
                  </button>

                  <div className="flex flex-col gap-2 px-4 pb-3">
                    {empty ? (
                      <p className="text-xs text-muted">No sessions.</p>
                    ) : (
                      <>
                        {groups.map((group) => (
                          <CoachPlanCard
                            key={group.key}
                            group={group}
                            singleAthlete={singleAthlete}
                            unitSystem={unitSystem}
                            onOpenDay={() => onSelectDay(day)}
                          />
                        ))}
                        {activities.map((activity) => (
                          <CoachActivityCard
                            key={activity.id}
                            activity={activity}
                            singleAthlete={singleAthlete}
                            unitSystem={unitSystem}
                            onOpenDay={() => onSelectDay(day)}
                          />
                        ))}
                      </>
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      </div>

      <div className="hidden min-h-0 flex-1 flex-col md:flex">
        <div className="flex shrink-0 border-b border-outline bg-surface-muted/60">
          <div className="grid min-w-0 flex-1 grid-cols-7">
            {weekDays.map((day) => {
              const isToday = day === todayKey;
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => onSelectDay(day)}
                  aria-label={`Open ${formatDayLong(day)}`}
                  className={cn(
                    "flex min-w-0 items-center gap-1.5 border-r border-outline px-3 py-1.5 text-left transition-colors duration-150 last:border-r-0 hover:bg-surface-muted focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring",
                    isToday &&
                      "bg-[color-mix(in_oklab,var(--primary)_7%,transparent)]",
                  )}
                >
                  <span className="text-xs font-medium leading-none text-muted">
                    {formatWeekdayShort(day)}
                  </span>
                  <span
                    className={cn(
                      "tnum grid size-6 place-items-center rounded-full text-[0.8rem] font-semibold leading-none",
                      isToday
                        ? "bg-primary text-on-primary"
                        : "text-on-surface",
                    )}
                  >
                    {formatDayNumber(day)}
                  </span>
                  {isToday ? (
                    <span className="ml-auto text-[0.68rem] font-medium text-primary">
                      Today
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        <div className="calendar-scroll-blur flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <div className="grid min-h-full grid-cols-7">
              {weekDays.map((day) => {
                const groups = groupsByDay.get(day) ?? [];
                const activities = activitiesByDay.get(day) ?? [];
                const isToday = day === todayKey;
                return (
                  <section
                    key={day}
                    data-week-day={day}
                    aria-label={formatDayLong(day)}
                    className={cn(
                      "flex min-h-full min-w-0 flex-col border-r border-outline last:border-r-0",
                      isToday &&
                        "bg-[color-mix(in_oklab,var(--primary)_5%,transparent)]",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "h-0.5 w-full shrink-0",
                        isToday ? "bg-primary" : "bg-transparent",
                      )}
                    />
                    <div className="flex min-w-0 flex-1 flex-col gap-1.5 p-1.5 lg:p-2">
                      {groups.length === 0 && activities.length === 0 ? (
                        <p className="px-1 pt-1 text-[0.7rem] text-muted">
                          No sessions.
                        </p>
                      ) : null}
                      {groups.map((group) => (
                        <CoachPlanCard
                          key={group.key}
                          group={group}
                          singleAthlete={singleAthlete}
                          unitSystem={unitSystem}
                          onOpenDay={() => onSelectDay(day)}
                        />
                      ))}
                      {activities.map((activity) => (
                        <CoachActivityCard
                          key={activity.id}
                          activity={activity}
                          singleAthlete={singleAthlete}
                          unitSystem={unitSystem}
                          onOpenDay={() => onSelectDay(day)}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectDay(day)}
                      aria-label={`Plan or add for ${formatDayLong(day)}`}
                      className="mx-1.5 mb-2 mt-1 flex h-8 shrink-0 items-center justify-center gap-1 rounded-lg border border-dashed border-outline text-[0.68rem] font-medium text-muted transition-colors duration-150 hover:border-outline-strong hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:mx-2"
                    >
                      <Plus
                        aria-hidden="true"
                        className="size-3.5"
                        strokeWidth={2}
                      />
                      Add
                    </button>
                  </section>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
