import Link from "next/link";
import {
  CalendarDays,
  ListChecks,
  ListTodo,
  StickyNote,
} from "lucide-react";
import { ComplianceBadge } from "@/components/calendar/compliance-badge";
import { LimitedBadge } from "@/components/ui/limited-badge";
import { SPORT_TONES } from "@/components/ui/sport-mark";
import {
  formatEventCategory,
  getEventTimeLabel,
  getLocalTimeLabel,
} from "@/lib/calendar-format";
import type {
  ActivitySummary,
  CalendarEventSummary,
} from "@/lib/intervals/types";
import {
  getComplianceLabel,
  type EventCompliance,
} from "@/lib/planning";
import { getSportGroup, getSportLabel } from "@/lib/sports";
import {
  formatDistanceShort,
  formatDurationShort,
  type UnitSystem,
} from "@/lib/units";
import {
  GOOGLE_CALENDAR_EVENT_CATEGORY,
  GOOGLE_TASK_EVENT_CATEGORY,
  TODOIST_EVENT_CATEGORY,
} from "@/lib/external-calendar";
import { cn } from "@/lib/utils";

export type DayItem =
  | { kind: "activity"; activity: ActivitySummary }
  | { kind: "event"; event: CalendarEventSummary };

function itemStamp(item: DayItem): string {
  if (item.kind === "activity") {
    return item.activity.startDateLocal ?? item.activity.startDate ?? "";
  }
  return item.event.startDateLocal ?? "";
}

/** Activities and events for one day, in local start order. */
export function getDayItems(
  activities: readonly ActivitySummary[],
  events: readonly CalendarEventSummary[],
): DayItem[] {
  const items: DayItem[] = [
    ...activities.map((activity) => ({ kind: "activity" as const, activity })),
    ...events.map((event) => ({ kind: "event" as const, event })),
  ];
  return items.sort((a, b) => {
    const byTime = itemStamp(a).localeCompare(itemStamp(b));
    if (byTime !== 0) return byTime;
    if (a.kind !== b.kind) return a.kind === "activity" ? -1 : 1;
    const aId = a.kind === "activity" ? a.activity.id : a.event.id;
    const bId = b.kind === "activity" ? b.activity.id : b.event.id;
    return aId.localeCompare(bId);
  });
}

function loadText(value: number | null): string {
  return value === null ? "—" : String(Math.round(value));
}

