import { getActivityDateKey, type WeekSummary } from "@/lib/calendar";
import { formatWeekLabel } from "@/lib/calendar-format";
import type { ActivitySummary } from "@/lib/intervals/types";
import {
  getSportGroup,
  SPORT_GROUP_IDS,
  SPORT_GROUPS,
  type SportGroupId,
} from "@/lib/sports";
import { SPORT_TONES } from "@/components/ui/sport-mark";
import {
  formatDistanceShort,
  formatDurationShort,
  formatElevation,
  type UnitSystem,
} from "@/lib/units";
import { cn } from "@/lib/utils";

function SummaryStat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="min-w-0 rounded-2xl border border-outline bg-surface px-4 py-3.5 shadow-panel">
      <dt className="text-xs font-medium text-muted">{label}</dt>
      <dd className="display-number tnum mt-1 truncate text-[1.35rem] text-on-surface sm:text-[1.5rem]">
        {value}
      </dd>
      {hint ? (
        <dd className="tnum mt-0.5 truncate text-[0.68rem] text-muted">
          {hint}
        </dd>
      ) : null}
    </div>
  );
}

function PlannedProgress({
  label,
  completedText,
  plannedText,
  percent,
}: {
  label: string;
  completedText: string;
  plannedText: string;
  percent: number;
}) {
  const width = Math.max(0, Math.min(100, percent));
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-xs">
        <span className="font-medium text-muted">{label}</span>
        <span className="tnum text-on-surface">
          <span className="font-semibold">{completedText}</span>
          <span className="text-muted"> / {plannedText} planned</span>
        </span>
      </div>
      <div
        aria-hidden="true"
        className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-high"
      >
        <div
          className="bar-grow-x h-full rounded-full bg-secondary"
          style={{ width: `${width}%` }}
        />
      </div>
    </div>
  );
}

function progressPercent(completed: number, planned: number): number {
  if (planned > 0) return Math.round((completed / planned) * 100);
  return completed > 0 ? 100 : 0;
}

function buildSportMix(
  activities: readonly ActivitySummary[],
  weekStart: string,
  weekEnd: string,
): { totalSeconds: number; rows: { group: SportGroupId; seconds: number }[] } {
  const totals = new Map<SportGroupId, number>();
  let totalSeconds = 0;

  for (const activity of activities) {
    const day = getActivityDateKey(activity);
    if (!day || day < weekStart || day > weekEnd) continue;
    const seconds = activity.movingTimeSeconds ?? 0;
    if (seconds <= 0) continue;
    const group = getSportGroup(activity.type);
    totals.set(group, (totals.get(group) ?? 0) + seconds);
    totalSeconds += seconds;
  }

  const rows = SPORT_GROUP_IDS.map((group) => ({
    group,
    seconds: totals.get(group) ?? 0,
  }))
    .filter((row) => row.seconds > 0)
    .sort((a, b) => b.seconds - a.seconds);

  return { totalSeconds, rows };
}

