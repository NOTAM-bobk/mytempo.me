import { formatDateRange } from "@/lib/calendar-format";
import type { WeekSummary } from "@/lib/calendar";
import { addDays, type DateKey } from "@/lib/date-keys";
import {
  formatDistanceShort,
  formatDurationShort,
  formatElevation,
  type UnitSystem,
} from "@/lib/units";

function WeekStat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <span className="block min-w-0">
      <span className="block text-[0.62rem] font-semibold uppercase tracking-[0.1em] text-muted">
        {label}
      </span>
      <span className="tnum mt-0.5 block truncate text-sm font-semibold text-on-surface">
        {value}
      </span>
      {hint ? (
        <span className="tnum mt-0.5 block truncate text-[0.65rem] text-muted">
          {hint}
        </span>
      ) : null}
    </span>
  );
}

/** Compact weekly summaries under the month grid; each row opens that week. */
export function WeeklyBreakdown({
  summaries,
  todayKey,
  unitSystem,
  onOpenWeek,
}: {
  summaries: readonly WeekSummary[];
  todayKey: DateKey;
  unitSystem: UnitSystem;
  onOpenWeek: (weekStart: DateKey) => void;
}) {
  if (summaries.length === 0) return null;

  return (
    <div className="border-t border-outline">
      <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1 px-4 pb-1 pt-4 sm:px-6 sm:pt-5">
        <h3 className="display-title text-[1.3rem] text-on-surface">
          Weekly totals
        </h3>
        <p className="text-xs text-muted">Tap a week to open it</p>
      </div>
      <ul className="mt-2 divide-y divide-outline border-t border-outline">
        {summaries.map((summary) => {
          const weekEnd = addDays(summary.weekStart, 6);
          const isCurrentWeek =
            todayKey >= summary.weekStart && todayKey <= weekEnd;
          const sessionLabel = `${summary.completedCount} ${
            summary.completedCount === 1 ? "session" : "sessions"
          }`;

          return (
            <li key={summary.weekStart}>
              <button
                type="button"
                onClick={() => onOpenWeek(summary.weekStart)}
                className="group grid w-full grid-cols-2 gap-x-3 gap-y-2.5 px-4 py-3.5 text-left transition-colors hover:bg-surface-container/50 sm:grid-cols-[minmax(0,1.15fr)_repeat(4,minmax(0,0.85fr))] sm:items-center sm:gap-4 sm:px-6"
              >
                <span className="col-span-2 block min-w-0 sm:col-span-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-on-surface">
                      {formatDateRange(summary.weekStart, weekEnd)}
                    </span>
                    {isCurrentWeek ? (
                      <span className="rounded-full bg-secondary-container px-2 py-0.5 text-[0.6rem] font-semibold uppercase leading-none tracking-wide text-on-secondary-container">
                        This week
                      </span>
                    ) : null}
                  </span>
                  <span className="mt-0.5 block text-xs text-muted">
                    {sessionLabel}
                    {summary.plannedCount > 0
                      ? ` · ${summary.plannedCount} planned`
                      : ""}
                  </span>
                </span>
                <WeekStat
                  label="Time"
                  value={formatDurationShort(summary.timeSeconds)}
                  hint={
                    summary.plannedTimeSeconds !== null
                      ? `of ${formatDurationShort(summary.plannedTimeSeconds)}`
                      : undefined
                  }
                />
                <WeekStat
                  label="Distance"
                  value={formatDistanceShort(
                    summary.distanceMeters,
                    unitSystem,
                  )}
                  hint={
                    summary.plannedDistanceMeters !== null
                      ? `of ${formatDistanceShort(
                          summary.plannedDistanceMeters,
                          unitSystem,
                        )}`
                      : undefined
                  }
                />
                <WeekStat
                  label="Elevation"
                  value={formatElevation(
                    summary.elevationMeters,
                    unitSystem,
                  )}
                />
                <WeekStat
                  label="Load"
                  value={String(Math.round(summary.load))}
                  hint={
                    summary.plannedLoad !== null
                      ? `of ${Math.round(summary.plannedLoad)} planned`
                      : undefined
                  }
                />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
