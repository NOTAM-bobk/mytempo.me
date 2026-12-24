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
import { PullRefreshIndicator } from "@/components/ui/pull-refresh-indicator";
import { usePullToRefresh } from "@/hooks/use-pull-to-refresh";
import { getMonthGridDays } from "@/lib/calendar";
import {
  formatDayLong,
  formatDayNumber,
  formatEventCategory,
  getEventTimeLabel,
  getLocalTimeLabel,
} from "@/lib/calendar-format";
import { isExternalCalendarCategory } from "@/lib/external-calendar";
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

/** Items shown in a month cell on wide screens; phones show compact chips. */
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
      className="pointer-events-auto relative z-10 block w-full min-w-0 rounded-[5px] text-left focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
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
  const isExternal = isExternalCalendarCategory(event.category);
  const externalLabel = isImported
    ? "Imported"
    : formatEventCategory(event.category);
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
      : isExternal
        ? externalLabel
        : [time ?? "All day", duration].filter(Boolean).join(", ");
  const stateText =
    isNote || isExternal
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
    isNote || isExternal ? "var(--sport-other)" : SPORT_COLORS[group];
  const dot = isNote || isExternal ? null : STATE_DOT[state];
  // A note already shows its own name in the title. Do not repeat "Note"
  // underneath it, or the cell reads "Note / Note".
  const shortMeta = isNote
    ? time
    : isImported
      ? (time ?? "Imported")
      : isExternal
        ? externalLabel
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
      className="pointer-events-auto relative z-10 block w-full min-w-0 rounded-[5px] text-left focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
    >
      <span
        aria-hidden="true"
        className="flex min-w-0 overflow-hidden rounded-md border border-dashed border-[color:color-mix(in_oklab,var(--sport)_55%,transparent)] bg-[color:color-mix(in_oklab,var(--sport)_7%,var(--surface))]"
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
  const mobileItems = items.slice(0, MOBILE_VISIBLE_ITEMS);
  const hiddenMobile = items.length - mobileItems.length;

  return (
    <section
      ref={setNodeRef}
      data-calendar-day={day}
      aria-label={formatDayLong(day)}
      className={cn(
        "relative flex min-h-16 min-w-0 flex-col rounded-[7px] border transition-colors sm:min-h-[12.5rem] sm:rounded-lg",
        inMonth
          ? isWeekend
            ? "border-outline bg-surface-muted/70"
            : "border-outline bg-surface"
          : "border-outline/60 bg-surface-muted/30",
        isToday &&
          inMonth &&
          "border-ring bg-primary/[0.06] ring-2 ring-inset ring-ring/25 sm:bg-surface-container/60 sm:ring-[3px]",
        isOver &&
          "border-secondary/60 bg-secondary-container/30 ring-2 ring-inset ring-secondary/60",
      )}
    >
      <button
        type="button"
        onClick={open}
        aria-label={ariaLabel}
        className="absolute inset-0 z-0 rounded-lg focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring"
      />
      <div className="pointer-events-none relative z-0 flex items-start justify-between gap-1 px-1 pt-1 sm:items-center sm:gap-1.5 sm:px-2.5 sm:pt-2.5">
        <span
          aria-hidden="true"
          className={cn(
            "tnum grid size-5 place-items-center rounded-full text-[0.68rem] leading-none sm:size-7 sm:text-[0.8rem]",
            isToday
              ? "bg-primary font-semibold text-on-primary"
              : inMonth
                ? "font-semibold text-on-surface"
                : "font-medium text-faint",
          )}
        >
          {formatDayNumber(day)}
        </span>
        {hiddenMobile > 0 ? (
          <span
            aria-hidden="true"
            className="tnum pr-0.5 pt-0.5 text-[0.56rem] font-semibold leading-none text-muted sm:hidden"
          >
            +{hiddenMobile}
          </span>
        ) : null}
        {isToday ? (
          <span
            aria-hidden="true"
            className="hidden text-[0.68rem] font-medium text-primary sm:inline"
          >
            Today
          </span>
        ) : null}
      </div>

      {items.length > 0 ? (
        <>
          {/* Phones: compact named chips show what each day holds. Tap opens the day. */}
          <div
            aria-hidden="true"
            className={cn(
              "pointer-events-none relative z-0 mt-0.5 flex min-w-0 flex-col gap-[2px] px-[2px] pb-1 sm:hidden",
              !inMonth && "opacity-60",
            )}
          >
            {mobileItems.map((item) => {
              if (item.kind === "activity") {
                const group = getSportGroup(item.activity.type);
                return (
                  <span
                    key={`activity-${item.activity.id}`}
                    style={sportStyle(SPORT_COLORS[group])}
                    className={cn(
                      "flex min-w-0 overflow-hidden rounded-[3px]",
                      item.activity.limited
                        ? "border border-dashed border-[color:color-mix(in_oklab,var(--sport)_50%,transparent)] bg-transparent"
                        : "bg-[color:color-mix(in_oklab,var(--sport)_16%,var(--surface))]",
                    )}
                  >
                    <span
                      className={cn(
                        "w-[2px] shrink-0 self-stretch",
                        item.activity.limited
                          ? "bg-[color:color-mix(in_oklab,var(--sport)_50%,transparent)]"
                          : "bg-[color:var(--sport)]",
                      )}
                    />
                    <span className="block min-w-0 flex-1 truncate px-[2px] py-[1px] text-[0.58rem] font-semibold leading-[1.15] text-on-surface">
                      {item.activity.name}
                    </span>
                  </span>
                );
              }
              const isNote = item.event.category === "NOTE";
              const isExternal = isExternalCalendarCategory(
                item.event.category,
              );
              const group = getSportGroup(item.event.type);
              return (
                <span
                  key={`event-${item.event.id}`}
                  style={sportStyle(
                    isNote || isExternal
                      ? "var(--sport-other)"
                      : SPORT_COLORS[group],
                  )}
                  className="flex min-w-0 overflow-hidden rounded-[3px] border border-dashed border-[color:color-mix(in_oklab,var(--sport)_55%,transparent)] bg-[color:color-mix(in_oklab,var(--sport)_8%,var(--surface))]"
                >
                  <span className="w-[2px] shrink-0 self-stretch bg-[color:color-mix(in_oklab,var(--sport)_55%,transparent)]" />
                  <span className="block min-w-0 flex-1 truncate px-[2px] py-[1px] text-[0.58rem] font-medium leading-[1.15] text-on-surface">
                    {item.event.name}
                  </span>
                </span>
              );
            })}
          </div>

          <div className="pointer-events-none relative z-0 mt-1 hidden min-w-0 flex-1 flex-col gap-1.5 px-2 pb-2.5 sm:flex">
            {shown.map((item) => (
              <div
                key={
                  item.kind === "activity"
                    ? `activity-${item.activity.id}`
                    : `event-${item.event.id}`
                }
                className="min-w-0"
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
            {hiddenDesktop > 0 ? (
              <button
                type="button"
                onClick={open}
                aria-label={`Show all ${items.length} items on ${formatDayLong(day)}`}
                className="pointer-events-auto relative z-10 w-fit rounded-sm px-0.5 text-left text-[0.68rem] font-medium leading-tight text-muted transition-colors hover:text-on-surface"
              >
                +{hiddenDesktop} more
              </button>
            ) : null}
          </div>
        </>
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
  onClearFilters: () => void;
  onRefresh: () => void | Promise<unknown>;
  hasSportFilters: boolean;
  inverted?: boolean;
}) {
  const days = getMonthGridDays(anchorKey, weekStartsOn);
  const scrollRef = useRef<HTMLDivElement>(null);
  const pull = usePullToRefresh(scrollRef, onRefresh);

  // Open the month with today in view, centered in the scroll area, so the
  // current date never sits below the fold. Keep it centered while late
  // content settles, until the person scrolls on their own.
  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    let stopped = false;
    const centerToday = () => {
      if (stopped || !container.isConnected) return;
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
      const target = Math.max(0, centered);
      if (Math.abs(container.scrollTop - target) < 1) return;
      container.scrollTop = target;
    };
    const stop = () => {
      stopped = true;
    };
    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(centerToday)
        : null;
    if (observer && container.lastElementChild) {
      observer.observe(container.lastElementChild);
    }
    container.addEventListener("pointerdown", stop, { passive: true });
    container.addEventListener("wheel", stop, { passive: true });
    container.addEventListener("touchstart", stop, { passive: true });
    const frame = window.requestAnimationFrame(centerToday);
    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      container.removeEventListener("pointerdown", stop);
      container.removeEventListener("wheel", stop);
      container.removeEventListener("touchstart", stop);
    };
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
      <div className="grid shrink-0 grid-cols-7 gap-[3px] px-1 pb-1 pt-1 sm:gap-1.5 sm:px-2 sm:pt-1.5">
        {weekdayLabels.map((label) => (
          <span
            key={label}
            className="py-1 text-center text-[0.68rem] font-medium text-muted sm:py-1.5 sm:text-xs"
          >
            {label}
          </span>
        ))}
      </div>

      {hasSportFilters && !hasAnyItems ? (
        <div className="mx-1 mb-1.5 flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-outline bg-surface-muted/60 px-3 py-1.5 text-xs text-muted sm:mx-2 sm:mb-2">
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

      <div className="calendar-scroll-blur flex min-h-0 flex-1 flex-col">
      <div
        ref={scrollRef}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-1.5 sm:px-2 sm:pb-2"
      >
        <PullRefreshIndicator phase={pull.phase} distance={pull.distance} />
        <div className="flex min-h-full flex-col gap-[3px] sm:gap-1.5">
          {weeks.map((week) => (
            <div
              key={week[0]}
              className="grid grid-cols-7 gap-[3px] sm:flex-1 sm:gap-1.5"
            >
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
    </div>
  );
}
