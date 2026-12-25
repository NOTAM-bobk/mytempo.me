"use client";

import type { CSSProperties } from "react";
import { CircleCheck } from "lucide-react";
import { SPORT_COLORS } from "@/components/ui/sport-mark";
import { getEventTimeLabel } from "@/lib/calendar-format";
import type { CoachDayGroup } from "@/lib/coach/agenda";
import type { CoachCalendarActivity } from "@/lib/coach/types";
import { getSportGroup, getSportLabel } from "@/lib/sports";
import {
  formatDistanceShort,
  formatDurationShort,
  type UnitSystem,
} from "@/lib/units";
import { cn } from "@/lib/utils";

export type CoachSportStyle = CSSProperties & { "--sport": string };

export function coachSportStyle(color: string): CoachSportStyle {
  return { "--sport": color };
}

export function coachPlanColor(
  category: string,
  type: string | null,
): string {
  if (category === "NOTE") return "var(--sport-other)";
  return SPORT_COLORS[getSportGroup(type)];
}

export function coachActivityColor(type: string | null): string {
  return SPORT_COLORS[getSportGroup(type)];
}

/** One athlete name, or how many athletes share the planned session. */
export function coachGroupWho(group: CoachDayGroup): string {
  if (group.entries.length === 1) return group.entries[0]!.athlete.name;
  return `${group.entries.length} athletes`;
}

/** Short line under a planned session in month cells. */
export function coachGroupMeta(
  group: CoachDayGroup,
  singleAthlete: boolean,
): string {
  const { event } = group;
  const isNote = event.category === "NOTE";
  const time = getEventTimeLabel(event.startDateLocal);
  if (isNote) return singleAthlete ? "Note" : coachGroupWho(group);
  if (singleAthlete) return time ?? "All day";
  return `${time ?? "All day"} · ${coachGroupWho(group)}`;
}

/** Short line under a completed activity in month cells. */
export function coachActivityMeta(
  activity: CoachCalendarActivity,
  singleAthlete: boolean,
  unitSystem: UnitSystem,
): string {
  if (!singleAthlete) return activity.athlete.name;
  if (activity.distanceMeters !== null && activity.distanceMeters > 0) {
    return formatDistanceShort(activity.distanceMeters, unitSystem);
  }
  if (activity.movingTimeSeconds !== null && activity.movingTimeSeconds > 0) {
    return formatDurationShort(activity.movingTimeSeconds);
  }
  return activity.type ? getSportLabel(activity.type) : "Completed";
}

/** Compact planned bar for month grid cells. The cell button handles clicks. */
export function CoachPlanBar({
  group,
  singleAthlete,
}: {
  group: CoachDayGroup;
  singleAthlete: boolean;
}) {
  const { event } = group;
  const color = coachPlanColor(event.category, event.type);
  const meta = coachGroupMeta(group, singleAthlete);
  return (
    <span
      aria-hidden="true"
      style={coachSportStyle(color)}
      className="flex min-w-0 overflow-hidden rounded-md border border-dashed border-[color:color-mix(in_oklab,var(--sport)_55%,transparent)] bg-[color:color-mix(in_oklab,var(--sport)_7%,var(--surface))]"
    >
      <span className="w-1 shrink-0 bg-[color:color-mix(in_oklab,var(--sport)_55%,transparent)]" />
      <span className="min-w-0 flex-1 px-2 py-1.5">
        <span className="block truncate text-[0.76rem] font-medium leading-tight text-on-surface">
          {event.name}
        </span>
        {meta ? (
          <span className="tnum mt-0.5 block truncate text-[0.66rem] font-medium leading-tight text-muted">
            {meta}
          </span>
        ) : null}
      </span>
    </span>
  );
}

/** Compact completed activity bar for month grid cells. */
export function CoachActivityBar({
  activity,
  singleAthlete,
  unitSystem,
}: {
  activity: CoachCalendarActivity;
  singleAthlete: boolean;
  unitSystem: UnitSystem;
}) {
  const color = coachActivityColor(activity.type);
  const meta = coachActivityMeta(activity, singleAthlete, unitSystem);
  return (
    <span
      aria-hidden="true"
      style={coachSportStyle(color)}
      className="flex min-w-0 overflow-hidden rounded-md border border-[color:color-mix(in_oklab,var(--sport)_24%,transparent)] bg-[color:color-mix(in_oklab,var(--sport)_15%,var(--surface))]"
    >
      <span className="w-1 shrink-0 bg-[color:var(--sport)]" />
      <span className="min-w-0 flex-1 px-2 py-1.5">
        <span className="block truncate text-[0.76rem] font-semibold leading-tight text-on-surface">
          {activity.name}
        </span>
        {meta ? (
          <span className="tnum mt-0.5 block truncate text-[0.66rem] font-medium leading-tight text-muted">
            {meta}
          </span>
        ) : null}
      </span>
    </span>
  );
}

