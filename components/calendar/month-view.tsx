import { CalendarDays, StickyNote } from "lucide-react";
import {
  getDayItems,
  type DayItem,
} from "@/components/calendar/calendar-items";
import { ComplianceBadge } from "@/components/calendar/compliance-badge";
import {
  DraggableEventItem,
  useDayDropTarget,
} from "@/components/calendar/calendar-dnd";
import { WeeklyBreakdown } from "@/components/calendar/weekly-breakdown";
import { Button, buttonClassName } from "@/components/ui/button";
import {
  SPORT_TONES,
  SportGlyph,
} from "@/components/ui/sport-mark";
import {
  getMonthGridDays,
  summarizeWeeks,
  type CalendarWindow,
} from "@/lib/calendar";
import {
  formatDayLong,
  formatDayNumber,
  formatEventCategory,
} from "@/lib/calendar-format";
import type { DateKey } from "@/lib/date-keys";
import type {
  ActivitySummary,
  CalendarEventSummary,
} from "@/lib/intervals/types";
import {
  getComplianceLabel,
  isManageableEvent,
  type EventCompliance,
} from "@/lib/planning";
import { getSportGroup, getSportLabel } from "@/lib/sports";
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

function loadText(value: number | null): string {
  return value === null ? "—" : String(Math.round(value));
}

