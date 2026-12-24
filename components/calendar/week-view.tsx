"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import {
  ActivityChip,
  PlannedEventChip,
  getDayItems,
  type DayItem,
} from "@/components/calendar/calendar-items";
import { DayMetricsCell, DayMetricsInline } from "@/components/calendar/day-metrics";
import {
  DraggableEventItem,
  useDayDropTarget,
} from "@/components/calendar/calendar-dnd";
import { SPORT_COLORS } from "@/components/ui/sport-mark";
import { PullRefreshIndicator } from "@/components/ui/pull-refresh-indicator";
import { usePullToRefresh } from "@/hooks/use-pull-to-refresh";
import { getWeekDays } from "@/lib/calendar";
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

/**
 * Vertical time scale for Week view: every hour gets the same height, so a
 * 30-minute spin and a 4-hour ride look proportional. The full day scrolls
 * inside the panel instead of squeezing everything into a fixed card.
 */
const HOUR_HEIGHT = 56;
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const DAY_HEIGHT = HOURS.length * HOUR_HEIGHT;
const ALL_DAY_LANE_CLASS = "h-[5.5rem]";
const MIN_TIMED_MINUTES = 20;
const DEFAULT_TIMED_MINUTES = 60;
const COMPACT_BLOCK_HEIGHT = 38;

const STATE_DOT: Record<ComplianceState, string | null> = {
  done: "bg-secondary",
  partial: "bg-tertiary",
  missed: "bg-error",
  upcoming: null,
};

function formatHourLabel(hour: number): string {
  if (hour === 0) return "12 AM";
  if (hour === 12) return "12 PM";
  return hour < 12 ? `${hour} AM` : `${hour - 12} PM`;
}

/** Local clock minutes for a timed entry. Midnight counts as all-day. */
function localStartMinutes(value: string | null | undefined): number | null {
  const match = /^\d{4}-\d{2}-\d{2}[T ](\d{2}):(\d{2})/.exec(
    value?.trim() ?? "",
  );
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isFinite(hours) || hours > 23 || minutes > 59) return null;
  const total = hours * 60 + minutes;
  return total === 0 ? null : total;
}

function itemId(item: DayItem): string {
  return item.kind === "activity"
    ? `activity-${item.activity.id}`
    : `event-${item.event.id}`;
}

function itemStartMinutes(item: DayItem): number | null {
  return item.kind === "activity"
    ? localStartMinutes(item.activity.startDateLocal)
    : localStartMinutes(item.event.startDateLocal);
}

function itemDurationMinutes(item: DayItem): number | null {
  const seconds =
    item.kind === "activity"
      ? item.activity.movingTimeSeconds
      : item.event.plannedTimeSeconds;
  if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) {
    return null;
  }
  return Math.round(seconds / 60);
}

type TimedEntry = {
  key: string;
  item: DayItem;
  start: number;
  end: number;
  lane: number;
  lanes: number;
};

type DayLayout = {
  allDay: DayItem[];
  timed: TimedEntry[];
};

/**
 * Split one day into an all-day lane and timed blocks. Overlapping timed
 * blocks share columns so they never sit on top of each other.
 */
function buildDayLayout(items: readonly DayItem[]): DayLayout {
  const allDay: DayItem[] = [];
  const timed: TimedEntry[] = [];

  for (const item of items) {
    const start = itemStartMinutes(item);
    if (start === null) {
      allDay.push(item);
      continue;
    }
    const rawDuration = itemDurationMinutes(item) ?? DEFAULT_TIMED_MINUTES;
    const duration = Math.min(
      DAY_HEIGHT / HOUR_HEIGHT * 60 - start,
      Math.max(MIN_TIMED_MINUTES, rawDuration),
    );
    timed.push({
      key: itemId(item),
      item,
      start,
      end: start + duration,
      lane: 0,
      lanes: 1,
    });
  }

  timed.sort(
    (a, b) =>
      a.start - b.start || b.end - a.end || a.key.localeCompare(b.key),
  );

  const laidOut: TimedEntry[] = [];
  let cluster: TimedEntry[] = [];
  let clusterEnd = -1;

  function flushCluster() {
    if (cluster.length === 0) return;
    const laneEnds: number[] = [];
    for (const entry of cluster) {
      let lane = laneEnds.findIndex((end) => end <= entry.start);
      if (lane === -1) {
        lane = laneEnds.length;
        laneEnds.push(entry.end);
      } else {
        laneEnds[lane] = entry.end;
      }
      entry.lane = lane;
    }
    const lanes = Math.max(1, laneEnds.length);
    for (const entry of cluster) entry.lanes = lanes;
    laidOut.push(...cluster);
    cluster = [];
  }

  for (const entry of timed) {
    if (cluster.length > 0 && entry.start >= clusterEnd) {
      flushCluster();
      clusterEnd = -1;
    }
    cluster.push(entry);
    clusterEnd = Math.max(clusterEnd, entry.end);
  }
  flushCluster();

  return { allDay, timed: laidOut };
}

