import {
  ActivityChip,
  PlannedEventChip,
  getDayItems,
} from "@/components/calendar/calendar-items";
import {
  DraggableEventItem,
  useDayDropTarget,
} from "@/components/calendar/calendar-dnd";
import { WeeklySummary } from "@/components/calendar/weekly-summary";
import { getWeekDays, summarizeWeek } from "@/lib/calendar";
import {
  formatDayLong,
  formatDayNumber,
  formatMonthShort,
  formatWeekdayShort,
} from "@/lib/calendar-format";
import type { DateKey } from "@/lib/date-keys";
import type {
  ActivitySummary,
  CalendarEventSummary,
} from "@/lib/intervals/types";
import {
  isManageableEvent,
  type EventCompliance,
} from "@/lib/planning";
import type { UnitSystem } from "@/lib/units";
import { cn } from "@/lib/utils";

function WeekDayRow({
  day,
  todayKey,
  activities,
  events,
  complianceByEvent,
  unitSystem,
  onSelectDay,
  hasSportFilters,
}: {
  day: DateKey;
  todayKey: DateKey;
  activities: readonly ActivitySummary[];
  events: readonly CalendarEventSummary[];
  complianceByEvent: ReadonlyMap<string, EventCompliance>;
  unitSystem: UnitSystem;
  onSelectDay: (day: DateKey) => void;
  hasSportFilters: boolean;
}) {
  const { setNodeRef, isOver } = useDayDropTarget(day);
  const items = getDayItems(activities, events);
  const isToday = day === todayKey;
  const dayLabel = formatDayLong(day);

  return (
    <section
      ref={setNodeRef}
      aria-label={dayLabel}
      className={cn(
        "grid grid-cols-[3.5rem_minmax(0,1fr)] gap-2.5 rounded-2xl border p-2.5 transition-colors sm:grid-cols-[4.75rem_minmax(0,1fr)] sm:gap-4 sm:p-3",
        isToday
          ? "border-[color-mix(in_oklab,var(--primary)_38%,var(--outline))] bg-primary-container/20"
          : "border-outline bg-surface-container/20",
        isOver &&
          "border-secondary bg-secondary-container/35 ring-2 ring-secondary/45",
      )}
    >
      <button
        type="button"
        onClick={() => onSelectDay(day)}
        aria-label={`Open ${dayLabel}`}
        className="flex flex-col items-center gap-0.5 self-start rounded-xl px-1 py-1.5 text-center transition-colors hover:bg-surface-container"
      >
        <span className="text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-muted">
          {formatWeekdayShort(day)}
        </span>
        <span
          className={cn(
            "tnum grid size-9 place-items-center rounded-full text-[1.05rem] font-semibold",
            isToday ? "bg-primary text-on-primary" : "text-on-surface",
          )}
        >
          {formatDayNumber(day)}
        </span>
        <span
          className={cn(
            "text-[0.62rem] font-semibold leading-none",
            isToday ? "text-primary" : "text-muted",
          )}
        >
          {isToday ? "Today" : formatMonthShort(day)}
        </span>
      </button>

      <div className="flex min-w-0 flex-col gap-2">
        {items.length > 0 ? (
          items.map((item) =>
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
          )
        ) : (
          <button
            type="button"
            onClick={() => onSelectDay(day)}
            className="flex min-h-12 flex-1 items-center justify-between gap-2 rounded-2xl border border-dashed border-outline px-3 text-left text-sm text-muted transition-colors hover:bg-surface-container/60 hover:text-on-surface"
          >
            <span>
              {hasSportFilters ? "No matching sessions" : "Rest day"}
            </span>
            <span className="text-xs font-medium">Open day</span>
          </button>
        )}
      </div>
    </section>
  );
}

export function WeekView({
  anchorKey,
  todayKey,
  weekStartsOn,
  activitiesByDate,
  eventsByDate,
  visibleActivities,
  visibleEvents,
  complianceByEvent,
  unitSystem,
  onSelectDay,
  onClearFilters,
  hasSportFilters,
}: {
  anchorKey: DateKey;
  todayKey: DateKey;
  weekStartsOn: 0 | 1;
  activitiesByDate: ReadonlyMap<DateKey, ActivitySummary[]>;
  eventsByDate: ReadonlyMap<DateKey, CalendarEventSummary[]>;
  visibleActivities: readonly ActivitySummary[];
  visibleEvents: readonly CalendarEventSummary[];
  complianceByEvent: ReadonlyMap<string, EventCompliance>;
  unitSystem: UnitSystem;
  onSelectDay: (day: DateKey) => void;
  onClearFilters: () => void;
  hasSportFilters: boolean;
}) {
  const weekDays = getWeekDays(anchorKey, weekStartsOn);
  const weekStart = weekDays[0] ?? anchorKey;
  const summary = summarizeWeek(visibleActivities, visibleEvents, weekStart);

  return (
    <>
      <WeeklySummary
        summary={summary}
        activities={visibleActivities}
        unitSystem={unitSystem}
        hasSportFilters={hasSportFilters}
        onClearFilters={onClearFilters}
      />

      <div className="p-4 sm:p-6">
        <div className="space-y-2.5">
          {weekDays.map((day) => (
            <WeekDayRow
              key={day}
              day={day}
              todayKey={todayKey}
              activities={activitiesByDate.get(day) ?? []}
              events={eventsByDate.get(day) ?? []}
              complianceByEvent={complianceByEvent}
              unitSystem={unitSystem}
              onSelectDay={onSelectDay}
              hasSportFilters={hasSportFilters}
            />
          ))}
        </div>

        <p
          aria-hidden="true"
          className="mt-4 text-center text-xs text-muted sm:hidden"
        >
          Swipe left or right to change week.
        </p>
      </div>
    </>
  );
}
