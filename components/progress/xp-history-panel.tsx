"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import {
  SegmentedControl,
  type SegmentedOption,
} from "@/components/ui/segmented-control";
import { formatDayShort } from "@/lib/calendar-format";
import type { XpEvent, XpEventType } from "@/lib/progress/types";
import { MAX_COMPLETED_XP_PER_DAY, XP_RULES } from "@/lib/progress/xp";

type XpFilter = "all" | "training" | "recovery" | "bonus";

const FILTER_OPTIONS: readonly SegmentedOption<XpFilter>[] = [
  { value: "all", label: "All" },
  { value: "training", label: "Training" },
  { value: "recovery", label: "Recovery" },
  { value: "bonus", label: "Bonuses" },
];

const FILTER_TYPES: Record<
  Exclude<XpFilter, "all">,
  readonly XpEventType[]
> = {
  training: ["planned_workout_completed", "easy_day_discipline"],
  recovery: ["rest_day_honored", "smart_recovery_swap"],
  bonus: [
    "weekly_compliance_bonus",
    "achievement_unlocked",
    "silent_pr_unlocked",
  ],
};

const TYPE_LABEL: Record<XpEventType, string> = {
  planned_workout_completed: "Workout",
  easy_day_discipline: "Easy day",
  rest_day_honored: "Rest day",
  smart_recovery_swap: "Recovery swap",
  weekly_compliance_bonus: "Weekly bonus",
  achievement_unlocked: "Badge",
  silent_pr_unlocked: "Silent PR",
};

const MAX_ROWS = 150;

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-lg bg-surface-muted/60 px-2.5 py-2">
      <dt className="text-[0.68rem] font-medium leading-snug text-muted">
        {label}
      </dt>
      <dd className="tnum mt-0.5 text-sm font-semibold text-on-surface">
        {value}
      </dd>
    </div>
  );
}

export function XpHistoryPanel({
  events,
  totalXp,
  consistentWeeks,
}: {
  events: readonly XpEvent[];
  totalXp: number;
  consistentWeeks: number;
}) {
  const [filter, setFilter] = useState<XpFilter>("all");

  const filtered = useMemo(() => {
    if (filter === "all") return events;
    const allowed = new Set<XpEventType>(FILTER_TYPES[filter]);
    return events.filter((event) => allowed.has(event.type));
  }, [events, filter]);
  const visible = filtered.slice(0, MAX_ROWS);

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-on-surface">XP history</h3>
          <p className="mt-0.5 max-w-2xl text-sm leading-relaxed text-muted">
            Every point has a reason. Workouts pay {XP_RULES.plannedWorkoutCompleted}{" "}
            XP (max {MAX_COMPLETED_XP_PER_DAY} per day), easy-day discipline{" "}
            {XP_RULES.easyDayDiscipline} XP, rest days {XP_RULES.restDayHonored}{" "}
            XP, recovery swaps {XP_RULES.smartRecoverySwap} XP, and weeks at
            80% or higher {XP_RULES.weeklyComplianceBonus} XP. Extra volume
            earns nothing.
          </p>
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
        <Stat label="Total XP" value={totalXp.toLocaleString("en-US")} />
        <Stat
          label="Consistent weeks (80%+)"
          value={String(consistentWeeks)}
        />
        <Stat label="Entries" value={events.length.toLocaleString("en-US")} />
      </dl>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <span id="xp-filter-label" className="sr-only">
          Filter XP history
        </span>
        <SegmentedControl
          name="xp-filter"
          value={filter}
          options={FILTER_OPTIONS}
          onChange={setFilter}
          labelledBy="xp-filter-label"
        />
        {filtered.length > MAX_ROWS ? (
          <span className="text-xs text-muted">
            Showing the latest {MAX_ROWS} of {filtered.length} entries.
          </span>
        ) : null}
      </div>

      {visible.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-outline bg-surface-muted/40 px-4 py-5 text-sm text-muted">
          No XP entries in this view yet. Complete a planned session, honor a
          rest day, or finish a week at 80% or higher to start the log.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-outline border-t border-outline">
          {visible.map((event) => {
            const day = event.timestampIso.slice(0, 10);
            return (
              <li
                key={event.id}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-medium text-on-surface">
                    <span className="min-w-0 break-words">{event.title}</span>
                    <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[0.65rem] font-semibold text-muted">
                      {TYPE_LABEL[event.type]}
                    </span>
                  </p>
                  <p className="tnum mt-0.5 text-xs text-muted">
                    {formatDayShort(day, true)}
                    {event.sourceActivityId ? (
                      <>
                        {" · "}
                        <Link
                          href={`/activities/${encodeURIComponent(
                            event.sourceActivityId,
                          )}`}
                          className="inline-flex items-center gap-0.5 font-medium text-secondary underline-offset-2 hover:underline"
                        >
                          View activity
                          <ArrowUpRight
                            aria-hidden="true"
                            className="size-3"
                            strokeWidth={1.8}
                          />
                        </Link>
                      </>
                    ) : null}
                  </p>
                </div>
                <span className="tnum shrink-0 text-sm font-semibold text-secondary">
                  +{event.xp} XP
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
