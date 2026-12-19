import type { CSSProperties } from "react";
import { getDayItems, type DayItem } from "@/components/calendar/calendar-items";
import {
  DayMetricsCell,
  DayMetricsLegend,
} from "@/components/calendar/day-metrics";
import {
  DraggableEventItem,
  useDayDropTarget,
} from "@/components/calendar/calendar-dnd";
import { WeeklyBreakdown } from "@/components/calendar/weekly-breakdown";
import { Button } from "@/components/ui/button";
import { SPORT_COLORS } from "@/components/ui/sport-mark";
import {
  getMonthGridDays,
  summarizeWeeks,
  type CalendarWindow,
} from "@/lib/calendar";
import {
  formatDayLong,
  formatDayNumber,
  getEventTimeLabel,
  getLocalTimeLabel,
} from "@/lib/calendar-format";
import type { DateKey } from "@/lib/date-keys";
import type { DayMetrics } from "@/lib/day-metrics";
import type {
  ActivitySummary,
  CalendarEventSummary,
} from "@/lib/intervals/types";
import {
  getComplianceLabel,
  isManageableEvent,
  type ComplianceState,
  type EventCompliance,
} from "@/lib/planning";
import { getSportGroup } from "@/lib/sports";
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

type SportStyle = CSSProperties & { "--sport": string };

function sportStyle(color: string): SportStyle {
  return { "--sport": color };
}

const STATE_DOT: Record<ComplianceState, string | null> = {
  done: "bg-secondary",
  partial: "bg-tertiary",
  missed: "bg-error",
  upcoming: null,
};

function MonthActivityBar({
  activity,
  unitSystem,
  onOpen,
}: {
  activity: ActivitySummary;
  unitSystem: UnitSystem;
  onOpen: () => void;
}) {
  const group = getSportGroup(activity.type);
  const limited = activity.limited;
  const time = getLocalTimeLabel(activity.startDateLocal);
  const duration =
    activity.movingTimeSeconds !== null
      ? formatDurationShort(activity.movingTimeSeconds)
      : null;
  const distance =
    activity.distanceMeters !== null
      ? formatDistanceShort(activity.distanceMeters, unitSystem)
      : null;
  const metaText = limited
    ? "Limited data"
    : [time, duration, distance].filter(Boolean).join(", ");
  const ariaLabel = `${activity.name}${metaText ? `, ${metaText}` : ""}. Open day details`;
  const shortMeta = limited ? "Limited" : duration;

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={ariaLabel}
      title={ariaLabel}
      style={sportStyle(SPORT_COLORS[group])}
      className="pointer-events-auto relative z-10 block w-full min-w-0 rounded-[5px] text-left focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
    >
      <span
        aria-hidden="true"
        className={cn(
          "block h-1.5 w-full rounded-full sm:hidden",
          limited
            ? "border border-dashed border-[color:var(--sport)] bg-transparent"
            : "bg-[color:color-mix(in_oklab,var(--sport)_80%,transparent)]",
        )}
      />
      <span
        aria-hidden="true"
        className={cn(
          "hidden min-w-0 overflow-hidden rounded-[5px] border sm:flex",
          limited
            ? "border-dashed border-[color:color-mix(in_oklab,var(--sport)_45%,transparent)] bg-transparent"
            : "border-transparent bg-[color:color-mix(in_oklab,var(--sport)_9%,transparent)]",
        )}
      >
        <span
          className={cn(
            "w-[3px] shrink-0",
            limited
              ? "bg-[color:color-mix(in_oklab,var(--sport)_45%,transparent)]"
              : "bg-[color:var(--sport)]",
          )}
        />
        <span className="min-w-0 flex-1 px-1.5 py-1">
          <span className="block truncate text-[0.7rem] font-medium leading-tight text-on-surface">
            {activity.name}
          </span>
          {shortMeta ? (
            <span className="tnum mt-0.5 block truncate text-[0.6rem] leading-tight text-muted">
              {shortMeta}
            </span>
          ) : null}
        </span>
      </span>
    </button>
  );
}

