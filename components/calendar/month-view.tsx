"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import Link from "next/link";
import { getDayItems, type DayItem } from "@/components/calendar/calendar-items";
import { DayMetricsCell } from "@/components/calendar/day-metrics";
import {
  DraggableEventItem,
  useDayDropTarget,
} from "@/components/calendar/calendar-dnd";
import { SPORT_COLORS } from "@/components/ui/sport-mark";
import { getMonthGridDays } from "@/lib/calendar";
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
import { SPORT_GROUPS, getSportGroup } from "@/lib/sports";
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

/** Items shown in a month cell on wide screens; small screens show two. */
const DESKTOP_VISIBLE_ITEMS = 4;
const MOBILE_VISIBLE_ITEMS = 2;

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
  const shortMeta = limited ? "Limited" : duration;

  return (
    <Link
      href={`/activities/${encodeURIComponent(activity.id)}`}
      aria-label={ariaLabel}
      title={ariaLabel}
      style={sportStyle(SPORT_COLORS[group])}
      className="pointer-events-auto relative z-10 block w-full min-w-0 rounded-[5px] text-left focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
    >
      <span
        aria-hidden="true"
        className={cn(
          "flex min-w-0 items-center gap-0.5 overflow-hidden rounded-[5px] py-0.5 pl-0.5 pr-1 sm:hidden",
          limited
            ? "border border-dashed border-[color:color-mix(in_oklab,var(--sport)_60%,transparent)] bg-transparent"
            : "bg-[color:color-mix(in_oklab,var(--sport)_16%,transparent)]",
        )}
      >
        <span
          className={cn(
            "h-3 w-1 shrink-0 rounded-full",
            limited
              ? "bg-[color:color-mix(in_oklab,var(--sport)_55%,transparent)]"
              : "bg-[color:var(--sport)]",
          )}
        />
        <span className="truncate text-[0.55rem] font-semibold leading-tight text-on-surface">
          {limited
            ? "Limited"
            : group === "other"
              ? activity.name
              : SPORT_GROUPS[group].shortLabel}
        </span>
      </span>
      <span
        aria-hidden="true"
        className={cn(
          "hidden min-w-0 overflow-hidden rounded-md border sm:flex",
          limited
            ? "border-dashed border-[color:color-mix(in_oklab,var(--sport)_50%,transparent)] bg-transparent"
            : "border-[color:color-mix(in_oklab,var(--sport)_24%,transparent)] bg-[color:color-mix(in_oklab,var(--sport)_15%,var(--surface))]",
        )}
      >
        <span
          className={cn(
            "w-1 shrink-0",
            limited
              ? "bg-[color:color-mix(in_oklab,var(--sport)_50%,transparent)]"
              : "bg-[color:var(--sport)]",
          )}
        />
        <span className="min-w-0 flex-1 px-2 py-1.5">
          <span className="block truncate text-[0.76rem] font-semibold leading-tight text-on-surface">
            {activity.name}
          </span>
          {shortMeta ? (
            <span className="tnum mt-0.5 block truncate text-[0.66rem] font-medium leading-tight text-muted">
              {shortMeta}
            </span>
          ) : null}
        </span>
      </span>
    </Link>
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
  const isImported = event.category === "IMPORTED";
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
    ? (time ?? "")
    : isImported
      ? "Imported"
      : [time ?? "All day", duration].filter(Boolean).join(", ");
  const stateText =
    isNote || isImported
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
  const color =
    isNote || isImported ? "var(--sport-other)" : SPORT_COLORS[group];
  const dot = isNote || isImported ? null : STATE_DOT[state];
  // A note already shows its own name in the title. Do not repeat "Note"
  // underneath it, or the cell reads "Note / Note".
  const shortMeta = isNote
    ? time
    : isImported
      ? (time ?? "Imported")
      : [time ?? "All day", event.fromCoach ? `Coach ${event.fromCoach.name}` : null]
          .filter(Boolean)
          .join(" · ");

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
        className="flex min-w-0 items-center gap-0.5 overflow-hidden rounded-[5px] border border-dashed border-[color:color-mix(in_oklab,var(--sport)_55%,transparent)] py-0.5 pl-0.5 pr-1 sm:hidden"
      >
        <span className="h-3 w-1 shrink-0 rounded-full bg-[color:color-mix(in_oklab,var(--sport)_55%,transparent)]" />
        <span className="truncate text-[0.55rem] font-semibold leading-tight text-on-surface">
          {isNote || group === "other"
            ? event.name
            : SPORT_GROUPS[group].shortLabel}
        </span>
      </span>
      <span
        aria-hidden="true"
        className="hidden min-w-0 overflow-hidden rounded-md border border-dashed border-[color:color-mix(in_oklab,var(--sport)_55%,transparent)] bg-[color:color-mix(in_oklab,var(--sport)_7%,var(--surface))] sm:flex"
      >
        <span className="w-1 shrink-0 bg-[color:color-mix(in_oklab,var(--sport)_55%,transparent)]" />
        <span className="min-w-0 flex-1 px-2 py-1.5">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="block min-w-0 flex-1 truncate text-[0.76rem] font-medium leading-tight text-on-surface">
              {event.name}
            </span>
            {dot ? (
              <span className={cn("size-1.5 shrink-0 rounded-full", dot)} />
            ) : null}
          </span>
          {shortMeta ? (
            <span className="tnum mt-0.5 block truncate text-[0.66rem] font-medium leading-tight text-muted">
              {shortMeta}
            </span>
          ) : null}
        </span>
      </span>
    </button>
  );
}