function MonthActivityItem({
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
  const duration =
    activity.movingTimeSeconds !== null
      ? formatDurationShort(activity.movingTimeSeconds)
      : null;
  const distance =
    activity.distanceMeters !== null
      ? formatDistanceShort(activity.distanceMeters, unitSystem)
      : null;
  const load = loadText(activity.trainingLoad);
  const detail = limited
    ? "Limited data"
    : [
        duration,
        distance,
        activity.trainingLoad !== null ? `${load} load` : null,
      ]
        .filter(Boolean)
        .join(" · ") || getSportLabel(activity.type);

  return (
    <button
      type="button"
      onClick={onOpen}
      title={`${activity.name} · ${detail}`}
      className={cn(
        "flex w-full min-w-0 flex-col rounded-lg border px-1.5 py-1 text-left transition-colors",
        limited
          ? "border-dashed border-outline-strong bg-transparent hover:bg-surface-container/60"
          : "border-outline bg-surface-container/55 hover:border-outline-strong hover:bg-surface-container",
      )}
    >
      <span className="flex min-w-0 items-center gap-1">
        <SportGlyph group={group} className="size-3 shrink-0" />
        <span className="min-w-0 flex-1 truncate text-[0.68rem] font-semibold leading-tight text-on-surface">
          {activity.name}
        </span>
      </span>
      <span className="tnum block truncate pl-4 text-[0.6rem] leading-tight text-muted">
        {detail}
      </span>
    </button>
  );
}

function MonthEventItem({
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
  const state = compliance?.state ?? "upcoming";
  const stateLabel = getComplianceLabel(state);
  const duration =
    event.plannedTimeSeconds !== null
      ? formatDurationShort(event.plannedTimeSeconds)
      : null;
  const distance =
    event.plannedDistanceMeters !== null
      ? formatDistanceShort(event.plannedDistanceMeters, unitSystem)
      : null;
  const load =
    event.plannedLoad !== null
      ? `${Math.round(event.plannedLoad)} load`
      : null;
  const detail = isNote
    ? "Note"
    : [duration, distance, load].filter(Boolean).join(" · ") || stateLabel;
  const title = isNote
    ? `${event.name} · ${formatEventCategory(event.category)} · Note`
    : `${event.name} · ${formatEventCategory(event.category)} · ${stateLabel}${
        compliance?.percent !== null && compliance?.percent !== undefined
          ? ` ${compliance.percent}%`
          : ""
      } · ${detail}`;

  return (
    <button
      type="button"
      onClick={onOpen}
      title={title}
      className="flex w-full min-w-0 flex-col rounded-lg border border-dashed border-outline-strong bg-transparent px-1.5 py-1 text-left transition-colors hover:bg-surface-container/60"
    >
      <span className="flex min-w-0 items-center gap-1">
        {isNote ? (
          <StickyNote
            aria-hidden="true"
            className="size-3 shrink-0 text-muted"
          />
        ) : (
          <SportGlyph group={group} className="size-3 shrink-0" />
        )}
        <span className="min-w-0 flex-1 truncate text-[0.68rem] font-semibold leading-tight text-on-surface">
          {event.name}
        </span>
        {!isNote ? (
          <ComplianceBadge
            compact
            state={state}
            percent={compliance?.percent ?? null}
          />
        ) : null}
      </span>
      <span className="tnum block truncate pl-4 text-[0.6rem] leading-tight text-muted">
        {detail}
      </span>
    </button>
  );
}

function MonthDayCell({
  day,
  inMonth,
  isToday,
  items,
  complianceByEvent,
  unitSystem,
  onSelectDay,
}: {
  day: DateKey;
  inMonth: boolean;
  isToday: boolean;
  items: readonly DayItem[];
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
  const dayNumber = (
    <span
      className={cn(
        "tnum grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold",
        isToday
          ? "bg-primary text-on-primary"
          : inMonth
            ? "text-on-surface"
            : "text-muted",
      )}
    >
      {formatDayNumber(day)}
    </span>
  );

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "min-h-[4.25rem] min-w-0 sm:min-h-[5rem] xl:min-h-[8rem]",
        inMonth ? "bg-surface" : "bg-surface-container/35",
        isOver && "bg-secondary-container/30 ring-2 ring-inset ring-secondary/60",
      )}
    >
      {/* Phones and tablets: compact cells that open the day sheet. */}
      <button
        type="button"
        onClick={open}
        aria-label={ariaLabel}
        className="flex h-full w-full flex-col items-center px-1 pb-2 pt-2 transition-colors hover:bg-surface-container/60 xl:hidden"
      >
        {dayNumber}
        {items.length > 0 ? (
          <span className="mt-1.5 flex max-w-full flex-wrap items-center justify-center gap-0.5">
            {items.slice(0, 4).map((item, index) => {
              const group = getSportGroup(
                item.kind === "activity"
                  ? item.activity.type
                  : item.event.type,
              );
              return (
                <span
                  key={
                    item.kind === "activity"
                      ? `a-${item.activity.id}-${index}`
                      : `e-${item.event.id}-${index}`
                  }
                  aria-hidden="true"
                  className={cn(
                    "size-1.5 rounded-full",
                    item.kind === "activity"
                      ? SPORT_TONES[group].dot
                      : cn(
                          "border bg-transparent",
                          SPORT_TONES[group].ring,
                        ),
                  )}
                />
              );
            })}
            {items.length > 4 ? (
              <span className="text-[0.55rem] font-semibold leading-none text-muted">
                +{items.length - 4}
              </span>
            ) : null}
          </span>
        ) : null}
      </button>

      {/* Wide screens: compact chips with sport, name, duration, distance, load. */}
      <div className="hidden h-full flex-col gap-1 p-1.5 xl:flex">
        <button
          type="button"
          onClick={open}
          aria-label={ariaLabel}
          className="flex size-7 shrink-0 items-center justify-center self-start rounded-full transition-colors hover:bg-surface-container"
        >
          {dayNumber}
        </button>
        <div className="flex min-w-0 flex-col gap-1">
          {items.slice(0, 2).map((item) =>
            item.kind === "activity" ? (
              <MonthActivityItem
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
                <MonthEventItem
                  event={item.event}
                  unitSystem={unitSystem}
                  compliance={complianceByEvent.get(item.event.id)}
                  onOpen={open}
                />
              </DraggableEventItem>
            ) : (
              <MonthEventItem
                key={`event-${item.event.id}`}
                event={item.event}
                unitSystem={unitSystem}
                compliance={complianceByEvent.get(item.event.id)}
                onOpen={open}
              />
            ),
          )}
          {items.length > 2 ? (
            <button
              type="button"
              onClick={open}
              className="rounded-md px-1 py-0.5 text-left text-[0.68rem] font-semibold text-muted transition-colors hover:text-on-surface"
            >
              +{items.length - 2} more
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function MonthView({
  anchorKey,
  todayKey,
  weekStartsOn,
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
  weekStartsOn: 0 | 1;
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
  const todayInView =
    todayKey >= calendarWindow.visibleStart &&
    todayKey <= calendarWindow.visibleEnd;

  return (
    <>
      <div className="grid grid-cols-7 border-t border-outline bg-surface-container/35">
        {weekdayLabels.map((label) => (
          <span
            key={label}
            className="py-2 text-center text-[0.66rem] font-semibold uppercase tracking-[0.1em] text-muted"
          >
            {label}
          </span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-px border-t border-outline bg-outline">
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
              complianceByEvent={complianceByEvent}
              unitSystem={unitSystem}
              onSelectDay={onSelectDay}
            />
          );
        })}
      </div>

      {hasAnyItems ? (
        <WeeklyBreakdown
          summaries={summaries}
          todayKey={todayKey}
          unitSystem={unitSystem}
          onOpenWeek={onOpenWeek}
        />
      ) : (
        <div className="border-t border-outline px-4 py-8 text-center sm:px-6">
          <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-primary-container text-on-primary-container">
            <CalendarDays aria-hidden="true" className="size-5" />
          </div>
          <p className="display-title mt-3 text-[1.3rem] text-on-surface">
            {hasSportFilters
              ? "No sessions match these sports."
              : "No sessions logged this month."}
          </p>
          <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-muted">
            {hasSportFilters
              ? "Clear the sport filter or add another sport to see more of your training."
              : "Try another month, jump to today, or open any day to check its wellness entry."}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {hasSportFilters ? (
              <Button variant="outline" size="sm" onClick={onClearFilters}>
                Clear sport filters
              </Button>
            ) : null}
            {!todayInView ? (
              <button
                type="button"
                onClick={onToday}
                className={buttonClassName({ size: "sm" })}
              >
                Go to today
              </button>
            ) : null}
          </div>
        </div>
      )}

      {hasAnyItems && hasSportFilters ? (
        <p className="border-t border-outline px-4 py-3 text-xs text-muted sm:px-6">
          Showing sessions that match your sport filters.{" "}
          <button
            type="button"
            onClick={onClearFilters}
            className="font-semibold text-secondary underline-offset-4 hover:underline"
          >
            Clear sport filters
          </button>
        </p>
      ) : null}

      <div className="border-t border-outline px-4 py-3 text-[0.68rem] leading-relaxed text-muted sm:px-6">
        Solid cards are completed activities. Dashed cards are planned
        sessions.
      </div>
    </>
  );
}