function MonthEventBar({
  event,
  compliance,
  onOpen,
}: {
  event: CalendarEventSummary;
  compliance?: EventCompliance;
  onOpen: () => void;
}) {
  const isNote = event.category === "NOTE";
  const group = getSportGroup(event.type);
  const time = getEventTimeLabel(event.startDateLocal);
  const state = compliance?.state ?? "upcoming";
  const percent = compliance?.percent ?? null;
  const stateLabel = getComplianceLabel(state, isNote);
  const duration =
    event.plannedTimeSeconds !== null
      ? formatDurationShort(event.plannedTimeSeconds)
      : null;
  const metaText = isNote
    ? "Note"
    : [time ?? "All day", duration].filter(Boolean).join(", ");
  const stateText = isNote
    ? ""
    : `, ${stateLabel.toLowerCase()}${
        percent !== null && state !== "upcoming" ? ` ${percent} percent` : ""
      }`;
  const ariaLabel = `${event.name}${stateText}, ${metaText}. Open day details`;
  const color = isNote ? "var(--sport-other)" : SPORT_COLORS[group];
  const dot = isNote ? null : STATE_DOT[state];
  const shortMeta = isNote ? "Note" : (time ?? "All day");

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={ariaLabel}
      title={ariaLabel}
      style={sportStyle(color)}
      className="pointer-events-auto relative z-10 block w-full min-w-0 rounded-[5px] text-left focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
    >
      <span
        aria-hidden="true"
        className="block h-1.5 w-full rounded-full border border-dashed border-[color:color-mix(in_oklab,var(--sport)_75%,transparent)] sm:hidden"
      />
      <span
        aria-hidden="true"
        className="hidden min-w-0 overflow-hidden rounded-[5px] border border-dashed border-[color:color-mix(in_oklab,var(--sport)_45%,transparent)] sm:flex"
      >
        <span className="w-[3px] shrink-0 bg-[color:color-mix(in_oklab,var(--sport)_55%,transparent)]" />
        <span className="min-w-0 flex-1 px-1.5 py-1">
          <span className="flex min-w-0 items-center gap-1">
            <span className="block min-w-0 flex-1 truncate text-[0.7rem] font-medium leading-tight text-on-surface">
              {event.name}
            </span>
            {dot ? (
              <span className={cn("size-1.5 shrink-0 rounded-full", dot)} />
            ) : null}
          </span>
          <span className="tnum mt-0.5 block truncate text-[0.6rem] leading-tight text-muted">
            {shortMeta}
          </span>
        </span>
      </span>
    </button>
  );
}

function MonthDayCell({
  day,
  inMonth,
  isToday,
  items,
  metrics,
  complianceByEvent,
  unitSystem,
  onSelectDay,
}: {
  day: DateKey;
  inMonth: boolean;
  isToday: boolean;
  items: readonly DayItem[];
  metrics: DayMetrics | null;
  complianceByEvent: ReadonlyMap<string, EventCompliance>;
  unitSystem: UnitSystem;
  onSelectDay: (day: DateKey) => void;
}) {
  const { setNodeRef, isOver } = useDayDropTarget(day);
  const activityCount = items.filter((item) => item.kind === "activity").length;
  const eventCount = items.length - activityCount;
  const countLabel =
    items.length === 0
      ? "no sessions"
      : `${activityCount} completed, ${eventCount} planned`;
  const ariaLabel = `Open ${formatDayLong(day)}, ${countLabel}`;
  const open = () => onSelectDay(day);
  const shown = items.slice(0, 2);
  const hiddenCount = items.length - shown.length;

  return (
    <section
      ref={setNodeRef}
      aria-label={formatDayLong(day)}
      className={cn(
        "relative flex min-h-[10.5rem] min-w-0 flex-col border-r border-b border-outline [&:nth-child(7n)]:border-r-0 [&:nth-last-child(-n+7)]:border-b-0 sm:min-h-[9rem]",
        inMonth ? "bg-surface" : "bg-surface-muted/50",
        isToday &&
          inMonth &&
          "bg-[color-mix(in_oklab,var(--primary)_4%,transparent)]",
        isOver &&
          "bg-secondary-container/30 ring-2 ring-inset ring-secondary/60",
      )}
    >
      <button
        type="button"
        onClick={open}
        aria-label={ariaLabel}
        className="absolute inset-0 z-0 rounded-none focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-primary"
      />
      <div className="pointer-events-none relative z-0 flex items-center px-1 pt-1.5 sm:px-2">
        <span
          aria-hidden="true"
          className={cn(
            "tnum grid size-6 place-items-center rounded-full text-[0.72rem] leading-none",
            isToday
              ? "bg-primary font-semibold text-on-primary"
              : inMonth
                ? "font-medium text-on-surface"
                : "text-muted",
          )}
        >
          {formatDayNumber(day)}
        </span>
      </div>

      {items.length > 0 ? (
        <div className="pointer-events-none relative z-0 mt-0.5 flex min-w-0 flex-1 flex-col gap-1 px-1 pb-1.5 sm:px-2 sm:pb-2">
          {shown.map((item) =>
            item.kind === "activity" ? (
              <MonthActivityBar
                key={`activity-${item.activity.id}`}
                activity={item.activity}
                unitSystem={unitSystem}
                onOpen={open}
              />
            ) : isManageableEvent(item.event) ? (
              <DraggableEventItem
                key={`event-${item.event.id}`}
                event={item.event}
                day={day}
              >
                <MonthEventBar
                  event={item.event}
                  compliance={complianceByEvent.get(item.event.id)}
                  onOpen={open}
                />
              </DraggableEventItem>
            ) : (
              <MonthEventBar
                key={`event-${item.event.id}`}
                event={item.event}
                compliance={complianceByEvent.get(item.event.id)}
                onOpen={open}
              />
            ),
          )}
          {hiddenCount > 0 ? (
            <button
              type="button"
              onClick={open}
              aria-label={`${hiddenCount} more on ${formatDayLong(day)}`}
              className="pointer-events-auto relative z-10 w-fit rounded-sm px-0.5 text-left text-[0.66rem] font-medium leading-tight text-muted transition-colors hover:text-on-surface"
            >
              <span className="hidden sm:inline">+{hiddenCount} more</span>
              <span aria-hidden="true" className="sm:hidden">
                +{hiddenCount}
              </span>
            </button>
          ) : null}
        </div>
      ) : null}

      {metrics ? (
        <div className="pointer-events-none relative z-0 mt-auto px-1 pb-1.5 sm:px-2 sm:pb-2">
          <DayMetricsCell
            metrics={metrics}
            className="border-t border-outline/70 pt-1.5"
          />
        </div>
      ) : null}
    </section>
  );
}

