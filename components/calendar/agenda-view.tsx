import { useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  ActivityChip,
  PlannedEventChip,
  getDayItems,
} from "@/components/calendar/calendar-items";
import {
  DraggableEventItem,
  useDayDropTarget,
} from "@/components/calendar/calendar-dnd";
import { DayMetricsInline } from "@/components/calendar/day-metrics";
import { Button } from "@/components/ui/button";
import { MascotBadge } from "@/components/ui/mascot";
import { PullRefreshIndicator } from "@/components/ui/pull-refresh-indicator";
import { usePullToRefresh } from "@/hooks/use-pull-to-refresh";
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
import { addDays, diffDays, type DateKey } from "@/lib/date-keys";
import type { DayMetrics } from "@/lib/day-metrics";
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
  metrics,
  complianceByEvent,
  unitSystem,
  onSelectDay,
  inverted,
}: {
  day: DateKey;
  todayKey: DateKey;
  activities: readonly ActivitySummary[];
  events: readonly CalendarEventSummary[];
  metrics: DayMetrics | null;
  complianceByEvent: ReadonlyMap<string, EventCompliance>;
  unitSystem: UnitSystem;
  onSelectDay: (day: DateKey) => void;
  inverted: boolean;
}) {
  const { setNodeRef, isOver } = useDayDropTarget(day);
  const items = getDayItems(activities, events);
  const isToday = day === todayKey;
  const dayLabel = formatDayLong(day);

  return (
    <li
      ref={setNodeRef}
      data-agenda-day={day}
      className={cn(
        "relative px-4 py-4 transition-colors sm:px-5",
        isToday &&
          "bg-[color-mix(in_oklab,var(--primary)_5%,transparent)]",
        isOver && "bg-secondary-container/35 ring-2 ring-inset ring-secondary/50",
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
        aria-label={`Open day insights for ${dayLabel}`}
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
            {formatDayShort(day, day.slice(0, 4) !== todayKey.slice(0, 4))}
          </span>
          {isToday ? (
            <span className="text-xs font-medium text-primary">Today</span>
          ) : null}
        </span>
        {inverted ? (
          <ChevronLeft
            aria-hidden="true"
            className="size-4 shrink-0 text-muted transition-colors group-hover:text-on-surface"
          />
        ) : (
          <ChevronRight
            aria-hidden="true"
            className="size-4 shrink-0 text-muted transition-colors group-hover:text-on-surface"
          />
        )}
      </button>

      {metrics ? <DayMetricsInline metrics={metrics} className="mt-2" /> : null}

      <div className="mt-2.5 flex flex-col gap-2">
        {items.map((item) =>
          item.kind === "activity" ? (
            <ActivityChip
              key={`activity-${item.activity.id}`}
              activity={item.activity}
              unitSystem={unitSystem}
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
  metricsByDate,
  visibleActivities,
  visibleEvents,
  complianceByEvent,
  unitSystem,
  onSelectDay,
  onOpenWeek,
  onClearFilters,
  onRefresh,
  onToday,
  hasSportFilters,
  inverted = false,
}: {
  anchorKey: DateKey;
  todayKey: DateKey;
  calendarWindow: CalendarWindow;
  activitiesByDate: ReadonlyMap<DateKey, ActivitySummary[]>;
  eventsByDate: ReadonlyMap<DateKey, CalendarEventSummary[]>;
  metricsByDate: ReadonlyMap<DateKey, DayMetrics>;
  visibleActivities: readonly ActivitySummary[];
  visibleEvents: readonly CalendarEventSummary[];
  complianceByEvent: ReadonlyMap<string, EventCompliance>;
  unitSystem: UnitSystem;
  onSelectDay: (day: DateKey) => void;
  onOpenWeek: (weekStart: DateKey) => void;
  onClearFilters: () => void;
  onRefresh: () => void | Promise<unknown>;
  onToday: () => void;
  hasSportFilters: boolean;
  inverted?: boolean;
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
    .filter((group) => group.days.length > 0)
    .map((group) =>
      inverted ? { ...group, days: [...group.days].reverse() } : group,
    );
  const orderedGroups = inverted ? [...groups].reverse() : groups;

  // Open the agenda on the week that holds the anchor date (the date picker
  // and the week you came from), not at the top of the month. Without this,
  // switching from Week Dec 14-20 to Agenda landed on Dec 1-6 while the date
  // picker still said Dec 20.
  let focusWeekStart: DateKey | null = null;
  let focusDistance = Number.POSITIVE_INFINITY;
  for (const group of orderedGroups) {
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
  const pull = usePullToRefresh(scrollRef, onRefresh);
  // Open the agenda on today when this month lists it, otherwise on the week
  // that holds the anchor date. This avoids landing on a day below the fold.
  const todayInAgenda = orderedGroups.some((group) =>
    group.days.includes(todayKey),
  );
  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    let stopped = false;
    const scrollToFocus = () => {
      if (stopped || !container.isConnected) return;
      const todayRow = todayInAgenda
        ? container.querySelector<HTMLElement>(
            `[data-agenda-day="${todayKey}"]`,
          )
        : null;
      const section = sectionRefs.current.get(focusWeekStart ?? "");
      const target = todayRow ?? section;
      if (!target) return;
      const top =
        target.getBoundingClientRect().top -
        container.getBoundingClientRect().top +
        container.scrollTop;
      const padding = todayRow ? 8 : 0;
      const next = Math.max(0, top - padding);
      if (Math.abs(container.scrollTop - next) < 1) return;
      container.scrollTop = next;
    };
    const stop = () => {
      stopped = true;
    };
    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(scrollToFocus)
        : null;
    if (observer && container.lastElementChild) {
      observer.observe(container.lastElementChild);
    }
    container.addEventListener("pointerdown", stop, { passive: true });
    container.addEventListener("wheel", stop, { passive: true });
    container.addEventListener("touchstart", stop, { passive: true });
    const frame = window.requestAnimationFrame(scrollToFocus);
    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      container.removeEventListener("pointerdown", stop);
      container.removeEventListener("wheel", stop);
      container.removeEventListener("touchstart", stop);
    };
  }, [focusWeekStart, anchorKey, todayKey, todayInAgenda]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="calendar-scroll-blur flex min-h-0 flex-1 flex-col">
      <div
        ref={scrollRef}
        className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain"
      >
        <PullRefreshIndicator phase={pull.phase} distance={pull.distance} />
        {orderedGroups.length === 0 ? (
          <div className="flex min-h-full flex-col items-center justify-center px-5 py-10 text-center">
            <MascotBadge pose="stretch" size={72} className="mb-4" />
            <h3 className="display-title text-[1.15rem] text-on-surface">
              {hasSportFilters
                ? "No sessions match these sports this month."
                : "No sessions this month."}
            </h3>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {hasSportFilters ? (
                <Button variant="outline" size="sm" onClick={onClearFilters}>
                  Clear sport filters
                </Button>
              ) : null}
              <Button size="sm" onClick={onToday}>
                Go to today
              </Button>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-outline">
            {orderedGroups.map(({ weekStart, groupStart, groupEnd, days, summary }) => (
              <section
                key={weekStart}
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
                    className="inline-flex h-10 shrink-0 items-center gap-1 rounded-lg border border-outline-strong bg-surface px-3.5 text-xs font-medium text-on-surface transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:h-8 sm:px-3"
                  >
                    {inverted ? (
                      <ChevronLeft aria-hidden="true" className="size-3.5" />
                    ) : null}
                    Open week
                    {inverted ? null : (
                      <ChevronRight aria-hidden="true" className="size-3.5" />
                    )}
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
                      metrics={metricsByDate.get(day) ?? null}
                      complianceByEvent={complianceByEvent}
                      unitSystem={unitSystem}
                      onSelectDay={onSelectDay}
                      inverted={inverted}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
      </div>
    </div>
  );
}
