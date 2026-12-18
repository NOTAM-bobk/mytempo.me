"use client";

import { useMemo, useState } from "react";
import { ArrowUpRight, Timer } from "lucide-react";
import { EmptyPanel } from "@/components/fitness/empty-panel";
import { SectionError } from "@/components/fitness/section-error";
import { buttonClassName } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { useAthleteCurves } from "@/hooks/use-tools-data";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import {
  extractRecentEfforts,
  findCurve,
  formatCurvePeriodRange,
  formatEffortPace,
  formatRaceTime,
  getCurvePeriod,
  pickDefaultEffort,
  predictRaceTimes,
  RACE_RANGE_OPTIONS,
  type RaceRangeId,
} from "@/lib/tools";
import { formatDistanceShort, formatPace } from "@/lib/units";
import { cn } from "@/lib/utils";

function PredictorSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading race predictor" className="space-y-4">
      <span className="sr-only">Loading race predictor...</span>
      <div aria-hidden="true">
        <Skeleton className="h-28 w-full" rounded="2xl" />
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-28 w-full" rounded="2xl" />
          ))}
        </div>
      </div>
    </div>
  );
}

export function RacePredictor() {
  const today = useTodayKey();
  const unitSystem = useUnitSystem();
  const [rangeId, setRangeId] = useState<RaceRangeId>("90d");
  const [anchorId, setAnchorId] = useState<string | null>(null);

  const period = useMemo(
    () => (today ? getCurvePeriod(rangeId, today) : null),
    [rangeId, today],
  );
  const specs = useMemo(() => (period ? [period.spec] : null), [period]);
  const query = useAthleteCurves("pace", specs);

  const curve = useMemo(
    () => (period ? findCurve(query.data, period.spec) : null),
    [period, query.data],
  );
  const efforts = useMemo(() => extractRecentEfforts(curve), [curve]);
  const selectedEffort = useMemo(
    () => efforts.find((effort) => effort.id === anchorId) ?? pickDefaultEffort(efforts),
    [anchorId, efforts],
  );
  const predictions = useMemo(
    () => predictRaceTimes(selectedEffort),
    [selectedEffort],
  );

  let content: React.ReactNode;
  if (!today || !period || query.isPending) {
    content = <PredictorSkeleton />;
  } else if (query.isError) {
    content = (
      <SectionError
        title="Race predictor could not load"
        error={query.error}
        onRetry={() => void query.refetch()}
        isRetrying={query.isFetching}
      />
    );
  } else if (!curve) {
    content = (
      <EmptyPanel
        icon={Timer}
        title="No recent runs in this period"
        body="Race predictions use best efforts from runs in the selected period. Try a longer period, or check that your runs sync to intervals.icu."
      >
        <a
          href="https://intervals.icu"
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClassName({ variant: "outline", size: "sm" })}
        >
          Open intervals.icu
          <ArrowUpRight aria-hidden="true" className="size-4" />
        </a>
      </EmptyPanel>
    );
  } else if (!selectedEffort || efforts.length === 0) {
    content = (
      <EmptyPanel
        icon={Timer}
        title="No standard-distance efforts yet"
        body="Log a run of at least 1 km to get race predictions. Splitline reads best efforts from your intervals.icu pace curve."
      >
        <a
          href="https://intervals.icu"
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClassName({ variant: "outline", size: "sm" })}
        >
          Open intervals.icu
          <ArrowUpRight aria-hidden="true" className="size-4" />
        </a>
      </EmptyPanel>
    );
  } else {
    content = (
      <div>
        <div className="rounded-2xl border border-outline bg-surface-container/25 p-4">
          <fieldset>
            <legend className="text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-muted">
              Base effort
            </legend>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Choose a recent best effort. Predictions scale it to each race
              distance.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {efforts.map((effort) => {
                const checked = selectedEffort.id === effort.id;
                return (
                  <label
                    key={effort.id}
                    className="relative cursor-pointer select-none"
                  >
                    <input
                      type="radio"
                      name="race-anchor"
                      value={effort.id}
                      checked={checked}
                      onChange={() => setAnchorId(effort.id)}
                      className="peer sr-only"
                    />
                    <span
                      className={cn(
                        "block rounded-full border px-3 py-1.5 text-xs font-medium leading-none transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary",
                        checked
                          ? "border-primary bg-primary-container text-on-primary-container"
                          : "border-outline bg-surface text-muted hover:text-on-surface",
                      )}
                    >
                      {effort.label} · {formatRaceTime(effort.timeSeconds)}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-outline pt-4 sm:grid-cols-3">
            <div>
              <dt className="text-[0.65rem] font-semibold uppercase tracking-[0.1em] text-muted">
                Best effort
              </dt>
              <dd className="tnum mt-1 text-sm font-semibold text-on-surface">
                {formatRaceTime(selectedEffort.timeSeconds)}
              </dd>
            </div>
            <div>
              <dt className="text-[0.65rem] font-semibold uppercase tracking-[0.1em] text-muted">
                Pace
              </dt>
              <dd className="tnum mt-1 text-sm font-semibold text-on-surface">
                {formatEffortPace(selectedEffort, unitSystem)}
              </dd>
            </div>
            <div>
              <dt className="text-[0.65rem] font-semibold uppercase tracking-[0.1em] text-muted">
                Distance
              </dt>
              <dd className="tnum mt-1 text-sm font-semibold text-on-surface">
                {formatDistanceShort(selectedEffort.distanceMeters, unitSystem)}
              </dd>
            </div>
          </dl>
        </div>

        <section aria-labelledby="race-predictions-heading" className="mt-5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h3
              id="race-predictions-heading"
              className="text-sm font-semibold text-on-surface"
            >
              Predicted race times
            </h3>
            <p className="text-xs text-muted">
              Based on {selectedEffort.label} ·{" "}
              {formatRaceTime(selectedEffort.timeSeconds)}
            </p>
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {predictions.map((prediction) => (
              <div
                key={prediction.id}
                className="min-w-0 rounded-2xl border border-outline bg-surface p-4 shadow-lift"
              >
                <div className="flex flex-col items-start gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
                  <dt className="text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-muted">
                    {prediction.label}
                  </dt>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2 py-0.5 text-[0.6rem] font-semibold uppercase leading-none tracking-wide",
                      prediction.isAnchor
                        ? "bg-secondary-container text-on-secondary-container"
                        : "bg-surface-container text-muted",
                    )}
                  >
                    {prediction.isAnchor ? "Recent best" : "Predicted"}
                  </span>
                </div>
                <dd className="display-number mt-2 text-[clamp(1.5rem,5vw,2rem)] leading-none text-on-surface">
                  {formatRaceTime(prediction.timeSeconds)}
                </dd>
                <dd className="tnum mt-1.5 text-xs font-medium text-muted">
                  {formatPace(prediction.paceSecondsPerKm, unitSystem)}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs leading-relaxed text-muted">
            Riegel formula: T₂ = T₁ × (D₂ / D₁)<sup>1.06</sup>. Predictions are
            estimates. Race-day conditions, terrain, and training can change the
            result.
          </p>
        </section>

        <p className="mt-4 text-[0.68rem] leading-relaxed text-muted">
          Best efforts come from your intervals.icu pace curve for{" "}
          {period.label.toLowerCase()} ({formatCurvePeriodRange(period)}). Pace
          curves use elapsed time, so stops inside an effort count.
        </p>
      </div>
    );
  }

  return (
    <section
      aria-labelledby="race-predictor-heading"
      className="rounded-[2rem] border border-outline bg-surface p-4 shadow-lift sm:p-6"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-secondary">
            Race predictor
          </p>
          <h2
            id="race-predictor-heading"
            className="display-title mt-1 text-[1.35rem] text-on-surface"
          >
            Race time predictor
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
            Riegel-based estimates for 5K, 10K, half marathon, and marathon
            from your recent best efforts.
          </p>
        </div>
        <div className="shrink-0">
          <span
            id="race-range-label"
            className="block text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-muted"
          >
            Recent period
          </span>
          <SegmentedControl
            className="mt-1.5"
            name="race-range"
            value={rangeId}
            options={RACE_RANGE_OPTIONS}
            onChange={(next) => {
              setRangeId(next);
              setAnchorId(null);
            }}
            labelledBy="race-range-label"
          />
        </div>
      </div>

      <div className="mt-5 border-t border-outline pt-5">{content}</div>
    </section>
  );
}
