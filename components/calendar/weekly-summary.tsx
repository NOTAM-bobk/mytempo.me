import { getActivityDateKey, type WeekSummary } from "@/lib/calendar";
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
    <div className="min-w-0">
      <dt className="text-[0.7rem] font-medium text-muted">{label}</dt>
      <dd className="mt-1 flex flex-wrap items-baseline gap-x-1.5">
        <span className="display-number tnum text-[1.15rem] leading-none text-on-surface">
          {value}
        </span>
        {hint ? (
          <span className="tnum text-[0.7rem] text-muted">{hint}</span>
        ) : null}
      </dd>
    </div>
  );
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
  const mix = buildSportMix(activities, summary.weekStart, summary.weekEnd);
  const sessionText = `${summary.completedCount} ${
    summary.completedCount === 1 ? "session" : "sessions"
  } completed`;
  const plannedText =
    summary.plannedCount > 0 ? `${summary.plannedCount} planned` : null;

  return (
    <section
      aria-label="Weekly summary"
      className="border-b border-outline bg-surface-muted/40 px-4 py-4 sm:px-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
          <h3 className="display-title text-[1.05rem] text-on-surface">
            Week totals
          </h3>
          <p className="tnum text-xs text-muted">
            {sessionText}
            {plannedText ? `, ${plannedText}` : ""}
          </p>
        </div>
        {hasSportFilters ? (
          <button
            type="button"
            onClick={onClearFilters}
            className="text-xs font-medium text-muted underline decoration-outline-strong underline-offset-4 transition-colors hover:text-on-surface"
          >
            Clear sport filters
          </button>
        ) : null}
      </div>

      <dl className="mt-3.5 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4 sm:gap-x-8">
        <SummaryStat
          label="Time"
          value={formatDurationShort(summary.timeSeconds)}
          hint={
            summary.plannedTimeSeconds !== null
              ? `of ${formatDurationShort(summary.plannedTimeSeconds)}`
              : undefined
          }
        />
        <SummaryStat
          label="Distance"
          value={formatDistanceShort(summary.distanceMeters, unitSystem)}
          hint={
            summary.plannedDistanceMeters !== null
              ? `of ${formatDistanceShort(summary.plannedDistanceMeters, unitSystem)}`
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
              ? `of ${Math.round(summary.plannedLoad)}`
              : undefined
          }
        />
      </dl>

      {mix.rows.length > 1 ? (
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
          <div
            aria-hidden="true"
            className="flex h-1 w-full max-w-[200px] overflow-hidden rounded-full bg-surface-high"
          >
            {mix.rows.map((row) => (
              <span
                key={row.group}
                className={SPORT_TONES[row.group].bar}
                style={{
                  width: `${(row.seconds / mix.totalSeconds) * 100}%`,
                }}
              />
            ))}
          </div>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[0.7rem] text-muted">
            {mix.rows.map((row) => (
              <li key={row.group} className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className={`size-1.5 rounded-full ${SPORT_TONES[row.group].dot}`}
                />
                <span className="text-on-surface">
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
        <p className="mt-3 text-xs leading-relaxed text-muted">
          {hasSportFilters
            ? "No completed sessions match these sport filters in this week."
            : "No completed sessions logged this week yet."}
        </p>
      ) : null}
    </section>
  );
}