/** Completed session block for the all-day lane. */
function WeekActivityBlock({
  activity,
  unitSystem,
}: {
  activity: ActivitySummary;
  unitSystem: UnitSystem;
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
  const ariaLabel = `${activity.name}${metaText ? `, ${metaText}` : ""}. Open activity insights`;

  return (
    <Link
      href={`/activities/${encodeURIComponent(activity.id)}`}
      aria-label={ariaLabel}
      title={ariaLabel}
      style={sportStyle(SPORT_COLORS[group])}
      className="pointer-events-auto relative z-10 block w-full min-w-0 rounded-md text-left focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
    >
      <span
        aria-hidden="true"
        className={cn(
          "flex min-w-0 overflow-hidden rounded-md border",
          limited
            ? "border-dashed border-[color:color-mix(in_oklab,var(--sport)_50%,transparent)] bg-transparent"
            : "border-[color:color-mix(in_oklab,var(--sport)_24%,transparent)] bg-[color:color-mix(in_oklab,var(--sport)_15%,var(--surface))]",
        )}
      >
        <span
          className={cn(
            "w-1 shrink-0",
            limited
              ? "bg-[color:color-mix(in_oklab,var(--sport)_45%,transparent)]"
              : "bg-[color:var(--sport)]",
          )}
        />
        <span className="min-w-0 flex-1 px-1.5 py-1.5 lg:px-2">
          <span className="block truncate text-[0.8rem] font-semibold leading-tight text-on-surface">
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
    </Link>
  );
}

/** Planned session block for the all-day lane. */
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
  const metaText = [time, duration].filter(Boolean).join(", ");
  const stateText = isNote
    ? ""
    : `, ${stateLabel.toLowerCase()}${
        percent !== null && state !== "upcoming" ? ` ${percent} percent` : ""
      }`;
  const coachLabel = event.fromCoach
    ? `From coach ${event.fromCoach.name}`
    : null;
  const ariaLabel = `${event.name}${stateText}${
    coachLabel ? `, ${coachLabel}` : ""
  }${metaText ? `, ${metaText}` : ""}. Open day insights`;
  const color = isNote ? "var(--sport-other)" : SPORT_COLORS[group];
  const dot = isNote ? null : STATE_DOT[state];

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={ariaLabel}
      title={ariaLabel}
      style={sportStyle(color)}
      className="pointer-events-auto relative z-10 block w-full min-w-0 rounded-md text-left focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
    >
      <span
        aria-hidden="true"
        className="flex min-w-0 overflow-hidden rounded-md border border-dashed border-[color:color-mix(in_oklab,var(--sport)_55%,transparent)] bg-[color:color-mix(in_oklab,var(--sport)_7%,var(--surface))]"
      >
        <span className="w-[3px] shrink-0 bg-[color:color-mix(in_oklab,var(--sport)_55%,transparent)]" />
        <span className="min-w-0 flex-1 px-1.5 py-1.5 lg:px-2">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="block min-w-0 flex-1 truncate text-[0.75rem] font-medium leading-tight text-on-surface">
              {event.name}
            </span>
            {dot ? (
              <span className={cn("size-1.5 shrink-0 rounded-full", dot)} />
            ) : null}
          </span>
          {coachLabel ? (
            <span className="mt-0.5 block truncate text-[0.64rem] font-medium leading-tight text-muted">
              {coachLabel}
            </span>
          ) : null}
          <span className="tnum mt-1 flex min-w-0 flex-wrap items-center gap-x-1.5 text-[0.66rem] leading-none text-muted">
            {time ? <span>{time}</span> : null}
            {duration ? (
              <span className="hidden xl:inline">{duration}</span>
            ) : null}
            {distance ? (
              <span className="hidden 2xl:inline">{distance}</span>
            ) : null}
          </span>
        </span>
      </span>
    </button>
  );
}

