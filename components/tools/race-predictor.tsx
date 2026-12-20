"use client";

import Link from "next/link";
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
  const effortActivityId = selectedEffort?.activityId ?? null;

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
        pose="search"
        icon={Timer}
        title="No recent runs in this period"
        body="Try a longer period, or check that your runs sync to intervals.icu."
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
        pose="search"
        icon={Timer}
        title="No standard-distance efforts yet"
        body="Log a run of at least 1 km to get predictions."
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
        <div className="rounded-2xl border border-outline bg-surface-muted/50 p-4">
          <fieldset>
            <legend className="text-xs font-medium text-muted">
              Base effort
            </legend>
            <div className="mt-2 flex flex-wrap gap-2">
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
                        "block rounded-lg border px-3 py-1.5 text-xs font-medium leading-none transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary",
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
              <dt className="text-xs font-medium text-muted">
                Best effort
              </dt>
              <dd className="tnum mt-1 text-sm font-semibold text-on-surface">
                {formatRaceTime(selectedEffort.timeSeconds)}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-muted">
                Pace
              </dt>
              <dd className="tnum mt-1 text-sm font-semibold text-on-surface">
                {formatEffortPace(selectedEffort, unitSystem)}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-muted">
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
            {predictions.map((prediction) => {
              const canOpenWorkout =
                prediction.isAnchor && effortActivityId !== null;
              const className = cn(
                "min-w-0 rounded-xl border border-outline bg-surface p-4 shadow-panel",
                canOpenWorkout &&
                  "group block transition-[border-color,background-color] duration-150 hover:border-primary hover:bg-surface-muted/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
              );
              const body = (
                <>
                  <div className="flex flex-col items-start gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
                    <dt className="text-xs font-medium text-muted">
                      {prediction.label}
                    </dt>
                    <span
                      className={cn(
                        "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[0.65rem] font-medium leading-none",
                        prediction.isAnchor
                          ? "bg-secondary-container text-on-secondary-container"
                          : "bg-surface-container text-muted",
                      )}
                    >
                      {prediction.isAnchor ? "Recent best" : "Predicted"}
                      {canOpenWorkout ? (
                        <ArrowUpRight
                          aria-hidden="true"
                          className="size-3 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                          strokeWidth={2}
                        />
                      ) : null}
                    </span>
                  </div>
                  <dd className="display-number mt-2 text-[clamp(1.5rem,5vw,2rem)] leading-none text-on-surface">
                    {formatRaceTime(prediction.timeSeconds)}
                  </dd>
                  <dd className="tnum mt-1.5 text-xs font-medium text-muted">
                    {formatPace(prediction.paceSecondsPerKm, unitSystem)}
                  </dd>
                  {canOpenWorkout ? (
                    <p className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-secondary group-hover:underline">
                      Open workout
                    </p>
                  ) : null}
                </>
              );
              return canOpenWorkout ? (
                <Link
                  key={prediction.id}
                  href={`/activities/${encodeURIComponent(effortActivityId)}`}
                  className={className}
                  aria-label={`${prediction.label} recent best ${formatRaceTime(
                    prediction.timeSeconds,
                  )}, open workout`}
                >
                  {body}
                </Link>
              ) : (
                <div key={prediction.id} className={className}>
                  {body}
                </div>
              );
            })}
          </dl>
        </section>
      </div>
    );
  }

  return (
    <section
      aria-labelledby="race-predictor-heading"
      className="rounded-xl border border-outline bg-surface p-4 shadow-panel sm:p-6"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <h2
          id="race-predictor-heading"
          className="display-title min-w-0 text-[1.35rem] text-on-surface"
        >
          Race time predictor
        </h2>
        <div className="shrink-0">
          <span
            id="race-range-label"
            className="block text-xs font-medium text-muted"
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
