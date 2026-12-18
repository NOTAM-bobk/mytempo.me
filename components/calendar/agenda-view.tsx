import { CalendarDays, ChevronRight } from "lucide-react";
import {
  ActivityChip,
  PlannedEventChip,
  getDayItems,
} from "@/components/calendar/calendar-items";
import {
  DraggableEventItem,
  useDayDropTarget,
} from "@/components/calendar/calendar-dnd";
import { Button } from "@/components/ui/button";
import {
  getMonthDays,
  summarizeRange,
  type CalendarWindow,
} from "@/lib/calendar";
import {
  formatDateRange,
  formatDayLong,
  formatDayShort,
} from "@/lib/calendar-format";
import { addDays, type DateKey } from "@/lib/date-keys";
import type {
  ActivitySummary,
  CalendarEventSummary,
} from "@/lib/intervals/types";
import {
  isManageableEvent,
  type EventCompliance,
} from "@/lib/planning";
import {
  formatDistanceShort,
  formatDurationShort,
  formatElevation,
  type UnitSystem,
} from "@/lib/units";
import { cn } from "@/lib/utils";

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

function AgendaDay({
  day,
  todayKey,
  activities,
  events,
  complianceByEvent,
  unitSystem,
  onSelectDay,
}: {
  day: DateKey;
  todayKey: DateKey;
  activities: readonly ActivitySummary[];
  events: readonly CalendarEventSummary[];
  complianceByEvent: ReadonlyMap<string, EventCompliance>;
  unitSystem: UnitSystem;
  onSelectDay: (day: DateKey) => void;
}) {
  const { setNodeRef, isOver } = useDayDropTarget(day);
  const items = getDayItems(activities, events);
  const isToday = day === todayKey;
  const dayLabel = formatDayLong(day);

  return (
    <li
      ref={setNodeRef}
      className={cn(
        "px-4 py-4 transition-colors sm:px-6",
        isOver && "rounded-2xl bg-secondary-container/35 ring-2 ring-inset ring-secondary/50",
      )}
    >
      <button
        type="button"
        onClick={() => onSelectDay(day)}
        aria-label={`Open ${dayLabel}`}
        className="group flex w-full items-center justify-between gap-2 rounded-lg py-0.5 text-left"
      >
        <span className="inline-flex flex-wrap items-center gap-2">
          <span
            className={cn(
              "text-sm font-semibold",
              isToday ? "text-primary" : "text-on-surface",
            )}
          >
            {formatDayShort(day, day.slice(0, 4) !== todayKey.slice(0, 4))}
          </span>
          {isToday ? (
            <span className="rounded-full bg-primary-container px-2 py-0.5 text-[0.62rem] font-semibold uppercase leading-none tracking-wide text-on-primary-container">
              Today
            </span>
          ) : null}
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-muted transition-colors group-hover:text-on-surface">
          Open day
          <ChevronRight
            aria-hidden="true"
            className="size-3.5 transition-transform group-hover:translate-x-0.5"
          />
        </span>
      </button>

      <div className="mt-2.5 flex flex-col gap-2">
        {items.map((item) =>
          item.kind === "activity" ? (
            <ActivityChip
              key={`activity-${item.activity.id}`}
              activity={item.activity}
              unitSystem={unitSystem}
              onOpenDay={() => onSelectDay(day)}
            />
          ) : isManageableEvent(item.event) ? (
            <DraggableEventItem
              key={`event-${item.event.id}`}
              event={item.event}
              day={day}
            >
              <PlannedEventChip
                event={item.event}
                unitSystem={unitSystem}
                compliance={complianceByEvent.get(item.event.id)}
                onOpenDay={() => onSelectDay(day)}
              />
            </DraggableEventItem>
          ) : (
            <PlannedEventChip
              key={`event-${item.event.id}`}
              event={item.event}
              unitSystem={unitSystem}
              compliance={complianceByEvent.get(item.event.id)}
              onOpenDay={() => onSelectDay(day)}
            />
          ),
        )}
      </div>
    </li>
  );
}

export function AgendaView({
  anchorKey,
  todayKey,
  calendarWindow,
  activitiesByDate,
  eventsByDate,
  visibleActivities,
  visibleEvents,
  complianceByEvent,
  unitSystem,
  onSelectDay,
  onOpenWeek,
  onClearFilters,
  onToday,
  hasSportFilters,
}: {
  anchorKey: DateKey;
  todayKey: DateKey;
  calendarWindow: CalendarWindow;
  activitiesByDate: ReadonlyMap<DateKey, ActivitySummary[]>;
  eventsByDate: ReadonlyMap<DateKey, CalendarEventSummary[]>;
  visibleActivities: readonly ActivitySummary[];
  visibleEvents: readonly CalendarEventSummary[];
  complianceByEvent: ReadonlyMap<string, EventCompliance>;
  unitSystem: UnitSystem;
  onSelectDay: (day: DateKey) => void;
  onOpenWeek: (weekStart: DateKey) => void;
  onClearFilters: () => void;
  onToday: () => void;
  hasSportFilters: boolean;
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
          (activitiesByDate.get(day)?.length ?? 0) +
            (eventsByDate.get(day)?.length ?? 0) >
          0
        );
      });
      return {
        weekStart,
        groupStart,
        groupEnd,
        days,
        // Only sum the days this agenda lists, so a leading partial week
        // does not include sessions from the previous month.
        summary: summarizeRange(
          visibleActivities,
          visibleEvents,
          groupStart,
          groupEnd,
        ),
      };
    })
    .filter((group) => group.days.length > 0);

  if (groups.length === 0) {
    return (
      <div className="flex flex-col items-center border-t border-outline px-5 py-12 text-center sm:px-6 sm:py-16">
        <div className="grid size-14 place-items-center rounded-2xl bg-primary-container text-on-primary-container">
          <CalendarDays aria-hidden="true" className="size-6" />
        </div>
        <h3 className="display-title mt-4 text-[1.45rem] text-on-surface">
          {hasSportFilters
            ? "No matching sessions this month"
            : "Nothing on the calendar this month"}
        </h3>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
          {hasSportFilters
            ? "Clear the sport filter or pick another sport to see what you did this month."
            : "No sessions or plans are logged for this month. Choose another month or jump back to today."}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          {hasSportFilters ? (
            <Button variant="outline" onClick={onClearFilters}>
              Clear sport filters
            </Button>
          ) : null}
          <Button onClick={onToday}>
            <CalendarDays aria-hidden="true" className="size-4" />
            Go to today
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="divide-y divide-outline border-t border-outline">
      {groups.map(({ weekStart, groupStart, groupEnd, days, summary }) => (
        <section
          key={weekStart}
          aria-label={formatDateRange(groupStart, groupEnd)}
        >
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 bg-surface-container/30 px-4 py-3.5 sm:px-6">
            <div className="min-w-0">
              <p className="text-[0.66rem] font-semibold uppercase tracking-[0.12em] text-muted">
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
                  value={formatDistanceShort(summary.distanceMeters, unitSystem)}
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
                  label="Elevation"
                  value={formatElevation(summary.elevationMeters, unitSystem)}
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
              className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full border border-outline px-3.5 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container"
            >
              Open week
              <ChevronRight aria-hidden="true" className="size-3.5" />
            </button>
          </div>

          <ul className="divide-y divide-outline">
            {days.map((day) => (
              <AgendaDay
                key={day}
                day={day}
                todayKey={todayKey}
                activities={activitiesByDate.get(day) ?? []}
                events={eventsByDate.get(day) ?? []}
                complianceByEvent={complianceByEvent}
                unitSystem={unitSystem}
                onSelectDay={onSelectDay}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