/** Completed session block placed on the hour grid. */
function WeekTimedActivity({
  activity,
  unitSystem,
  showMeta,
}: {
  activity: ActivitySummary;
  unitSystem: UnitSystem;
  showMeta: boolean;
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
    : [time, duration, distance].filter(Boolean).join(" · ");
  const ariaLabel = `${activity.name}${metaText ? `, ${metaText}` : ""}. Open activity insights`;

  return (
    <Link
      href={`/activities/${encodeURIComponent(activity.id)}`}
      aria-label={ariaLabel}
      title={ariaLabel}
      style={sportStyle(SPORT_COLORS[group])}
      className={cn(
        "pointer-events-auto flex h-full w-full min-w-0 overflow-hidden rounded-md border text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
        limited
          ? "border-dashed border-[color:color-mix(in_oklab,var(--sport)_55%,transparent)] bg-surface"
          : "border-[color:color-mix(in_oklab,var(--sport)_28%,transparent)] bg-[color:color-mix(in_oklab,var(--sport)_15%,var(--surface))]",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "w-1 shrink-0",
          limited
            ? "bg-[color:color-mix(in_oklab,var(--sport)_45%,transparent)]"
            : "bg-[color:var(--sport)]",
        )}
      />
      <span className="min-w-0 flex-1 px-1.5 py-1 lg:px-2">
        <span className="block truncate text-[0.72rem] font-semibold leading-tight text-on-surface">
          {activity.name}
        </span>
        {showMeta && metaText ? (
          <span className="tnum mt-0.5 block truncate text-[0.62rem] leading-tight text-muted">
            {metaText}
          </span>
        ) : null}
      </span>
    </Link>
  );
}

/** Planned session block placed on the hour grid. */
function WeekTimedEvent({
  event,
  unitSystem,
  compliance,
  onOpen,
  showMeta,
}: {
  event: CalendarEventSummary;
  unitSystem: UnitSystem;
  compliance?: EventCompliance;
  onOpen: () => void;
  showMeta: boolean;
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
  const metaText = [time, duration, distance].filter(Boolean).join(" · ");
  const stateText = isNote
    ? ""
    : `, ${stateLabel.toLowerCase()}${
        percent !== null && state !== "upcoming" ? ` ${percent} percent` : ""
      }`;
  const coachLabel = event.fromCoach
    ? `From coach ${event.fromCoach.name}`
    : null;
  const ariaLabel = `${event.name}${stateText}${
    coachLabel ? `, ${coachLabel}` : ""
  }${metaText ? `, ${metaText}` : ""}. Open day insights`;
  const color = isNote ? "var(--sport-other)" : SPORT_COLORS[group];
  const dot = isNote ? null : STATE_DOT[state];

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={ariaLabel}
      title={ariaLabel}
      style={sportStyle(color)}
      className="pointer-events-auto flex h-full w-full min-w-0 overflow-hidden rounded-md border border-dashed border-[color:color-mix(in_oklab,var(--sport)_55%,transparent)] bg-[color:color-mix(in_oklab,var(--sport)_9%,var(--surface))] text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
    >
      <span className="w-1 shrink-0 bg-[color:color-mix(in_oklab,var(--sport)_55%,transparent)]" />
      <span className="min-w-0 flex-1 px-1.5 py-1 lg:px-2">
        <span className="flex min-w-0 items-center gap-1">
          <span className="block min-w-0 flex-1 truncate text-[0.72rem] font-medium leading-tight text-on-surface">
            {event.name}
          </span>
                    {dot ? (
            <span className={cn("size-1.5 shrink-0 rounded-full", dot)} />
          ) : null}
        </span>
        {showMeta && coachLabel ? (
          <span className="mt-0.5 block truncate text-[0.62rem] font-medium leading-tight text-muted">
            {coachLabel}
          </span>
        ) : null}
        {showMeta && metaText ? (
          <span className="tnum mt-0.5 block truncate text-[0.62rem] leading-tight text-muted">
            {metaText}
          </span>
        ) : null}
      </span>
    </button>
  );
}




function WeekTimedSlot({
  entry,
  day,
  unitSystem,
  complianceByEvent,
  onSelectDay,
}: {
  entry: TimedEntry;
  day: DateKey;
  unitSystem: UnitSystem;
  complianceByEvent: ReadonlyMap<string, EventCompliance>;
  onSelectDay: (day: DateKey) => void;
}) {
  const height = ((entry.end - entry.start) / 60) * HOUR_HEIGHT;
  const style: CSSProperties = {
    top: (entry.start / 60) * HOUR_HEIGHT,
    height,
    left: `${(entry.lane * 100) / entry.lanes}%`,
    width: `${100 / entry.lanes}%`,
  };
  const showMeta = height >= COMPACT_BLOCK_HEIGHT;
  const { item } = entry;

  return (
    <div className="pointer-events-none absolute z-10 p-[2px]" style={style}>
      {item.kind === "activity" ? (
        <WeekTimedActivity
          activity={item.activity}
          unitSystem={unitSystem}
          showMeta={showMeta}
        />
      ) : isManageableEvent(item.event) ? (
        <DraggableEventItem
          event={item.event}
          day={day}
          className="h-full w-full"
        >
          <WeekTimedEvent
            event={item.event}
            unitSystem={unitSystem}
            compliance={complianceByEvent.get(item.event.id)}
            onOpen={() => onSelectDay(day)}
            showMeta={showMeta}
          />
        </DraggableEventItem>
      ) : (
        <WeekTimedEvent
          event={item.event}
          unitSystem={unitSystem}
          compliance={complianceByEvent.get(item.event.id)}
          onOpen={() => onSelectDay(day)}
          showMeta={showMeta}
        />
      )}
    </div>
  );
}

function WeekDayColumn({
  day,
  todayKey,
  layout,
  metrics,
  complianceByEvent,
  unitSystem,
  onSelectDay,
  hasSportFilters,
  inverted,
}: {
  day: DateKey;
  todayKey: DateKey;
  layout: DayLayout;
  metrics: DayMetrics | null;
  complianceByEvent: ReadonlyMap<string, EventCompliance>;
  unitSystem: UnitSystem;
  onSelectDay: (day: DateKey) => void;
  hasSportFilters: boolean;
  inverted: boolean;
}) {
  const { setNodeRef, isOver } = useDayDropTarget(day);
  const isToday = day === todayKey;
  const dayLabel = formatDayLong(day);

  return (
    <section
      ref={setNodeRef}
      aria-label={dayLabel}
      className={cn(
        "relative flex min-w-0 flex-col",
        inverted
          ? "border-l border-outline last:border-l-0"
          : "border-r border-outline last:border-r-0",
        isToday && "bg-[color-mix(in_oklab,var(--primary)_5%,transparent)]",
        isOver &&
          "bg-secondary-container/30 ring-2 ring-inset ring-secondary/60",
      )}
    >
      {isToday ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-20 h-0.5 bg-primary"
        />
      ) : null}
      <button
        type="button"
        onClick={() => onSelectDay(day)}
        aria-label={`Open day insights for ${dayLabel}`}
        className="absolute inset-0 z-0 rounded-none focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring"
      />

      <div
        className={cn(
          "scrollbar-none pointer-events-none relative z-0 flex shrink-0 flex-col gap-1 overflow-y-auto border-b border-outline px-1 pb-1.5 pt-2 sm:gap-1.5 sm:px-2",
          ALL_DAY_LANE_CLASS,
        )}
      >
        {layout.allDay.map((item) =>
          item.kind === "activity" ? (
            <WeekActivityBlock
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
        )}
        {layout.allDay.length === 0 &&
        layout.timed.length === 0 &&
        hasSportFilters ? (
          <span
            aria-hidden="true"
            className="px-1 pt-0.5 text-[0.68rem] text-muted"
          >
            No match
          </span>
        ) : null}
      </div>

      <div className="relative z-0 shrink-0" style={{ height: DAY_HEIGHT }}>
        {HOURS.map((hour) => (
          <span
            key={hour}
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute inset-x-0 border-t",
              hour === 0 || hour % 6 === 0
                ? "border-outline"
                : "border-outline/45",
            )}
            style={{ top: hour * HOUR_HEIGHT }}
          />
        ))}
        {layout.timed.map((entry) => (
          <WeekTimedSlot
            key={entry.key}
            entry={entry}
            day={day}
            unitSystem={unitSystem}
            complianceByEvent={complianceByEvent}
            onSelectDay={onSelectDay}
          />
        ))}
      </div>

      {metrics ? (
        <div className="pointer-events-none sticky bottom-0 z-20 mt-auto border-t border-outline bg-surface/95 px-1 py-1.5 backdrop-blur-sm sm:px-2">
          <DayMetricsCell metrics={metrics} />
        </div>
      ) : null}
    </section>
  );
}