function MonthDayCell({
  day,
  inMonth,
  isWeekend,
  isToday,
  items,
  metrics,
  complianceByEvent,
  unitSystem,
  onSelectDay,
}: {
  day: DateKey;
  inMonth: boolean;
  isWeekend: boolean;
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
  const ariaLabel = `Open day insights for ${formatDayLong(day)}, ${countLabel}`;
  const open = () => onSelectDay(day);
  const shown = items.slice(0, DESKTOP_VISIBLE_ITEMS);
  const hiddenDesktop = items.length - shown.length;
  const hiddenMobile = Math.max(0, items.length - MOBILE_VISIBLE_ITEMS);

  return (
    <section
      ref={setNodeRef}
      data-calendar-day={day}
      aria-label={formatDayLong(day)}
      className={cn(
        "relative flex min-h-[6.75rem] min-w-0 flex-col rounded-lg border transition-colors sm:min-h-[12.5rem]",
        inMonth
          ? isWeekend
            ? "border-outline bg-surface-muted/70"
            : "border-outline bg-surface"
          : "border-outline/60 bg-surface-muted/30",
        isToday &&
          inMonth &&
          "border-[color-mix(in_oklab,var(--primary)_55%,transparent)] bg-[color-mix(in_oklab,var(--primary)_6%,var(--surface))] ring-2 ring-inset ring-[color-mix(in_oklab,var(--primary)_40%,transparent)]",
        isOver &&
          "border-secondary/60 bg-secondary-container/30 ring-2 ring-inset ring-secondary/60",
      )}
    >
      <button
        type="button"
        onClick={open}
        aria-label={ariaLabel}
        className="absolute inset-0 z-0 rounded-lg focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-primary"
      />
      <div className="pointer-events-none relative z-0 flex items-center gap-1.5 px-1.5 pt-1.5 sm:px-2.5 sm:pt-2.5">
        <span
          aria-hidden="true"
          className={cn(
            "tnum grid size-6 place-items-center rounded-full text-[0.74rem] leading-none sm:size-7 sm:text-[0.8rem]",
            isToday
              ? "bg-primary font-semibold text-on-primary"
              : inMonth
                ? "font-semibold text-on-surface"
                : "font-medium text-faint",
          )}
        >
          {formatDayNumber(day)}
        </span>
        {isToday ? (
          <span
            aria-hidden="true"
            className="hidden text-[0.62rem] font-semibold uppercase tracking-[0.08em] text-primary sm:inline"
          >
            Today
          </span>
        ) : null}
      </div>

      {items.length > 0 ? (
        <div className="pointer-events-none relative z-0 mt-1 flex min-w-0 flex-1 flex-col gap-1 px-1 pb-1.5 sm:gap-1.5 sm:px-2 sm:pb-2.5">
          {shown.map((item, index) => (
            <div
              key={
                item.kind === "activity"
                  ? `activity-${item.activity.id}`
                  : `event-${item.event.id}`
              }
              className={cn("min-w-0", index >= MOBILE_VISIBLE_ITEMS && "hidden sm:block")}
            >
              {item.kind === "activity" ? (
                <MonthActivityBar
                  activity={item.activity}
                  unitSystem={unitSystem}
                />
              ) : isManageableEvent(item.event) ? (
                <DraggableEventItem event={item.event} day={day}>
                  <MonthEventBar
                    event={item.event}
                    compliance={complianceByEvent.get(item.event.id)}
                    onOpen={open}
                  />
                </DraggableEventItem>
              ) : (
                <MonthEventBar
                  event={item.event}
                  compliance={complianceByEvent.get(item.event.id)}
                  onOpen={open}
                />
              )}
            </div>
          ))}
          {hiddenMobile > 0 ? (
            <button
              type="button"
              onClick={open}
              aria-label={`Show all ${items.length} items on ${formatDayLong(day)}`}
              className={cn(
                "pointer-events-auto relative z-10 w-fit rounded-sm px-0.5 text-left text-[0.66rem] font-medium leading-tight text-muted transition-colors hover:text-on-surface",
                hiddenDesktop === 0 && "sm:hidden",
              )}
            >
              {hiddenDesktop > 0 ? (
                <span aria-hidden="true" className="hidden sm:inline">
                  +{hiddenDesktop} more
                </span>
              ) : null}
              <span aria-hidden="true" className="sm:hidden">
                +{hiddenMobile}
              </span>
            </button>
          ) : null}
        </div>
      ) : null}

      {metrics ? (
        <div className="pointer-events-none relative z-0 mt-auto hidden px-1.5 pb-1.5 sm:block sm:px-2.5 sm:pb-2.5">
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
  activitiesByDate,
  eventsByDate,
  metricsByDate,
  complianceByEvent,
  unitSystem,
  onSelectDay,
  onClearFilters,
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
  onClearFilters: () => void;
  hasSportFilters: boolean;
  inverted?: boolean;
}) {
  const days = getMonthGridDays(anchorKey, weekStartsOn);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Open the month with today in view, centered in the scroll area, so the
  // current date never sits below the fold.
  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    const frame = window.requestAnimationFrame(() => {
      if (!container.isConnected) return;
      const cell = container.querySelector<HTMLElement>(
        `[data-calendar-day="${todayKey}"]`,
      );
      if (!cell) return;
      const cellTop =
        cell.getBoundingClientRect().top -
        container.getBoundingClientRect().top +
        container.scrollTop;
      const centered =
        cellTop - Math.max(0, (container.clientHeight - cell.offsetHeight) / 2);
      container.scrollTop = Math.max(0, centered);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [anchorKey, todayKey, weekStartsOn]);

  const anchorMonth = anchorKey.slice(0, 7);
  const weekdayLabels = Array.from(
    { length: 7 },
    (_, index) => WEEKDAY_NAMES[(weekStartsOn + index) % 7],
  );
  if (inverted) weekdayLabels.reverse();
  const weeks: DateKey[][] = [];
  for (let index = 0; index < days.length; index += 7) {
    const week = days.slice(index, index + 7);
    weeks.push(inverted ? week.reverse() : week);
  }
  const hasAnyItems = days.some(
    (day) =>
      (activitiesByDate.get(day)?.length ?? 0) +
        (eventsByDate.get(day)?.length ?? 0) >
      0,
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="grid shrink-0 grid-cols-7 gap-1 px-1.5 pb-1 pt-1 sm:gap-1.5 sm:px-2 sm:pt-1.5">
        {weekdayLabels.map((label) => (
          <span
            key={label}
            className="py-1.5 text-center text-[0.66rem] font-semibold uppercase tracking-[0.09em] text-muted"
          >
            {label}
          </span>
        ))}
      </div>

      {hasSportFilters && !hasAnyItems ? (
        <div className="mx-1.5 mb-1.5 flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-outline bg-surface-muted/60 px-3 py-1.5 text-xs text-muted sm:mx-2 sm:mb-2">
          <span>No sessions match these sports.</span>
          <button
            type="button"
            onClick={onClearFilters}
            className="rounded-md font-medium text-on-surface underline decoration-outline-strong underline-offset-4 transition-colors hover:decoration-primary"
          >
            Clear filters
          </button>
        </div>
      ) : null}

      <div
        ref={scrollRef}
        className="min-h-0 flex-1 overflow-y-auto px-1.5 pb-1.5 sm:px-2 sm:pb-2"
      >
        <div className="flex min-h-full flex-col gap-1 sm:gap-1.5">
          {weeks.map((week) => (
            <div key={week[0]} className="grid flex-1 grid-cols-7 gap-1 sm:gap-1.5">
              {week.map((day) => {
                const items = getDayItems(
                  activitiesByDate.get(day) ?? [],
                  eventsByDate.get(day) ?? [],
                );
                const weekdayNumber = new Date(
                  `${day}T00:00:00Z`,
                ).getUTCDay();
                return (
                  <MonthDayCell
                    key={day}
                    day={day}
                    inMonth={day.slice(0, 7) === anchorMonth}
                    isWeekend={weekdayNumber === 0 || weekdayNumber === 6}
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
          ))}
        </div>
      </div>
    </div>
  );
}
