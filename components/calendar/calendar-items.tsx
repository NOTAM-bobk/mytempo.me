import { StickyNote } from "lucide-react";
import { ComplianceBadge } from "@/components/calendar/compliance-badge";
import { LimitedBadge } from "@/components/ui/limited-badge";
import {
  SPORT_TONES,
  SportGlyph,
  SportTile,
} from "@/components/ui/sport-mark";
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
  onOpenDay,
  className,
}: {
  activity: ActivitySummary;
  unitSystem: UnitSystem;
  onOpenDay: () => void;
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
    <button
      type="button"
      onClick={onOpenDay}
      aria-label={`${activity.name}${details ? `, ${details}` : ""}, load ${load}. Open day details`}
      className={cn(
        "group flex w-full items-center gap-3 rounded-2xl border px-3 py-2.5 text-left transition-colors duration-150",
        limited
          ? "border-dashed border-outline-strong bg-transparent hover:bg-surface-container/50"
          : "border-outline bg-surface-container/45 hover:border-outline-strong hover:bg-surface-container",
        className,
      )}
    >
      <SportTile group={group} size="sm" muted={limited} />
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="truncate text-sm font-semibold text-on-surface">
            {activity.name}
          </span>
          {limited ? <LimitedBadge /> : null}
        </span>
        <span className="tnum mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted">
          {limited ? (
            <span>Strava · details unavailable</span>
          ) : (
            <>
              {time ? <span>{time}</span> : null}
              {time && duration ? (
                <span aria-hidden="true">·</span>
              ) : null}
              {duration ? <span>{duration}</span> : null}
              {duration && distance ? (
                <span aria-hidden="true">·</span>
              ) : null}
              {distance ? <span>{distance}</span> : null}
              {!time && !duration && !distance ? (
                <span>{sportLabel}</span>
              ) : null}
            </>
          )}
        </span>
      </span>
      <span className="shrink-0 text-right">
        <span className="block text-[0.62rem] font-semibold uppercase tracking-[0.1em] text-muted">
          Load
        </span>
        <span className="tnum block text-sm font-semibold text-on-surface">
          {load}
        </span>
      </span>
    </button>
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
    event.type && !isNote ? getSportLabel(event.type) : formatEventCategory(event.category),
    ...targets,
  ].filter(Boolean) as string[];
  const load = loadText(event.plannedLoad);
  const ariaState = isNote
    ? "note"
    : percent !== null && state !== "upcoming"
      ? `${stateLabel.toLowerCase()} ${percent} percent`
      : stateLabel.toLowerCase();

  return (
    <button
      type="button"
      onClick={onOpenDay}
      aria-label={`${event.name}, ${ariaState}${
        meta.length ? `, ${meta.join(", ")}` : ""
      }${isNote ? "" : `, load ${load}`}. Open day details`}
      className={cn(
        "flex w-full items-center gap-3 rounded-2xl border border-dashed border-outline-strong bg-transparent px-3 py-2.5 text-left transition-colors duration-150 hover:bg-surface-container/50",
        className,
      )}
    >
      {isNote ? (
        <span
          aria-hidden="true"
          className="grid size-9 shrink-0 place-items-center rounded-xl bg-surface-container text-muted"
        >
          <StickyNote className="size-4" />
        </span>
      ) : (
        <span
          aria-hidden="true"
          className={cn(
            "grid size-9 shrink-0 place-items-center rounded-xl border border-dashed border-outline-strong",
            SPORT_TONES[group].text,
          )}
        >
          <SportGlyph group={group} className="size-4" />
        </span>
      )}

      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="truncate text-sm font-semibold text-on-surface">
            {event.name}
          </span>
          <ComplianceBadge
            note={isNote}
            state={state}
            percent={percent}
          />
        </span>
        {isNote && event.description ? (
          <span className="mt-1 line-clamp-2 whitespace-pre-line text-xs leading-relaxed text-muted">
            {event.description}
          </span>
        ) : meta.length > 0 ? (
          <span className="tnum mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted">
            {meta.map((part, index) => (
              <span key={`${part}-${index}`} className="inline-flex items-center gap-1.5">
                {index > 0 ? <span aria-hidden="true">·</span> : null}
                {part}
              </span>
            ))}
          </span>
        ) : null}
      </span>

      {!isNote ? (
        <span className="shrink-0 text-right">
          <span className="block text-[0.62rem] font-semibold uppercase tracking-[0.1em] text-muted">
            Load
          </span>
          <span className="tnum block text-sm font-semibold text-on-surface">
            {load}
          </span>
        </span>
      ) : null}
    </button>
  );
}