function planDetailMeta(
  group: CoachDayGroup,
  unitSystem: UnitSystem,
): string[] {
  const { event } = group;
  if (event.category === "NOTE") return ["Note"];
  const meta: string[] = [];
  const time = getEventTimeLabel(event.startDateLocal);
  meta.push(time ?? "All day");
  if (event.type) meta.push(getSportLabel(event.type));
  if (event.plannedTimeSeconds !== null) {
    meta.push(formatDurationShort(event.plannedTimeSeconds));
  }
  if (event.plannedDistanceMeters !== null) {
    meta.push(formatDistanceShort(event.plannedDistanceMeters, unitSystem));
  }
  return meta;
}

function activityDetailMeta(
  activity: CoachCalendarActivity,
  unitSystem: UnitSystem,
): string[] {
  const meta: string[] = [];
  const time = getEventTimeLabel(activity.startDateLocal);
  if (time) meta.push(time);
  if (activity.type) meta.push(getSportLabel(activity.type));
  if (activity.movingTimeSeconds !== null && activity.movingTimeSeconds > 0) {
    meta.push(formatDurationShort(activity.movingTimeSeconds));
  }
  if (activity.distanceMeters !== null && activity.distanceMeters > 0) {
    meta.push(formatDistanceShort(activity.distanceMeters, unitSystem));
  }
  return meta;
}

/** Planned session card for week and agenda views. Opens the day panel. */
export function CoachPlanCard({
  group,
  singleAthlete,
  unitSystem,
  onOpenDay,
  className,
}: {
  group: CoachDayGroup;
  singleAthlete: boolean;
  unitSystem: UnitSystem;
  onOpenDay: () => void;
  className?: string;
}) {
  const { event } = group;
  const color = coachPlanColor(event.category, event.type);
  const who = coachGroupWho(group);
  const meta = planDetailMeta(group, unitSystem);
  return (
    <button
      type="button"
      onClick={onOpenDay}
      style={coachSportStyle(color)}
      aria-label={`${event.name}, planned for ${who}${
        meta.length > 0 ? `, ${meta.join(", ")}` : ""
      }. Open day`}
      className={cn(
        "flex w-full min-w-0 items-stretch overflow-hidden rounded-lg border border-dashed border-[color:color-mix(in_oklab,var(--sport)_55%,transparent)] bg-[color:color-mix(in_oklab,var(--sport)_7%,var(--surface))] text-left transition-colors duration-150 hover:bg-[color:color-mix(in_oklab,var(--sport)_12%,var(--surface))] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="w-[3px] shrink-0 bg-[color:color-mix(in_oklab,var(--sport)_55%,transparent)]"
      />
      <span className="min-w-0 flex-1 px-2.5 py-2">
        <span className="block break-words text-[0.8rem] font-medium leading-snug text-on-surface">
          {event.name}
        </span>
        {meta.length > 0 ? (
          <span className="tnum mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.68rem] text-muted">
            {meta.map((part, index) => (
              <span key={`${part}-${index}`}>{part}</span>
            ))}
          </span>
        ) : null}
        {!singleAthlete ? (
          <span className="mt-1 block truncate text-[0.68rem] font-medium text-muted">
            {who}
          </span>
        ) : null}
      </span>
    </button>
  );
}

/** Completed activity card for week and agenda views. Opens the day panel. */
export function CoachActivityCard({
  activity,
  singleAthlete,
  unitSystem,
  onOpenDay,
  className,
}: {
  activity: CoachCalendarActivity;
  singleAthlete: boolean;
  unitSystem: UnitSystem;
  onOpenDay: () => void;
  className?: string;
}) {
  const color = coachActivityColor(activity.type);
  const meta = activityDetailMeta(activity, unitSystem);
  return (
    <button
      type="button"
      onClick={onOpenDay}
      style={coachSportStyle(color)}
      aria-label={`${activity.name}, completed by ${activity.athlete.name}${
        meta.length > 0 ? `, ${meta.join(", ")}` : ""
      }. Open day`}
      className={cn(
        "flex w-full min-w-0 items-stretch overflow-hidden rounded-lg border border-[color:color-mix(in_oklab,var(--sport)_24%,transparent)] bg-[color:color-mix(in_oklab,var(--sport)_12%,var(--surface))] text-left transition-colors duration-150 hover:bg-[color:color-mix(in_oklab,var(--sport)_18%,var(--surface))] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="w-[3px] shrink-0 bg-[color:var(--sport)]"
      />
      <span className="min-w-0 flex-1 px-2.5 py-2">
        <span className="flex min-w-0 items-start gap-1.5">
          <span className="min-w-0 flex-1 break-words text-[0.8rem] font-semibold leading-snug text-on-surface">
            {activity.name}
          </span>
          <CircleCheck
            aria-hidden="true"
            className="mt-0.5 size-3.5 shrink-0 text-[var(--sport)]"
            strokeWidth={2}
          />
        </span>
        {meta.length > 0 ? (
          <span className="tnum mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.68rem] text-muted">
            {meta.map((part, index) => (
              <span key={`${part}-${index}`}>{part}</span>
            ))}
          </span>
        ) : null}
        {!singleAthlete ? (
          <span className="mt-1 block truncate text-[0.68rem] font-medium text-muted">
            {activity.athlete.name}
          </span>
        ) : null}
      </span>
    </button>
  );
}
