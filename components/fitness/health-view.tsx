"use client";

import { useMemo } from "react";
import {
  ArrowRight,
  HeartPulse,
  Minus,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { EmptyPanel } from "@/components/fitness/empty-panel";
import { HealthHistoryChart } from "@/components/fitness/health-history-chart";
import { HealthShape } from "@/components/fitness/health-shape";
import { AnimatedValue } from "@/components/ui/animated-value";
import { Reveal } from "@/components/ui/reveal";
import type { DateRange } from "@/lib/calendar";
import { formatDayShort } from "@/lib/calendar-format";
import { dateKeyToUtcMs, MIN_DATE_KEY, type DateKey } from "@/lib/date-keys";
import {
  buildHealthAssessment,
  buildHealthHistory,
  type HealthDimension,
  type HealthGrade,
  type HealthHistory,
  type HealthReasonTone,
  type HealthTone,
} from "@/lib/health";
import type { WellnessDay } from "@/lib/intervals/types";
import { cn } from "@/lib/utils";

const GRADE_TONE: Record<HealthTone, string> = {
  strong: "bg-secondary-container text-on-secondary-container",
  steady: "bg-surface-container text-muted",
  watch: "bg-error-container text-on-error-container",
};

const REASON_DOT: Record<HealthReasonTone, string> = {
  good: "bg-secondary",
  neutral: "bg-outline-strong",
  watch: "bg-[var(--chart-form-negative)]",
};

const CHANGE_TONE: Record<"up" | "down" | "flat", string> = {
  up: "bg-secondary-container text-on-secondary-container",
  down: "bg-error-container text-on-error-container",
  flat: "bg-surface-container text-muted",
};

function GradeChip({ grade }: { grade: HealthGrade }) {
  return (
    <span
      className={cn(
        "inline-flex items-baseline gap-1 rounded-md px-1.5 py-1 text-[0.68rem] font-medium leading-none",
        GRADE_TONE[grade.tone],
      )}
    >
      <span className="text-xs font-semibold">{grade.letter}</span>
      <span>{grade.label}</span>
    </span>
  );
}

function ScoreChangeBadge({ change }: { change: number }) {
  const direction = change > 0 ? "up" : change < 0 ? "down" : "flat";
  const Icon =
    direction === "up"
      ? TrendingUp
      : direction === "down"
        ? TrendingDown
        : Minus;
  const amount = Math.abs(change);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold leading-none",
        CHANGE_TONE[direction],
      )}
    >
      <Icon aria-hidden="true" className="size-3.5" strokeWidth={2} />
      {change > 0 ? "+" : change < 0 ? "−" : ""}
      {amount} {amount === 1 ? "point" : "points"}
    </span>
  );
}

function summarizeHealthHistory(history: HealthHistory): string {
  const { first, last, gradeChanges } = history;
  if (!first || !last) {
    return "Health history. No health readings in the selected range.";
  }
  if (first.date === last.date) {
    return `Health history. One scored day in the selected range: score ${first.score}, grade ${first.grade.letter}, on ${formatDayShort(first.date, true)}.`;
  }
  const movement = last.score - first.score;
  const movementText =
    movement === 0
      ? "no change"
      : `${movement > 0 ? "up" : "down"} ${Math.abs(movement)} ${
          Math.abs(movement) === 1 ? "point" : "points"
        }`;
  const parts = [
    `Health score history from ${formatDayShort(first.date, true)} to ${formatDayShort(last.date, true)}.`,
    `Score went from ${first.score} to ${last.score}, ${movementText}.`,
  ];
  if (gradeChanges.length === 0) {
    parts.push(`Grade stayed at ${last.grade.letter}.`);
  } else {
    const changes = gradeChanges
      .map(
        (item) =>
          `${item.from} to ${item.to} on ${formatDayShort(item.date, true)}`,
      )
      .join("; ");
    parts.push(
      first.grade.letter === last.grade.letter
        ? `Grade started and ended at ${last.grade.letter}, with changes along the way: ${changes}.`
        : `Grade went from ${first.grade.letter} to ${last.grade.letter}. Grade changes: ${changes}.`,
    );
  }
  return parts.join(" ");
}

