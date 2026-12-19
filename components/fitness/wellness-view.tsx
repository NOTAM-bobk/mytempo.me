"use client";

import { useMemo, useState } from "react";
import { ArrowUpRight, HeartPulse } from "lucide-react";
import { DataError } from "@/components/app/data-error";
import { PageHeading } from "@/components/app/page-heading";
import SpotlightCard from "@/components/reactbits/spotlight-card";
import { EmptyStage } from "@/components/app/empty-stage";
import { WellnessTrendChart } from "@/components/fitness/wellness-trend-chart";
import { buttonClassName } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { useWellnessRange } from "@/hooks/use-fitness-data";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import { formatDayShort } from "@/lib/calendar-format";
import { dateKeyToUtcMs, MIN_DATE_KEY } from "@/lib/date-keys";
import {
  FITNESS_RANGE_OPTIONS,
  getFitnessRange,
  getWellnessFetchRange,
  type FitnessRangeId,
} from "@/lib/fitness";
import type { UnitSystem } from "@/lib/units";
import {
  buildWellnessSeries,
  formatWellnessValue,
  getWellnessMetric,
  type WellnessMetricSeries,
} from "@/lib/wellness";

function WellnessResultsSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading wellness"
      className="space-y-6 sm:space-y-8"
    >
      <span className="sr-only">Loading wellness data...</span>
      <div aria-hidden="true" className="space-y-6 sm:space-y-8">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton key={index} className="h-32" rounded="2xl" />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              className="rounded-3xl border border-outline bg-surface p-4 shadow-lift sm:p-5"
            >
              <Skeleton className="h-5 w-32" rounded="md" />
              <Skeleton className="mt-2 h-3 w-48 max-w-full" rounded="md" />
              <Skeleton className="mt-4 h-[190px] w-full" rounded="2xl" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function summarizeTrend(
  series: WellnessMetricSeries,
  unitSystem: UnitSystem,
  from: string,
  to: string,
): string {
  const definition = getWellnessMetric(series.id);
  if (!series.latest || series.latest.value === null) {
    return `${definition.label} trend. No readings in this range.`;
  }
  const latest = formatWellnessValue(
    series.id,
    series.latest.value,
    unitSystem,
  );
  const rolling =
    series.rolling !== null
      ? formatWellnessValue(series.id, series.rolling, unitSystem)
      : "not available";
  return `${definition.label} trend from ${from} to ${to}. Latest reading ${latest} on ${formatDayShort(
    series.latest.date,
    true,
  )}. 7-day average ${rolling}.`;
}

