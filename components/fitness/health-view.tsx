"use client";

import { useMemo } from "react";
import { HeartPulse } from "lucide-react";
import { EmptyPanel } from "@/components/fitness/empty-panel";
import { HealthShape } from "@/components/fitness/health-shape";
import { AnimatedValue } from "@/components/ui/animated-value";
import { Reveal } from "@/components/ui/reveal";
import { formatDayShort } from "@/lib/calendar-format";
import type { DateKey } from "@/lib/date-keys";
import {
  buildHealthAssessment,
  type HealthDimension,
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
}: {
  wellness: readonly WellnessDay[];
  today: DateKey;
}) {
  const health = useMemo(
    () => buildHealthAssessment(wellness, today),
    [today, wellness],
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