/**
 * Phone layout for Week view: a vertical list of the seven days. Each day
 * shows readable session cards and opens the day sheet on tap, instead of
 * squeezing seven hour grids into one narrow screen.
 */
function MobileWeekDay({
  day,
  todayKey,
  items,
  metrics,
  complianceByEvent,
  unitSystem,
  onSelectDay,
  hasSportFilters,
}: {
  day: DateKey;
  todayKey: DateKey;
  items: readonly DayItem[];
  metrics: DayMetrics | null;
  complianceByEvent: ReadonlyMap<string, EventCompliance>;
  unitSystem: UnitSystem;
  onSelectDay: (day: DateKey) => void;
  hasSportFilters: boolean;
}) {
  const { setNodeRef, isOver } = useDayDropTarget(day);
  const isToday = day === todayKey;
  const dayLabel = formatDayLong(day);

  return (
    <section
      ref={setNodeRef}
      data-week-day={day}
      aria-label={dayLabel}
      className={cn(
        "relative",
        isToday && "bg-[color-mix(in_oklab,var(--primary)_5%,transparent)]",
        isOver && "bg-secondary-container/30 ring-2 ring-inset ring-secondary/60",
      )}
    >
      <button
        type="button"
        onClick={() => onSelectDay(day)}
        aria-label={`Open day insights for ${dayLabel}`}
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
            <span className="text-xs font-medium text-primary">Today</span>
          ) : null}
        </span>
        <ChevronRight
          aria-hidden="true"
          className="size-4 shrink-0 text-muted"
        />
      </button>

      <div className="flex flex-col gap-2 px-4 pb-3">
        {items.length === 0 ? (
          <p className="text-xs text-muted">
            {hasSportFilters
              ? "No sessions match these sports."
              : "No sessions."}
          </p>
        ) : (
          items.map((item) =>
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
          )
        )}
      </div>

      {metrics ? (
        <div className="px-4 pb-3">
          <DayMetricsInline
            metrics={metrics}
            className="rounded-lg border border-outline px-3 py-2"
          />
        </div>
      ) : null}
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
  complianceByEvent,
  unitSystem,
  onSelectDay,
  onRefresh,
  hasSportFilters,
  inverted = false,
}: {
  anchorKey: DateKey;
  todayKey: DateKey;
  weekStartsOn: 0 | 1;
  activitiesByDate: ReadonlyMap<DateKey, ActivitySummary[]>;
  eventsByDate: ReadonlyMap<DateKey, CalendarEventSummary[]>;
  metricsByDate: ReadonlyMap<DateKey, DayMetrics>;
  complianceByEvent: ReadonlyMap<string, EventCompliance>;
  unitSystem: UnitSystem;
  onSelectDay: (day: DateKey) => void;
  onRefresh: () => void | Promise<unknown>;
  hasSportFilters: boolean;
  inverted?: boolean;
}) {
  const weekDays = getWeekDays(anchorKey, weekStartsOn);
  const orderedDays = inverted ? [...weekDays].reverse() : weekDays;
  const layouts = new Map<DateKey, DayLayout>();
  const itemsByDay = new Map<DateKey, DayItem[]>();
  let earliestStart: number | null = null;
  for (const day of orderedDays) {
    const items = getDayItems(
      activitiesByDate.get(day) ?? [],
      eventsByDate.get(day) ?? [],
    );
    itemsByDay.set(day, items);
    const layout = buildDayLayout(items);
    layouts.set(day, layout);
    for (const entry of layout.timed) {
      if (earliestStart === null || entry.start < earliestStart) {
        earliestStart = entry.start;
      }
    }
  }

  const scrollRef = useRef<HTMLDivElement>(null);
  const mobileScrollRef = useRef<HTMLDivElement>(null);
  const pull = usePullToRefresh(scrollRef, onRefresh);
  const mobilePull = usePullToRefresh(mobileScrollRef, onRefresh);

  // Start the week near the first session, with an hour of context above it.
  // A day without timed sessions opens at 7 AM instead of midnight.
  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    const startMinutes =
      earliestStart === null
        ? 7 * 60
        : Math.max(0, Math.floor(earliestStart / 60) * 60 - 60);
    container.scrollTop = (startMinutes / 60) * HOUR_HEIGHT;
  }, [anchorKey, weekStartsOn, earliestStart]);

  // The phone list opens on today when today is part of this week. Late data
  // can still change heights after the first paint, so keep the list aligned
  // until the person scrolls on their own.
  useEffect(() => {
    const container = mobileScrollRef.current;
    if (!container) return;
    let stopped = false;
    const scrollToToday = () => {
      if (stopped || !container.isConnected) return;
      const target = container.querySelector<HTMLElement>(
        `[data-week-day="${todayKey}"]`,
      );
      if (!target) return;
      const top =
        target.getBoundingClientRect().top -
        container.getBoundingClientRect().top +
        container.scrollTop;
      if (Math.abs(container.scrollTop - top) < 1) return;
      container.scrollTop = Math.max(0, top);
    };
    const stop = () => {
      stopped = true;
    };
    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(scrollToToday)
        : null;
    if (observer && container.lastElementChild) {
      observer.observe(container.lastElementChild);
    }
    container.addEventListener("pointerdown", stop, { passive: true });
    container.addEventListener("wheel", stop, { passive: true });
    container.addEventListener("touchstart", stop, { passive: true });
    const frame = window.requestAnimationFrame(scrollToToday);
    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      container.removeEventListener("pointerdown", stop);
      container.removeEventListener("wheel", stop);
      container.removeEventListener("touchstart", stop);
    };
  }, [anchorKey, todayKey, weekStartsOn]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="calendar-scroll-blur flex min-h-0 flex-1 flex-col md:hidden">
      <div
        ref={mobileScrollRef}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
      >
        <PullRefreshIndicator
          phase={mobilePull.phase}
          distance={mobilePull.distance}
        />
        <div className="divide-y divide-outline">
          {orderedDays.map((day) => (
            <MobileWeekDay
              key={day}
              day={day}
              todayKey={todayKey}
              items={itemsByDay.get(day) ?? []}
              metrics={metricsByDate.get(day) ?? null}
              complianceByEvent={complianceByEvent}
              unitSystem={unitSystem}
              onSelectDay={onSelectDay}
              hasSportFilters={hasSportFilters}
            />
          ))}
        </div>
      </div>
      </div>

      <div className="hidden min-h-0 flex-1 flex-col md:flex">
      <div className="flex shrink-0 border-b border-outline bg-surface-muted/60">
        <div
          aria-hidden="true"
          className="w-10 shrink-0 border-r border-outline sm:w-12"
        />
        <div className="grid min-w-0 flex-1 grid-cols-7">
          {orderedDays.map((day) => {
            const isToday = day === todayKey;
            return (
              <div
                key={day}
                className={cn(
                  "flex min-w-0 flex-col items-center gap-0.5 px-1 py-1.5 sm:flex-row sm:items-baseline sm:justify-start sm:gap-1.5 sm:px-3",
                  inverted
                    ? "border-l border-outline last:border-l-0"
                    : "border-r border-outline last:border-r-0",
                  isToday &&
                    "bg-[color-mix(in_oklab,var(--primary)_7%,transparent)]",
                )}
              >
                <span className="text-xs font-medium leading-none text-muted">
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
      </div>

      <div className="calendar-scroll-blur flex min-h-0 flex-1 flex-col">
      <div
        ref={scrollRef}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
      >
        <PullRefreshIndicator phase={pull.phase} distance={pull.distance} />
        <div className="flex min-h-full">
          <div
            aria-hidden="true"
            className="w-10 shrink-0 border-r border-outline bg-surface sm:w-12"
          >
            <div
              className={cn(
                "flex items-end justify-end border-b border-outline px-1.5 pb-1.5 text-[0.58rem] font-medium leading-none text-muted",
                ALL_DAY_LANE_CLASS,
              )}
            >
              All day
            </div>
            <div className="relative" style={{ height: DAY_HEIGHT }}>
              {HOURS.map((hour) => (
                <span
                  key={hour}
                  className={cn(
                    "tnum absolute right-1.5 text-[0.62rem] font-medium leading-none text-muted",
                    hour === 0 ? "translate-y-0.5" : "-translate-y-1/2",
                  )}
                  style={{ top: hour * HOUR_HEIGHT }}
                >
                  {formatHourLabel(hour)}
                </span>
              ))}
            </div>
          </div>

          <div className="grid min-w-0 flex-1 grid-cols-7">
            {orderedDays.map((day) => (
              <WeekDayColumn
                key={day}
                day={day}
                todayKey={todayKey}
                layout={
                  layouts.get(day) ?? { allDay: [], timed: [] }
                }
                metrics={metricsByDate.get(day) ?? null}
                complianceByEvent={complianceByEvent}
                unitSystem={unitSystem}
                onSelectDay={onSelectDay}
                hasSportFilters={hasSportFilters}
                inverted={inverted}
              />
            ))}
          </div>
        </div>
      </div>
      </div>
      </div>
    </div>
  );
}