export function WellnessView() {
  const today = useTodayKey();
  const unitSystem = useUnitSystem();
  const [rangeId, setRangeId] = useState<FitnessRangeId>("3m");

  const range = useMemo(
    () => (today ? getFitnessRange(rangeId, today) : null),
    [rangeId, today],
  );
  const wellnessFetchRange = useMemo(
    () => (range ? getWellnessFetchRange(range) : null),
    [range],
  );
  const wellnessQuery = useWellnessRange(wellnessFetchRange);

  const series = useMemo(
    () =>
      range
        ? buildWellnessSeries(
            wellnessQuery.data ?? [],
            range,
            unitSystem,
          )
        : [],
    [range, unitSystem, wellnessQuery.data],
  );
  const activeSeries = useMemo(
    () => series.filter((item) => item.latest !== null),
    [series],
  );

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeading
        title="Wellness"
        description="Daily readiness signals without the noise."
        icon={HeartPulse}
      >
        <div className="flex items-center gap-2">
          <span id="wellness-range-label" className="sr-only">
            Date range
          </span>
          <SegmentedControl
            name="wellness-range"
            value={rangeId}
            options={FITNESS_RANGE_OPTIONS}
            onChange={setRangeId}
            labelledBy="wellness-range-label"
          />
        </div>
      </PageHeading>

      {!today || !range || wellnessQuery.isPending ? (
        <WellnessResultsSkeleton />
      ) : wellnessQuery.isError ? (
        <DataError
          title="Could not load wellness"
          error={wellnessQuery.error}
          onRetry={() => void wellnessQuery.refetch()}
          isRetrying={wellnessQuery.isFetching}
        />
      ) : activeSeries.length === 0 ? (
        <EmptyStage
          icon={HeartPulse}
          label="Wellness"
          title="No wellness data in this range"
          body="Choose a longer range. Wellness data such as HRV, resting heart rate, sleep, and weight comes from intervals.icu after a connected device syncs it. Splitline shows it read-only."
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
        </EmptyStage>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {activeSeries.map((item) => {
              const definition = getWellnessMetric(item.id);
              const latest = item.latest;
              if (!latest || latest.value === null) return null;
              const rolling =
                item.rolling !== null
                  ? formatWellnessValue(item.id, item.rolling, unitSystem)
                  : "—";
              return (
                <SpotlightCard
                  key={item.id}
                  spotlightColor={definition.color}
                  intensity={0.07}
                  borderGlow={0.3}
                  spotlightSize={220}
                  className="row-enter min-w-0 rounded-2xl border border-outline bg-surface p-4 shadow-lift"
                >
                  <div className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: definition.color }}
                    />
                    <dt className="truncate text-xs font-medium text-muted">
                      {definition.label}
                    </dt>
                  </div>
                  <dd className="display-number mt-2 break-words text-[clamp(1.4rem,4.5vw,1.8rem)] leading-none text-on-surface">
                    {formatWellnessValue(item.id, latest.value, unitSystem)}
                  </dd>
                  <dd className="mt-1.5 text-[0.68rem] text-muted">
                    {formatDayShort(latest.date)}
                  </dd>
                  <dd className="tnum mt-2 text-xs text-muted">
                    7-day avg{" "}
                    <span className="font-semibold text-on-surface">
                      {rolling}
                    </span>
                  </dd>
                </SpotlightCard>
              );
            })}
          </dl>

          <div className="grid gap-4 lg:grid-cols-2">
            {activeSeries.map((item) => {
              const definition = getWellnessMetric(item.id);
              const latest = item.latest;
              if (!latest || latest.value === null) return null;
              const rangeStartMs =
                range.from === MIN_DATE_KEY && item.points.length > 0
                  ? (item.points[0]?.timeMs ?? dateKeyToUtcMs(range.to))
                  : dateKeyToUtcMs(range.from);
              const rangeEndMs = dateKeyToUtcMs(range.to);
              const rolling =
                item.rolling !== null
                  ? formatWellnessValue(item.id, item.rolling, unitSystem)
                  : "—";
              return (
                <section
                  key={item.id}
                  aria-labelledby={`wellness-trend-${item.id}`}
                  className="rounded-3xl border border-outline bg-surface p-4 shadow-lift sm:p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-muted">
                        {definition.description}
                      </p>
                      <h2
                        id={`wellness-trend-${item.id}`}
                        className="display-title mt-0.5 text-[1.25rem] text-on-surface"
                      >
                        {definition.label}
                      </h2>
                    </div>
                    <div className="text-right">
                      <p className="tnum text-sm font-semibold text-on-surface">
                        {formatWellnessValue(
                          item.id,
                          latest.value,
                          unitSystem,
                        )}
                      </p>
                      <p className="tnum text-[0.68rem] text-muted">
                        7-day avg {rolling}
                      </p>
                    </div>
                  </div>

                  <ul
                    aria-label="Chart legend"
                    className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.68rem] text-muted"
                  >
                    <li className="inline-flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="size-1.5 rounded-full bg-[var(--chart-daily)]"
                      />
                      Daily
                    </li>
                    <li className="inline-flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="h-0.5 w-4 rounded-full"
                        style={{ backgroundColor: definition.color }}
                      />
                      7-day average
                    </li>
                  </ul>

                  <div className="mt-2">
                    <WellnessTrendChart
                      series={item}
                      rangeStartMs={rangeStartMs}
                      rangeEndMs={rangeEndMs}
                      unitSystem={unitSystem}
                    />
                    <p className="sr-only">
                      {summarizeTrend(item, unitSystem, range.from, range.to)}
                    </p>
                  </div>
                </section>
              );
            })}
          </div>

          <p className="text-xs leading-relaxed text-muted">
            Wellness data is read-only in Splitline. It comes from
            intervals.icu and your connected devices.
          </p>
        </>
      )}
    </div>
  );
}
