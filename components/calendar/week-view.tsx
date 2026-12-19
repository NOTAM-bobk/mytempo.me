import type { CSSProperties } from "react";
import { getDayItems } from "@/components/calendar/calendar-items";
import {
  DayMetricsCell,
  DayMetricsLegend,
} from "@/components/calendar/day-metrics";
import {
  DraggableEventItem,
  useDayDropTarget,
} from "@/components/calendar/calendar-dnd";
import { WeeklySummary } from "@/components/calendar/weekly-summary";
import { SPORT_COLORS } from "@/components/ui/sport-mark";
import { getWeekDays, summarizeWeek } from "@/lib/calendar";
import {
  formatDayLong,
  formatDayNumber,
  formatWeekdayShort,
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

/** Completed session block laid over a day cell. */
function WeekActivityBlock({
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

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={ariaLabel}
      title={ariaLabel}
      style={sportStyle(SPORT_COLORS[group])}
      className="pointer-events-auto relative z-10 block w-full min-w-0 rounded-md text-left focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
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
          "hidden min-w-0 overflow-hidden rounded-md border sm:flex",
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
        <span className="min-w-0 flex-1 px-1.5 py-1.5 lg:px-2">
          <span className="block truncate text-[0.75rem] font-medium leading-tight text-on-surface">
            {activity.name}
          </span>
          <span className="tnum mt-1 flex min-w-0 flex-wrap items-center gap-x-1.5 text-[0.66rem] leading-none text-muted">
            {limited ? (
              <span>Limited data</span>
            ) : (
              <>
                {time ? <span className="hidden xl:inline">{time}</span> : null}
                {duration ? <span>{duration}</span> : null}
                {distance ? (
                  <span className="hidden lg:inline">{distance}</span>
                ) : null}
              </>
            )}
          </span>
        </span>
      </span>
    </button>
  );
}

/** Planned session block laid over a day cell. */
function WeekEventBlock({
  event,
  unitSystem,
  compliance,
  onOpen,
}: {
  event: CalendarEventSummary;
  unitSystem: UnitSystem;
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
  const distance =
    event.plannedDistanceMeters !== null
      ? formatDistanceShort(event.plannedDistanceMeters, unitSystem)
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

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={ariaLabel}
      title={ariaLabel}
      style={sportStyle(color)}
      className="pointer-events-auto relative z-10 block w-full min-w-0 rounded-md text-left focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
    >
      <span
        aria-hidden="true"
        className="block h-1.5 w-full rounded-full border border-dashed border-[color:color-mix(in_oklab,var(--sport)_75%,transparent)] sm:hidden"
      />
      <span
        aria-hidden="true"
        className="hidden min-w-0 overflow-hidden rounded-md border border-dashed border-[color:color-mix(in_oklab,var(--sport)_45%,transparent)] sm:flex"
      >
        <span className="w-[3px] shrink-0 bg-[color:color-mix(in_oklab,var(--sport)_55%,transparent)]" />
        <span className="min-w-0 flex-1 px-1.5 py-1.5 lg:px-2">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="block min-w-0 flex-1 truncate text-[0.75rem] font-medium leading-tight text-on-surface">
              {event.name}
            </span>
            {dot ? (
              <span
                className={cn("size-1.5 shrink-0 rounded-full", dot)}
              />
            ) : null}
          </span>
          <span className="tnum mt-1 flex min-w-0 flex-wrap items-center gap-x-1.5 text-[0.66rem] leading-none text-muted">
            {isNote ? (
              <span>Note</span>
            ) : (
              <>
                <span>{time ?? "All day"}</span>
                {duration ? (
                  <span className="hidden xl:inline">{duration}</span>
                ) : null}
                {distance ? (
                  <span className="hidden 2xl:inline">{distance}</span>
                ) : null}
              </>
            )}
          </span>
        </span>
      </span>
    </button>
  );
}

function WeekDayCell({
  day,
  todayKey,
  activities,
  events,
  metrics,
  complianceByEvent,
  unitSystem,
  onSelectDay,
  hasSportFilters,
}: {
  day: DateKey;
  todayKey: DateKey;
  activities: readonly ActivitySummary[];
  events: readonly CalendarEventSummary[];
  metrics: DayMetrics | null;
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
        "group relative flex min-h-[10.5rem] min-w-0 flex-col border-r border-outline last:border-r-0 sm:min-h-[21rem]",
        isToday && "bg-[color-mix(in_oklab,var(--primary)_4%,transparent)]",
        isOver &&
          "bg-secondary-container/30 ring-2 ring-inset ring-secondary/60",
      )}
    >
      <button
        type="button"
        onClick={() => onSelectDay(day)}
        aria-label={`Open ${dayLabel}`}
        className="absolute inset-0 z-0 rounded-none focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-primary"
      />
      <div className="pointer-events-none relative z-0 flex flex-1 flex-col gap-1 px-1 pb-2 pt-2 sm:gap-1.5 sm:px-2 sm:pb-3 sm:pt-2.5">
        {items.length > 0 ? (
          items.map((item) =>
            item.kind === "activity" ? (
              <WeekActivityBlock
                key={`activity-${item.activity.id}`}
                activity={item.activity}
                unitSystem={unitSystem}
                onOpen={() => onSelectDay(day)}
              />
            ) : isManageableEvent(item.event) ? (
              <DraggableEventItem
                key={`event-${item.event.id}`}
                event={item.event}
                day={day}
              >
                <WeekEventBlock
                  event={item.event}
                  unitSystem={unitSystem}
                  compliance={complianceByEvent.get(item.event.id)}
                  onOpen={() => onSelectDay(day)}
                />
              </DraggableEventItem>
            ) : (
              <WeekEventBlock
                key={`event-${item.event.id}`}
                event={item.event}
                unitSystem={unitSystem}
                compliance={complianceByEvent.get(item.event.id)}
                onOpen={() => onSelectDay(day)}
              />
            ),
          )
        ) : hasSportFilters ? (
          <span
            aria-hidden="true"
            className="hidden px-1 pt-0.5 text-[0.68rem] text-muted sm:block"
          >
            No match
          </span>
        ) : null}
        {metrics ? (
          <div className="mx-0.5 mt-auto border-t border-outline/70 pt-1.5">
            <DayMetricsCell metrics={metrics} />
          </div>
        ) : null}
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
  metricsByDate,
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
  metricsByDate: ReadonlyMap<DateKey, DayMetrics>;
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
  const hasMetrics = weekDays.some((day) => metricsByDate.has(day));

  return (
    <>
      <WeeklySummary
        summary={summary}
        activities={visibleActivities}
        unitSystem={unitSystem}
        hasSportFilters={hasSportFilters}
        onClearFilters={onClearFilters}
      />

      <div className="grid grid-cols-7 border-b border-outline bg-surface-muted/40">
        {weekDays.map((day) => {
          const isToday = day === todayKey;
          return (
            <div
              key={day}
              className="flex min-w-0 flex-col items-center gap-0.5 border-r border-outline px-1 py-2 last:border-r-0 sm:flex-row sm:items-baseline sm:justify-start sm:gap-1.5 sm:gap-1.5 sm:px-3"
            >
              <span className="text-[0.65rem] font-medium leading-none text-muted sm:text-[0.7rem]">
                {formatWeekdayShort(day)}
              </span>
              <span
                className={cn(
                  "tnum grid size-6 place-items-center rounded-full text-[0.8rem] font-semibold leading-none sm:size-7 sm:text-[0.85rem]",
                  isToday
                    ? "bg-primary text-on-primary"
                    : "text-on-surface",
                )}
              >
                {formatDayNumber(day)}
              </span>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-7">
        {weekDays.map((day) => (
          <WeekDayCell
            key={day}
            day={day}
            todayKey={todayKey}
            activities={activitiesByDate.get(day) ?? []}
            events={eventsByDate.get(day) ?? []}
            metrics={metricsByDate.get(day) ?? null}
            complianceByEvent={complianceByEvent}
            unitSystem={unitSystem}
            onSelectDay={onSelectDay}
            hasSportFilters={hasSportFilters}
          />
        ))}
      </div>

      {hasMetrics ? (
        <div className="border-t border-outline px-4 py-2.5 sm:px-5 xl:hidden">
          <DayMetricsLegend />
        </div>
      ) : null}

      <p
        aria-hidden="true"
        className="border-t border-outline px-4 py-2.5 text-center text-[0.7rem] text-muted sm:hidden"
      >
        Swipe left or right to change week.
      </p>
    </>
  );
}
