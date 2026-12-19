"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  HeartPulse,
  TrendingUp,
} from "lucide-react";
import { ActivityZones } from "@/components/activities/activity-zones";
import { PageHeading } from "@/components/app/page-heading";
import CountUp from "@/components/reactbits/count-up";
import SpotlightCard from "@/components/reactbits/spotlight-card";
import { EmptyPanel } from "@/components/fitness/empty-panel";
import { PmcChart } from "@/components/fitness/pmc-chart";
import { SectionError } from "@/components/fitness/section-error";
import {
  SPORT_COLOR_VAR,
  VolumeChart,
} from "@/components/fitness/volume-chart";
import { usePreferences } from "@/components/providers/preferences-provider";
import { buttonClassName } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useActivityZones,
  useFitnessActivities,
  useWellnessRange,
} from "@/hooks/use-fitness-data";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import { formatDayShort } from "@/lib/calendar-format";
import { dateKeyToUtcMs, MIN_DATE_KEY } from "@/lib/date-keys";
import {
  aggregateZoneSets,
  buildPmcSeries,
  buildVolumeSeries,
  describeForm,
  describeRampRate,
  FITNESS_RANGE_OPTIONS,
  formatOneDecimal,
  formatSigned,
  formatVolumeValue,
  getFitnessRange,
  getLatestPmc,
  getWellnessFetchRange,
  shouldDrawPmcFormBars,
  VOLUME_GRANULARITY_OPTIONS,
  VOLUME_METRIC_OPTIONS,
  type FitnessRangeId,
  type FormTone,
  type PmcPoint,
  type RampTone,
  type VolumeBucket,
  type VolumeGranularity,
  type VolumeMetric,
} from "@/lib/fitness";
import { SPORT_GROUPS } from "@/lib/sports";
import type { UnitSystem } from "@/lib/units";
import { cn } from "@/lib/utils";

const FORM_TONE_CLASS: Record<FormTone, string> = {
  fresh: "bg-secondary-container text-on-secondary-container",
  neutral: "bg-surface-container text-muted",
  working: "bg-tertiary-container text-on-tertiary-container",
  overloaded: "bg-error-container text-on-error-container",
};

const RAMP_TONE_CLASS: Record<RampTone, string> = {
  building: "bg-secondary-container text-on-secondary-container",
  steady: "bg-surface-container text-muted",
  easing: "bg-surface-container text-muted",
  fast: "bg-error-container text-on-error-container",
};

function MetricCard({
  label,
  value,
  numeric,
  decimals = 1,
  hint,
  status,
  statusClass,
  explanation,
}: {
  label: string;
  value: string;
  numeric?: number;
  decimals?: number;
  hint: string;
  status?: string;
  statusClass?: string;
  explanation: string;
}) {
  return (
    <SpotlightCard
      spotlightColor="var(--secondary)"
      intensity={0.08}
      borderGlow={0.35}
      spotlightSize={240}
      className="min-w-0 rounded-2xl border border-outline bg-surface p-4 shadow-lift"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium text-muted">{label}</p>
        {status ? (
          <span
            className={cn(
              "rounded-md px-1.5 py-1 text-[0.65rem] font-medium leading-none",
              statusClass,
            )}
          >
            {status}
          </span>
        ) : null}
      </div>
      {numeric !== undefined ? (
        <CountUp
          to={numeric}
          from={0}
          decimals={decimals}
          duration={1.1}
          easing="easeOut"
          trigger="view"
          className="display-number mt-2 block text-[clamp(1.65rem,5vw,2.1rem)] leading-none text-on-surface"
        />
      ) : (
        <p className="display-number mt-2 text-[clamp(1.65rem,5vw,2.1rem)] leading-none text-on-surface">
          {value}
        </p>
      )}
      <p className="tnum mt-1.5 text-xs font-medium text-muted">{hint}</p>
      <p className="mt-2.5 text-xs leading-relaxed text-muted">{explanation}</p>
    </SpotlightCard>
  );
}

function FitnessSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading fitness"
      className="space-y-6 sm:space-y-8"
    >
      <span className="sr-only">Loading fitness data...</span>
      <div aria-hidden="true" className="space-y-6 sm:space-y-8">
        <div>
          <Skeleton className="h-8 w-32" rounded="md" />
          <Skeleton className="mt-2.5 h-4 w-72 max-w-full" rounded="md" />
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-40" rounded="2xl" />
          ))}
        </div>
        <div className="rounded-3xl border border-outline bg-surface p-4 shadow-lift sm:p-6">
          <Skeleton className="h-5 w-48" rounded="md" />
          <Skeleton className="mt-2 h-3 w-72 max-w-full" rounded="md" />
          <Skeleton className="mt-5 h-[300px] w-full" rounded="2xl" />
        </div>
        <div className="rounded-3xl border border-outline bg-surface p-4 shadow-lift sm:p-6">
          <Skeleton className="h-5 w-40" rounded="md" />
          <Skeleton className="mt-2 h-3 w-64 max-w-full" rounded="md" />
          <Skeleton className="mt-5 h-[280px] w-full" rounded="2xl" />
        </div>
      </div>
    </div>
  );
}

function summarizePmc(
  points: readonly PmcPoint[],
  summary: ReturnType<typeof getLatestPmc>,
): string {
  if (points.length === 0) return "No fitness data in this range.";
  const first = points[0];
  const last = points[points.length - 1];
  const parts = [
    `Performance management chart with ${points.length} points.`,
  ];
  if (first && last && first.ctl !== null && last.ctl !== null) {
    parts.push(
      `Fitness moved from ${first.ctl.toFixed(1)} to ${last.ctl.toFixed(1)}.`,
    );
  }
  if (last && last.atl !== null) {
    parts.push(`Fatigue is ${last.atl.toFixed(1)}.`);
  }
  if (last && last.form !== null) {
    parts.push(`Form is ${formatSigned(last.form)}.`);
  }
  if (summary) {
    parts.push(`Latest values are from ${formatDayShort(summary.date, true)}.`);
  }
  return parts.join(" ");
}

function summarizeVolume(
  buckets: readonly VolumeBucket[],
  granularity: VolumeGranularity,
  metric: VolumeMetric,
  total: number,
  unitSystem: UnitSystem,
): string {
  let top: VolumeBucket | null = null;
  for (const bucket of buckets) {
    if (!top || bucket.total > top.total) top = bucket;
  }
  const parts = [
    `Training volume chart with ${buckets.length} ${
      granularity === "week" ? "weekly" : "monthly"
    } bars stacked by sport.`,
    `Total ${formatVolumeValue(metric, total, unitSystem)}.`,
  ];
  if (top && top.total > 0) {
    parts.push(
      `Highest bar: ${top.fullLabel}, ${formatVolumeValue(
        metric,
        top.total,
        unitSystem,
      )}.`,
    );
  }
  return parts.join(" ");
}