function SignalTile({ item }: { item: HealthDimension }) {
  const score = item.score;
  return (
    <div className="min-w-0 rounded-xl border border-outline bg-surface-muted/40 p-3.5">
      <dt className="flex items-center justify-between gap-2">
        <span className="truncate text-xs font-medium text-muted">
          {item.label}
        </span>
        <span className="tnum shrink-0 text-sm font-semibold text-on-surface">
          {score !== null ? score : "—"}
          {score !== null ? (
            <span className="text-[0.68rem] font-medium text-muted"> /100</span>
          ) : null}
        </span>
      </dt>
      <dd className="mt-2">
        <div
          aria-hidden="true"
          className="h-1.5 overflow-hidden rounded-full bg-surface-container"
        >
          {score !== null ? (
            <div
              className={cn(
                "h-full rounded-full",
                score >= 60
                  ? "bg-[var(--data)]"
                  : "bg-[var(--chart-form-negative)]",
              )}
              style={{ width: `${score}%` }}
            />
          ) : null}
        </div>
        <p className="tnum mt-2 truncate text-[0.8125rem] font-medium text-on-surface">
          {item.valueLabel}
        </p>
        <p className="mt-0.5 truncate text-[0.68rem] text-muted">
          {item.detail}
        </p>
      </dd>
    </div>
  );
}

/**
 * Fitness → Health. Grades overall health from whatever wearable signals are
 * available, builds the shape from the signal scores, and says why the grade
 * landed where it did.
 */