export function ActivityChip({
  activity,
  unitSystem,
  className,
}: {
  activity: ActivitySummary;
  unitSystem: UnitSystem;
  className?: string;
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
  const load = loadText(activity.trainingLoad);
  const sportLabel = getSportLabel(activity.type);
  const details = [time, duration, distance].filter(Boolean).join(", ");

  return (
    <Link
      href={`/activities/${encodeURIComponent(activity.id)}`}
      aria-label={`${activity.name}${details ? `, ${details}` : ""}, load ${load}. Open activity insights`}
      className={cn(
        "group flex w-full items-stretch overflow-hidden rounded-lg border bg-surface text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        limited
          ? "border-dashed border-outline-strong hover:bg-surface-muted/60"
          : "border-outline hover:border-outline-strong hover:bg-surface-muted/50",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "w-[3px] shrink-0",
          SPORT_TONES[group].spine,
          limited && "opacity-45",
        )}
      />
      <span className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5">
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span className="truncate text-[0.85rem] font-medium text-on-surface">
              {activity.name}
            </span>
            {limited ? <LimitedBadge /> : null}
          </span>
          <span className="tnum mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.72rem] text-muted">
            {limited ? (
              <span>Strava, details unavailable</span>
            ) : (
              <>
                {time ? <span>{time}</span> : null}
                {duration ? <span>{duration}</span> : null}
                {distance ? <span>{distance}</span> : null}
                {!time && !duration && !distance ? (
                  <span>{sportLabel}</span>
                ) : null}
              </>
            )}
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block text-[0.62rem] text-muted">Load</span>
          <span className="tnum block text-[0.85rem] font-medium text-on-surface">
            {load}
          </span>
        </span>
      </span>
    </Link>
  );
}

export function PlannedEventChip({
  event,
  unitSystem,
  onOpenDay,
  compliance,
  className,
}: {
  event: CalendarEventSummary;
  unitSystem: UnitSystem;
  onOpenDay: () => void;
  compliance?: EventCompliance;
  className?: string;
}) {
  const isNote = event.category === "NOTE";
  const isImported = event.category === "IMPORTED";
  const isGoogleTask = event.category === GOOGLE_TASK_EVENT_CATEGORY;
  const isGoogleCalendar = event.category === GOOGLE_CALENDAR_EVENT_CATEGORY;
  const isTodoist = event.category === TODOIST_EVENT_CATEGORY;
  const isExternal = isImported || isGoogleTask || isGoogleCalendar || isTodoist;
  const group = getSportGroup(event.type);
  const time = getEventTimeLabel(event.startDateLocal);
  const state = compliance?.state ?? "upcoming";
  const percent = compliance?.percent ?? null;
  const stateLabel = getComplianceLabel(state, isNote);
  const targets: string[] = [];
  if (event.plannedTimeSeconds !== null) {
    targets.push(formatDurationShort(event.plannedTimeSeconds));
  }
  if (event.plannedDistanceMeters !== null) {
    targets.push(formatDistanceShort(event.plannedDistanceMeters, unitSystem));
  }
  const meta = [
    time ?? (isNote ? null : "All day"),
    event.type && !isNote
      ? getSportLabel(event.type)
      : formatEventCategory(event.category),
    ...targets,
  ].filter(Boolean) as string[];
  const load = loadText(event.plannedLoad);
  const ariaState = isNote
    ? "note"
    : isImported
      ? "imported calendar"
      : isGoogleTask
        ? "google task"
        : isGoogleCalendar
          ? "google calendar"
          : isTodoist
            ? "todoist task"
            : percent !== null && state !== "upcoming"
              ? `${stateLabel.toLowerCase()} ${percent} percent`
              : stateLabel.toLowerCase();
  const coachLabel = event.fromCoach
    ? `From coach ${event.fromCoach.name}`
    : null;

  return (
    <button
      type="button"
      onClick={onOpenDay}
      aria-label={`${event.name}, ${ariaState}${
        coachLabel ? `, ${coachLabel}` : ""
      }${meta.length ? `, ${meta.join(", ")}` : ""}${
        isNote || isExternal ? "" : `, load ${load}`
      }. Open day insights`}
      className={cn(
        "flex w-full items-stretch overflow-hidden rounded-lg border border-dashed border-outline-strong bg-transparent text-left transition-colors duration-150 hover:bg-surface-muted/50",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "w-[3px] shrink-0",
          isNote
            ? "bg-outline-strong/50"
            : cn(SPORT_TONES[group].spine, "opacity-55"),
        )}
      />
      <span className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5">
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span className="truncate text-[0.85rem] font-medium text-on-surface">
              {event.name}
            </span>
            {isNote ? (
              <StickyNote
                aria-hidden="true"
                className="size-3.5 shrink-0 text-muted"
              />
            ) : isImported || isGoogleCalendar ? (
              <CalendarDays
                aria-hidden="true"
                className="size-3.5 shrink-0 text-muted"
              />
            ) : isGoogleTask ? (
              <ListChecks
                aria-hidden="true"
                className="size-3.5 shrink-0 text-muted"
              />
            ) : isTodoist ? (
              <ListTodo
                aria-hidden="true"
                className="size-3.5 shrink-0 text-muted"
              />
            ) : null}
            {isExternal ? null : (
              <ComplianceBadge note={isNote} state={state} percent={percent} />
            )}
            {coachLabel ? (
              <span className="shrink-0 rounded-full border border-outline bg-surface-muted px-2 py-0.5 text-[0.64rem] font-medium leading-none text-muted">
                {coachLabel}
              </span>
            ) : null}
          </span>
          {isNote && event.description ? (
            <span className="mt-1 line-clamp-2 whitespace-pre-line text-[0.72rem] leading-relaxed text-muted">
              {event.description}
            </span>
          ) : meta.length > 0 ? (
            <span className="tnum mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.72rem] text-muted">
              {meta.map((part, index) => (
                <span key={`${part}-${index}`}>{part}</span>
              ))}
            </span>
          ) : null}
          {isExternal && !isNote && event.description ? (
            <span className="mt-1 line-clamp-2 whitespace-pre-line text-[0.72rem] leading-relaxed text-muted">
              {event.description}
            </span>
          ) : null}
        </span>
        {!isNote && !isExternal ? (
          <span className="shrink-0 text-right">
            <span className="block text-[0.62rem] text-muted">Load</span>
            <span className="tnum block text-[0.85rem] font-medium text-on-surface">
              {load}
            </span>
          </span>
        ) : null}
      </span>
    </button>
  );
}