export function FitnessView() {
  const today = useTodayKey();
  const unitSystem = useUnitSystem();
  const { preferences } = usePreferences();
  const [rangeId, setRangeId] = useState<FitnessRangeId>("3m");
  const [volumeMetric, setVolumeMetric] = useState<VolumeMetric>("time");
  const [volumeGranularity, setVolumeGranularity] =
    useState<VolumeGranularity>("week");

  const range = useMemo(
    () => (today ? getFitnessRange(rangeId, today) : null),
    [rangeId, today],
  );
  const wellnessFetchRange = useMemo(
    () => (range ? getWellnessFetchRange(range) : null),
    [range],
  );

  const wellnessQuery = useWellnessRange(wellnessFetchRange);
  const activitiesQuery = useFitnessActivities(range);
  const zonesQuery = useActivityZones(range);

  const pmcPoints = useMemo(
    () =>
      range ? buildPmcSeries(wellnessQuery.data ?? [], range) : [],
    [range, wellnessQuery.data],
  );
  const pmcSummary = useMemo(
    () => (today ? getLatestPmc(wellnessQuery.data ?? [], today) : null),
    [today, wellnessQuery.data],
  );
  const volumeSeries = useMemo(
    () =>
      range
        ? buildVolumeSeries(
            activitiesQuery.data ?? [],
            range,
            volumeGranularity,
            preferences.firstDayOfWeek,
            volumeMetric,
          )
        : null,
    [
      activitiesQuery.data,
      preferences.firstDayOfWeek,
      range,
      volumeGranularity,
      volumeMetric,
    ],
  );
  const zoneSets = useMemo(
    () =>
      range ? aggregateZoneSets(zonesQuery.data ?? [], range) : [],
    [range, zonesQuery.data],
  );

  if (!today || !range) {
    return <FitnessSkeleton />;
  }

  const todayMs = dateKeyToUtcMs(today);
  const pmcRangeStartMs =
    range.from === MIN_DATE_KEY && pmcPoints.length > 0
      ? (pmcPoints[0]?.timeMs ?? todayMs)
      : dateKeyToUtcMs(range.from);

  const formState = describeForm(pmcSummary?.form ?? null);
  const rampState = describeRampRate(pmcSummary?.rampRate ?? null);
  const hasFitnessData = pmcSummary !== null || pmcPoints.length > 0;
  const formBars = shouldDrawPmcFormBars(pmcPoints.length);
  const hasVolume = Boolean(volumeSeries && volumeSeries.total > 0);
  const hasZones = zoneSets.length > 0;

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeading
        title="Fitness"
        description="See fitness, fatigue, and form move over time."
        icon={Activity}
      >
        <div className="flex items-center gap-2">
          <span id="fitness-range-label" className="sr-only">
            Date range
          </span>
          <SegmentedControl
            name="fitness-range"
            value={rangeId}
            options={FITNESS_RANGE_OPTIONS}
            onChange={setRangeId}
            labelledBy="fitness-range-label"
          />
        </div>
      </PageHeading>

      {wellnessQuery.isPending ? (
        <div
          aria-busy="true"
          aria-label="Loading fitness cards"
          className="space-y-6 sm:space-y-8"
        >
          <span className="sr-only">Loading fitness cards...</span>
          <div
            aria-hidden="true"
            className="grid grid-cols-2 gap-3 lg:grid-cols-4"
          >
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="h-40" rounded="2xl" />
            ))}
          </div>
          <div
            aria-hidden="true"
            className="rounded-3xl border border-outline bg-surface p-4 shadow-lift sm:p-6"
          >
            <Skeleton className="h-5 w-48" rounded="md" />
            <Skeleton className="mt-2 h-3 w-72 max-w-full" rounded="md" />
            <Skeleton className="mt-5 h-[300px] w-full" rounded="2xl" />
          </div>
        </div>
      ) : wellnessQuery.isError ? (
        <section
          aria-label="Fitness data error"
          className="rounded-3xl border border-outline bg-surface p-4 shadow-lift sm:p-6"
        >
          <SectionError
            title="Fitness data could not load"
            error={wellnessQuery.error}
            onRetry={() => void wellnessQuery.refetch()}
            isRetrying={wellnessQuery.isFetching}
          />
        </section>
      ) : !hasFitnessData ? (
        <section
          aria-label="No fitness data"
          className="rounded-3xl border border-outline bg-surface p-4 shadow-lift sm:p-6"
        >
          <EmptyPanel
            icon={TrendingUp}
            title="No fitness data yet"
            body="Fitness, fatigue, and form come from intervals.icu wellness data. Log activities and sync wellness in intervals.icu to see this chart."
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
        </section>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <MetricCard
              label="Fitness"
              value={formatOneDecimal(pmcSummary?.ctl ?? null)}
              numeric={pmcSummary?.ctl ?? undefined}
              hint={
                pmcSummary
                  ? `CTL · as of ${formatDayShort(pmcSummary.date)}`
                  : "CTL"
              }
              explanation="Long-term training load. It rises with steady training and falls when you rest."
            />
            <MetricCard
              label="Fatigue"
              value={formatOneDecimal(pmcSummary?.atl ?? null)}
              numeric={pmcSummary?.atl ?? undefined}
              hint="ATL"
              explanation="Short-term training load. It rises fast after hard days and drops with rest."
            />
            <MetricCard
              label="Form"
              value={
                pmcSummary?.form !== null && pmcSummary?.form !== undefined
                  ? formatSigned(pmcSummary.form)
                  : "—"
              }
              hint="TSB · fitness − fatigue"
              status={formState?.label}
              statusClass={
                formState ? FORM_TONE_CLASS[formState.tone] : undefined
              }
              explanation="Positive form means you are fresher. Negative form means you are carrying fatigue."
            />
            <MetricCard
              label="Ramp rate"
              value={
                pmcSummary?.rampRate !== null &&
                pmcSummary?.rampRate !== undefined
                  ? formatSigned(pmcSummary.rampRate)
                  : "—"
              }
              hint="CTL per week"
              status={rampState?.label}
              statusClass={
                rampState ? RAMP_TONE_CLASS[rampState.tone] : undefined
              }
              explanation="How fast fitness is changing each week. Small, steady rises are easier to absorb."
            />
          </div>

          <section
            aria-labelledby="pmc-heading"
            className="rounded-3xl border border-outline bg-surface p-4 shadow-lift sm:p-6"
          >
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-secondary">
                  Trend
                </p>
                <h2
                  id="pmc-heading"
                  className="display-title mt-1 text-[1.35rem] text-on-surface"
                >
                  Performance management
                </h2>
                <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
                  {formBars
                    ? "Fitness and fatigue over time. Form bars show whether you are fresher or more fatigued."
                    : "Fitness and fatigue over time. The dashed form line shows whether you are fresher or more fatigued."}
                </p>
              </div>
              <ul
                aria-label="Chart legend"
                className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted"
              >
                <li className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="h-0.5 w-4 rounded-full bg-[var(--chart-ctl)]"
                  />
                  Fitness
                </li>
                <li className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="h-0.5 w-4 rounded-full bg-[var(--chart-atl)]"
                  />
                  Fatigue
                </li>
                <li className="inline-flex items-center gap-1.5">
                  {formBars ? (
                    <span
                      aria-hidden="true"
                      className="size-2 rounded-sm bg-[var(--chart-form-positive)]"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="h-0 w-4 border-t-2 border-dashed border-[var(--chart-tsb)]"
                    />
                  )}
                  Form
                </li>
              </ul>
            </div>

            {pmcPoints.length > 0 ? (
              <div className="mt-4">
                <PmcChart
                  points={pmcPoints}
                  rangeStartMs={pmcRangeStartMs}
                  todayMs={todayMs}
                />
                <p className="sr-only">
                  {summarizePmc(pmcPoints, pmcSummary)}
                </p>
              </div>
            ) : (
              <div className="mt-4">
                <EmptyPanel
                  icon={TrendingUp}
                  title="No fitness data in this range"
                  body="Choose a longer range to see older fitness, fatigue, and form values."
                />
              </div>
            )}
          </section>
        </>
      )}

      <section
        aria-labelledby="volume-heading"
        className="rounded-3xl border border-outline bg-surface p-4 shadow-lift sm:p-6"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-secondary">
              Volume
            </p>
            <h2
              id="volume-heading"
              className="display-title mt-1 text-[1.35rem] text-on-surface"
            >
              Training volume
            </h2>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
              Weekly or monthly time, distance, or load, stacked by sport.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div>
              <span id="volume-metric-label" className="sr-only">
                Volume metric
              </span>
              <SegmentedControl
                name="volume-metric"
                value={volumeMetric}
                options={VOLUME_METRIC_OPTIONS}
                onChange={setVolumeMetric}
                labelledBy="volume-metric-label"
              />
            </div>
            <div>
              <span id="volume-granularity-label" className="sr-only">
                Volume grouping
              </span>
              <SegmentedControl
                name="volume-granularity"
                value={volumeGranularity}
                options={VOLUME_GRANULARITY_OPTIONS}
                onChange={setVolumeGranularity}
                labelledBy="volume-granularity-label"
              />
            </div>
          </div>
        </div>

        {activitiesQuery.isPending ? (
          <div
            aria-busy="true"
            aria-label="Loading training volume"
            className="mt-4"
          >
            <span className="sr-only">Loading training volume...</span>
            <Skeleton className="h-[280px] w-full" rounded="2xl" />
          </div>
        ) : activitiesQuery.isError ? (
          <div className="mt-4">
            <SectionError
              title="Training volume could not load"
              error={activitiesQuery.error}
              onRetry={() => void activitiesQuery.refetch()}
              isRetrying={activitiesQuery.isFetching}
            />
          </div>
        ) : !hasVolume || !volumeSeries ? (
          <div className="mt-4">
            <EmptyPanel
              icon={Activity}
              title="No completed activities in this range"
              body="Completed sessions with time, distance, or training load will appear here."
            >
              <Link
                href="/activities"
                className={buttonClassName({ variant: "outline", size: "sm" })}
              >
                Open activities
              </Link>
            </EmptyPanel>
          </div>
        ) : (
          <div className="mt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="tnum text-xs text-muted">
                Total{" "}
                <span className="font-semibold text-on-surface">
                  {formatVolumeValue(
                    volumeMetric,
                    volumeSeries.total,
                    unitSystem,
                  )}
                </span>
              </p>
              <p className="text-xs text-muted">
                {volumeSeries.granularity === "week"
                  ? "Weekly totals"
                  : "Monthly totals"}
              </p>
            </div>
            <VolumeChart
              series={volumeSeries}
              metric={volumeMetric}
              unitSystem={unitSystem}
            />
            <ul
              aria-label="Sport legend"
              className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted"
            >
              {volumeSeries.groups.map((group) => (
                <li key={group} className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="size-2 rounded-full"
                    style={{ backgroundColor: SPORT_COLOR_VAR[group] }}
                  />
                  <span className="font-medium text-on-surface">
                    {SPORT_GROUPS[group].label}
                  </span>
                </li>
              ))}
            </ul>
            {volumeSeries.autoMonthly ? (
              <p className="mt-2 text-xs leading-relaxed text-muted">
                This range is longer than three years, so the chart uses
                monthly totals.
              </p>
            ) : null}
            <p className="sr-only">
              {summarizeVolume(
                volumeSeries.buckets,
                volumeSeries.granularity,
                volumeMetric,
                volumeSeries.total,
                unitSystem,
              )}
            </p>
          </div>
        )}
      </section>

      <section
        aria-labelledby="zones-heading"
        className="rounded-3xl border border-outline bg-surface p-4 shadow-lift sm:p-6"
      >
        <div className="mb-4">
          <p className="text-xs font-medium text-secondary">
            Distribution
          </p>
          <h2
            id="zones-heading"
            className="display-title mt-1 text-[1.35rem] text-on-surface"
          >
            Time in zones
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
            Heart rate, power, and pace zones across the selected range. Zones
            use each activity&apos;s own settings.
          </p>
        </div>

        {zonesQuery.isPending ? (
          <div
            aria-busy="true"
            aria-label="Loading zone distribution"
            className="grid gap-4 md:grid-cols-2"
          >
            <span className="sr-only">Loading zone distribution...</span>
            <Skeleton className="h-56 w-full" rounded="2xl" />
            <Skeleton className="h-56 w-full" rounded="2xl" />
          </div>
        ) : zonesQuery.isError ? (
          <SectionError
            title="Zone distribution could not load"
            error={zonesQuery.error}
            onRetry={() => void zonesQuery.refetch()}
            isRetrying={zonesQuery.isFetching}
          />
        ) : !hasZones ? (
          <EmptyPanel
            icon={HeartPulse}
            title="No zone data in this range"
            body="Activities with heart rate, power, or pace zone times will add up here."
          />
        ) : (
          <ActivityZones
            zoneSets={zoneSets}
            unitSystem={unitSystem}
            group="other"
          />
        )}
      </section>

      <p className="text-xs leading-relaxed text-muted">
        Fitness and fatigue come from intervals.icu wellness data. Form is
        fitness minus fatigue.
      </p>
    </div>
  );
}