export function HealthSection({
  wellness,
  today,
  range,
}: {
  wellness: readonly WellnessDay[];
  today: DateKey;
  range: DateRange;
}) {
  const health = useMemo(
    () => buildHealthAssessment(wellness, today),
    [today, wellness],
  );
  const history = useMemo(
    () => buildHealthHistory(wellness, range, today),
    [range, today, wellness],
  );

  if (!health) {
    return (
      <section
        aria-label="Health"
        className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
      >
        <EmptyPanel
          pose="sleep"
          icon={HeartPulse}
          title="No health readings yet"
          body="Wear your watch for a few nights, then sync sleep, HRV, resting heart rate, steps, or readiness. The score and shape build from whatever your wearable tracks."
        />
      </section>
    );
  }

  const { score, grade, dimensions, reasons, missing, availableCount, latestDate } =
    health;
  const visibleGradeChanges = history.gradeChanges.slice(-4);
  const earlierGradeChanges = Math.max(0, history.gradeChanges.length - 4);
  const historyEnd = range.to < today ? range.to : today;

  return (
    <div className="space-y-4 sm:space-y-5">
      <Reveal>
        <section
          aria-labelledby="health-heading"
          className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2
                id="health-heading"
                className="display-title text-[1.35rem] text-on-surface"
              >
                Health
              </h2>
              <p className="mt-0.5 max-w-xl text-xs leading-relaxed text-muted">
                One grade for how your body is coping, built from the signals
                your wearable tracks.
              </p>
            </div>
            {latestDate ? (
              <p className="text-xs text-muted">
                Latest reading {formatDayShort(latestDate, true)}
              </p>
            ) : null}
          </div>

          <div className="mt-4 grid items-center gap-5 lg:grid-cols-[minmax(0,23rem)_minmax(0,1fr)] lg:gap-8">
            <figure className="m-0 min-w-0">
              <HealthShape dimensions={dimensions} />
            </figure>

            <div className="min-w-0">
              <div className="flex flex-wrap items-end gap-x-3 gap-y-2">
                <div className="flex items-end gap-1.5">
                  <AnimatedValue
                    text={String(score)}
                    className="display-number text-[clamp(3.25rem,14vw,4.5rem)] leading-[0.85] text-on-surface"
                  />
                  <span className="pb-1 text-sm font-medium text-muted">
                    / 100
                  </span>
                </div>
                <span
                  className={cn(
                    "mb-1 inline-flex items-baseline gap-1.5 rounded-xl px-3 py-1.5",
                    GRADE_TONE[grade.tone],
                  )}
                >
                  <span className="text-lg font-semibold leading-none">
                    {grade.letter}
                  </span>
                  <span className="text-xs font-medium leading-none">
                    {grade.label}
                  </span>
                </span>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-on-surface">
                {grade.summary}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                Built from {availableCount} of {dimensions.length} signals.
                Missing signals stay out of the score instead of counting as
                zero.
              </p>

              <div className="mt-5">
                <h3 className="text-xs font-semibold text-on-surface">
                  Why this score
                </h3>
                <ul className="mt-2.5 space-y-2.5">
                  {reasons.map((reason) => (
                    <li key={reason.id} className="flex gap-2.5">
                      <span
                        aria-hidden="true"
                        className={cn(
                          "mt-1.5 size-1.5 shrink-0 rounded-full",
                          REASON_DOT[reason.tone],
                        )}
                      />
                      <div className="min-w-0">
                        <p className="text-[0.8125rem] font-medium leading-snug text-on-surface">
                          {reason.title}
                        </p>
                        <p className="mt-0.5 text-xs leading-relaxed text-muted">
                          {reason.detail}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>
      </Reveal>

      <Reveal>
        <section
          aria-labelledby="health-history-heading"
          className="rounded-2xl surface-3d p-4 shadow-panel transition-[border-color] duration-200 hover:border-outline-strong sm:p-6"
        >
          <div className="min-w-0">
            <h2
              id="health-history-heading"
              className="display-title text-[1.2rem] text-on-surface"
            >
              Health history
            </h2>
            <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-muted">
              Your overall score and grade for each day in the selected range,
              from the same signals and weights.
            </p>
          </div>

          {history.first && history.last ? (
            <>
              {history.first.date === history.last.date ? (
                <p className="mt-4 text-xs leading-relaxed text-muted">
                  One scored day in this range (
                  {formatDayShort(history.first.date, true)} ·{" "}
                  <span className="font-semibold text-on-surface">
                    {history.first.score}
                  </span>{" "}
                  / 100). Choose a longer range to see a trend.
                </p>
              ) : (
                <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-[0.68rem] font-medium uppercase tracking-wide text-muted">
                      Start
                    </span>
                    <span className="tnum text-sm font-semibold text-on-surface">
                      {history.first.score}
                    </span>
                    <GradeChip grade={history.first.grade} />
                    <span className="text-[0.68rem] text-muted">
                      {formatDayShort(history.first.date, true)}
                    </span>
                  </div>
                  <ArrowRight
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted"
                  />
                  <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-[0.68rem] font-medium uppercase tracking-wide text-muted">
                      End
                    </span>
                    <span className="tnum text-sm font-semibold text-on-surface">
                      {history.last.score}
                    </span>
                    <GradeChip grade={history.last.grade} />
                    <span className="text-[0.68rem] text-muted">
                      {formatDayShort(history.last.date, true)}
                    </span>
                  </div>
                  {history.change !== null ? (
                    <div className="ml-auto">
                      <ScoreChangeBadge change={history.change} />
                    </div>
                  ) : null}
                </div>
              )}

              <div className="mt-2">
                <HealthHistoryChart
                  history={history}
                  rangeStartMs={
                    range.from === MIN_DATE_KEY
                      ? history.first.timeMs
                      : dateKeyToUtcMs(range.from)
                  }
                  rangeEndMs={dateKeyToUtcMs(historyEnd)}
                />
                <p className="sr-only">{summarizeHealthHistory(history)}</p>
              </div>

              <div className="mt-3 border-t border-outline pt-3">
                {history.gradeChanges.length === 0 ? (
                  <p className="text-xs text-muted">
                    Grade stayed at{" "}
                    <span className="font-medium text-on-surface">
                      {history.last.grade.letter} · {history.last.grade.label}
                    </span>{" "}
                    across this range.
                  </p>
                ) : (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                    <span className="text-xs font-medium text-on-surface">
                      Grade changes
                    </span>
                    {visibleGradeChanges.map((change) => (
                      <span
                        key={change.date}
                        className="inline-flex items-center gap-1.5 rounded-md bg-surface-container px-2 py-1 text-[0.68rem] font-medium leading-none text-muted"
                      >
                        <span className="font-semibold text-on-surface">
                          {change.from} → {change.to}
                        </span>
                        <span className="tnum">
                          {formatDayShort(change.date)}
                        </span>
                      </span>
                    ))}
                    {earlierGradeChanges > 0 ? (
                      <span className="text-[0.68rem] text-muted">
                        +{earlierGradeChanges} earlier
                      </span>
                    ) : null}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="mt-4">
              <EmptyPanel
                pose="sleep"
                icon={HeartPulse}
                title="No health readings in this range"
                body="Choose a longer range or sync new readings to see how your score and grade changed."
              />
            </div>
          )}
        </section>
      </Reveal>

      <Reveal>
        <section
          aria-labelledby="health-signals-heading"
          className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
        >
          <div className="min-w-0">
            <h2
              id="health-signals-heading"
              className="display-title text-[1.2rem] text-on-surface"
            >
              What shapes it
            </h2>
            <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-muted">
              Each area scores 0 to 100 from your last 7 days and sets one
              point of the shape. HRV and resting heart rate compare with your
              own 4-week baseline.
            </p>
          </div>
          <dl className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {dimensions.map((item) => (
              <SignalTile key={item.id} item={item} />
            ))}
          </dl>
          {missing.length > 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-outline-strong px-3.5 py-3">
              <p className="text-xs font-medium text-on-surface">
                Not in the shape yet
              </p>
              <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-muted">
                {missing.map((item) => (
                  <li key={item.id}>
                    <span className="font-medium text-on-surface">
                      {item.label}:
                    </span>{" "}
                    {item.missingHint}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      </Reveal>
    </div>
  );
}