export function WeeklySummary({
  summary,
  activities,
  unitSystem,
  hasSportFilters,
  onClearFilters,
}: {
  summary: WeekSummary;
  activities: readonly ActivitySummary[];
  unitSystem: UnitSystem;
  hasSportFilters: boolean;
  onClearFilters: () => void;
}) {
  const hasPlannedBlock =
    summary.plannedTimeSeconds !== null ||
    summary.plannedDistanceMeters !== null ||
    summary.plannedLoad !== null;

  const mix = buildSportMix(activities, summary.weekStart, summary.weekEnd);
  const sessionLabel = `${summary.completedCount} ${
    summary.completedCount === 1 ? "session" : "sessions"
  }`;
  const plannedLabel = `${summary.plannedCount} planned`;

  return (
    <section
      aria-label="Weekly summary"
      className="border-y border-outline bg-surface-muted/50 px-4 py-5 sm:px-6 sm:py-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div>
          <p className="text-xs font-medium text-secondary">
            Weekly summary
          </p>
          <h3 className="display-title mt-1 text-[1.3rem] text-on-surface sm:text-[1.45rem]">
            {formatWeekLabel(summary.weekStart)}
          </h3>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-outline bg-surface px-2.5 py-1 text-xs font-medium text-on-surface shadow-panel">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-secondary" />
          {sessionLabel}
        </span>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <SummaryStat
          label="Time"
          value={formatDurationShort(summary.timeSeconds)}
          hint={
            summary.plannedTimeSeconds !== null
              ? `of ${formatDurationShort(summary.plannedTimeSeconds)} planned`
              : undefined
          }
        />
        <SummaryStat
          label="Distance"
          value={formatDistanceShort(summary.distanceMeters, unitSystem)}
          hint={
            summary.plannedDistanceMeters !== null
              ? `of ${formatDistanceShort(summary.plannedDistanceMeters, unitSystem)} planned`
              : undefined
          }
        />
        <SummaryStat
          label="Elevation"
          value={formatElevation(summary.elevationMeters, unitSystem)}
        />
        <SummaryStat
          label="Training load"
          value={String(Math.round(summary.load))}
          hint={
            summary.plannedLoad !== null
              ? `of ${Math.round(summary.plannedLoad)} planned`
              : undefined
          }
        />
      </dl>

      {hasPlannedBlock ? (
        <div className="mt-4 rounded-2xl border border-outline bg-surface p-4 shadow-panel">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-semibold text-on-surface">
              Planned vs completed
            </h4>
            <span className="text-xs text-muted">{plannedLabel}</span>
          </div>
          <div className="mt-3 space-y-3">
            {summary.plannedTimeSeconds !== null ? (
              <PlannedProgress
                label="Time"
                completedText={formatDurationShort(summary.timeSeconds)}
                plannedText={formatDurationShort(summary.plannedTimeSeconds)}
                percent={progressPercent(
                  summary.timeSeconds,
                  summary.plannedTimeSeconds,
                )}
              />
            ) : null}
            {summary.plannedDistanceMeters !== null ? (
              <PlannedProgress
                label="Distance"
                completedText={formatDistanceShort(
                  summary.distanceMeters,
                  unitSystem,
                )}
                plannedText={formatDistanceShort(
                  summary.plannedDistanceMeters,
                  unitSystem,
                )}
                percent={progressPercent(
                  summary.distanceMeters,
                  summary.plannedDistanceMeters,
                )}
              />
            ) : null}
            {summary.plannedLoad !== null ? (
              <PlannedProgress
                label="Training load"
                completedText={String(Math.round(summary.load))}
                plannedText={String(Math.round(summary.plannedLoad))}
                percent={progressPercent(summary.load, summary.plannedLoad)}
              />
            ) : null}
          </div>
        </div>
      ) : summary.plannedCount > 0 ? (
        <p className="mt-4 text-xs leading-relaxed text-muted">
          Planned sessions this week do not have targets.
        </p>
      ) : summary.completedCount > 0 ? (
        <p className="mt-4 text-xs leading-relaxed text-muted">
          No planned workouts on the calendar this week.
        </p>
      ) : null}

      {mix.rows.length > 1 ? (
        <div className="mt-5">
          <div
            aria-hidden="true"
            className="flex h-2 overflow-hidden rounded-full bg-surface-high"
          >
            {mix.rows.map((row) => (
              <span
                key={row.group}
                className={cn("h-full", SPORT_TONES[row.group].bar)}
                style={{
                  width: `${(row.seconds / mix.totalSeconds) * 100}%`,
                }}
              />
            ))}
          </div>
          <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">
            {mix.rows.map((row) => (
              <li key={row.group} className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className={cn(
                    "size-2 rounded-full",
                    SPORT_TONES[row.group].dot,
                  )}
                />
                <span className="font-medium text-on-surface">
                  {SPORT_GROUPS[row.group].label}
                </span>
                <span className="tnum">
                  {Math.round((row.seconds / mix.totalSeconds) * 100)}%
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {summary.completedCount === 0 ? (
        <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-relaxed text-muted">
          <span>
            {hasSportFilters
              ? "No completed sessions match these sport filters in this week."
              : "No completed sessions logged this week."}
          </span>
          {hasSportFilters ? (
            <button
              type="button"
              onClick={onClearFilters}
              className="font-semibold text-secondary underline-offset-4 hover:underline"
            >
              Clear sport filters
            </button>
          ) : null}
        </p>
      ) : null}
    </section>
  );
}