export function MonthView({
  anchorKey,
  todayKey,
  weekStartsOn,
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
  onToday,
  hasSportFilters,
}: {
  anchorKey: DateKey;
  todayKey: DateKey;
  weekStartsOn: 0 | 1;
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
  onToday: () => void;
  hasSportFilters: boolean;
}) {
  const days = getMonthGridDays(anchorKey, weekStartsOn);
  const anchorMonth = anchorKey.slice(0, 7);
  const summaries = summarizeWeeks(
    visibleActivities,
    visibleEvents,
    calendarWindow.weeks,
  );
  const weekdayLabels = Array.from(
    { length: 7 },
    (_, index) => WEEKDAY_NAMES[(weekStartsOn + index) % 7],
  );
  const hasAnyItems = days.some(
    (day) =>
      (activitiesByDate.get(day)?.length ?? 0) +
        (eventsByDate.get(day)?.length ?? 0) >
      0,
  );
  const hasMetrics = days.some((day) => metricsByDate.has(day));
  const todayInView =
    todayKey >= calendarWindow.visibleStart &&
    todayKey <= calendarWindow.visibleEnd;

  return (
    <>
      <div className="grid grid-cols-7 border-b border-outline bg-surface-muted/40">
        {weekdayLabels.map((label) => (
          <span
            key={label}
            className="py-2 text-center text-[0.68rem] font-medium text-muted"
          >
            {label}
          </span>
        ))}
      </div>

      <div className="grid grid-cols-7">
        {days.map((day) => {
          const items = getDayItems(
            activitiesByDate.get(day) ?? [],
            eventsByDate.get(day) ?? [],
          );
          return (
            <MonthDayCell
              key={day}
              day={day}
              inMonth={day.slice(0, 7) === anchorMonth}
              isToday={day === todayKey}
              items={items}
              metrics={metricsByDate.get(day) ?? null}
              complianceByEvent={complianceByEvent}
              unitSystem={unitSystem}
              onSelectDay={onSelectDay}
            />
          );
        })}
      </div>

      {hasAnyItems ? (
        <>
          <WeeklyBreakdown
            summaries={summaries}
            todayKey={todayKey}
            unitSystem={unitSystem}
            onOpenWeek={onOpenWeek}
          />
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 border-t border-outline px-4 py-2.5 text-[0.7rem] leading-relaxed text-muted sm:px-5">
            {hasMetrics ? (
              <DayMetricsLegend className="w-full xl:hidden" />
            ) : null}
            <span>
              Filled bars are completed sessions. Dashed bars are planned.
            </span>
            {hasSportFilters ? (
              <button
                type="button"
                onClick={onClearFilters}
                className="font-medium text-on-surface underline decoration-outline-strong underline-offset-4 transition-colors hover:decoration-primary"
              >
                Clear sport filters
              </button>
            ) : null}
          </div>
        </>
      ) : (
        <div className="border-t border-outline px-4 py-8 text-center sm:px-5">
          <p className="text-sm font-medium text-on-surface">
            {hasSportFilters
              ? "No sessions match these sports."
              : "No sessions this month."}
          </p>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted">
            {hasSportFilters
              ? "Clear the sport filter to see all sports."
              : "Pick another month, or open any day to check its wellness entry."}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {hasSportFilters ? (
              <Button variant="outline" size="sm" onClick={onClearFilters}>
                Clear sport filters
              </Button>
            ) : null}
            {!todayInView ? (
              <Button size="sm" onClick={onToday}>
                Go to today
              </Button>
            ) : null}
          </div>
          {hasMetrics ? (
            <DayMetricsLegend className="mt-5 justify-center xl:hidden" />
          ) : null}
        </div>
      )}
    </>
  );
}
