"use client";

import { useEffect, useMemo, useState } from "react";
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
import { EmptyPanel } from "@/components/fitness/empty-panel";
import { PmcChart } from "@/components/fitness/pmc-chart";
import { ProgressionSection } from "@/components/fitness/progression-section";
import { SectionError } from "@/components/fitness/section-error";
import {
  AdaptiveTips,
  FitnessInsights,
} from "@/components/fitness/training-insights";
import {
  SPORT_COLOR_VAR,
  VolumeChart,
} from "@/components/fitness/volume-chart";
import { WellnessSection } from "@/components/fitness/wellness-view";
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
import {
  buildAdaptiveTips,
  buildFitnessInsights,
  buildTrainingSnapshot,
  getTrainingFetchRange,
} from "@/lib/insights";
import { SPORT_GROUPS } from "@/lib/sports";
import type { UnitSystem } from "@/lib/units";
import { saveFitnessOfflineSnapshot } from "@/lib/offline-snapshot";
import { buildWellnessSeries } from "@/lib/wellness";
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

const METRIC_ACCENT = {
  aqua: "bg-[var(--lane-aqua)]",
  papaya: "bg-[var(--lane-papaya)]",
  citron: "bg-[var(--lane-citron)]",
  blue: "bg-[var(--sport-swim)]",
} as const;

function MetricCard({
  label,
  value,
  numeric,
  decimals = 1,
  hint,
  status,
  statusClass,
  accent,
}: {
  label: string;
  value: string;
  numeric?: number;
  decimals?: number;
  hint: string;
  status?: string;
  statusClass?: string;
  accent: keyof typeof METRIC_ACCENT;
}) {
  return (
    <div className="sticker relative min-w-0 overflow-hidden rounded-2xl bg-surface p-4">
      <span
        aria-hidden="true"
        className={cn(
          "absolute inset-x-0 top-0 h-1.5",
          METRIC_ACCENT[accent],
        )}
      />
      <div className="flex items-start justify-between gap-2 pt-1">
        <p className="bib text-muted">{label}</p>
        {status ? (
          <span
            className={cn(
              "shrink-0 -rotate-2 rounded-md border border-[color:var(--edge)] px-1.5 py-1 text-[0.6rem] font-bold uppercase leading-none tracking-[0.08em]",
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
          className="display-number mt-2 block text-[clamp(1.9rem,5.5vw,2.45rem)] leading-none text-on-surface"
        />
      ) : (
        <p className="display-number mt-2 text-[clamp(1.9rem,5.5vw,2.45rem)] leading-none text-on-surface">
          {value}
        </p>
      )}
      <p className="tnum mt-1.5 text-xs font-medium text-muted">{hint}</p>
    </div>
  );
}

function SummarySkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading fitness and wellness"
      className="space-y-6 sm:space-y-8"
    >
      <span className="sr-only">Loading fitness and wellness data...</span>
      <div aria-hidden="true" className="space-y-6 sm:space-y-8">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-40" rounded="2xl" />
          ))}
        </div>
        <div className="rounded-xl border border-outline bg-surface p-4 shadow-panel sm:p-6">
          <Skeleton className="h-5 w-48" rounded="md" />
          <Skeleton className="mt-2 h-3 w-72 max-w-full" rounded="md" />
          <Skeleton className="mt-5 h-[300px] w-full" rounded="2xl" />
        </div>
      </div>
    </div>
  );
}

function PageSkeleton() {
  return (
    <div className="space-y-6 sm:space-y-8">
      <div>
        <Skeleton className="h-8 w-56" rounded="md" />
        <Skeleton className="mt-2.5 h-4 w-72 max-w-full" rounded="md" />
      </div>
      <SummarySkeleton />
      <div
        aria-hidden="true"
        className="rounded-xl border border-outline bg-surface p-4 shadow-panel sm:p-6"
      >
        <Skeleton className="h-5 w-40" rounded="md" />
        <Skeleton className="mt-2 h-3 w-64 max-w-full" rounded="md" />
        <Skeleton className="mt-5 h-[280px] w-full" rounded="2xl" />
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
  // The fetch covers the selected charts and the fixed 5-week insight
  // windows, so tips stay stable when the range changes.
  const trainingFetchRange = useMemo(
    () => (today && range ? getTrainingFetchRange(range, today) : null),
    [range, today],
  );

  const wellnessQuery = useWellnessRange(trainingFetchRange);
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

  useEffect(() => {
    if (!preferences.offlineSnapshot || !today) return;
    if (wellnessQuery.isPending || wellnessQuery.isError) return;
    void saveFitnessOfflineSnapshot(pmcSummary);
  }, [
    pmcSummary,
    preferences.offlineSnapshot,
    today,
    wellnessQuery.isError,
    wellnessQuery.isPending,
  ]);
  const wellnessSeries = useMemo(
    () =>
      range
        ? buildWellnessSeries(wellnessQuery.data ?? [], range, unitSystem)
        : [],
    [range, unitSystem, wellnessQuery.data],
  );
  const snapshot = useMemo(
    () =>
      today
        ? buildTrainingSnapshot({
            today,
            wellness: wellnessQuery.data ?? [],
            activities: activitiesQuery.data ?? [],
          })
        : null,
    [activitiesQuery.data, today, wellnessQuery.data],
  );
  const insights = useMemo(
    () => (snapshot ? buildFitnessInsights(snapshot) : []),
    [snapshot],
  );
  const tips = useMemo(
    () => (snapshot ? buildAdaptiveTips(snapshot) : []),
    [snapshot],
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
    return <PageSkeleton />;
  }

  const todayMs = dateKeyToUtcMs(today);
  const pmcRangeStartMs =
    range.from === MIN_DATE_KEY && pmcPoints.length > 0
      ? (pmcPoints[0]?.timeMs ?? todayMs)
      : dateKeyToUtcMs(range.from);

  const formState = describeForm(pmcSummary?.form ?? null);
  const rampState = describeRampRate(pmcSummary?.rampRate ?? null);
  const hasFitnessData = pmcSummary !== null || pmcPoints.length > 0;
  const hasWellnessSeries = wellnessSeries.some(
    (item) => item.latest !== null,
  );
  const formBars = shouldDrawPmcFormBars(pmcPoints.length);
  const hasVolume = Boolean(volumeSeries && volumeSeries.total > 0);
  const hasZones = zoneSets.length > 0;

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeading
        title="Fitness & wellness"
        description="Fitness, form, recovery, and daily wellness in one place."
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
        <SummarySkeleton />
      ) : wellnessQuery.isError ? (
        <section
          aria-label="Fitness data error"
          className="rounded-xl border border-outline bg-surface p-4 shadow-panel sm:p-6"
        >
          <SectionError
            title="Fitness and wellness data could not load"
            error={wellnessQuery.error}
            onRetry={() => void wellnessQuery.refetch()}
            isRetrying={wellnessQuery.isFetching}
          />
        </section>
      ) : (
        <>
          {tips.length > 0 ? <AdaptiveTips tips={tips} /> : null}

          {!hasFitnessData ? (
            <section
              aria-label="No fitness data"
              className="rounded-xl border border-outline bg-surface p-4 shadow-panel sm:p-6"
            >
              <EmptyPanel
                icon={TrendingUp}
                title="No fitness data yet"
                body="Sync wellness data in intervals.icu to see fitness, form, and recovery."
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
                      ? `CTL · ${formatDayShort(pmcSummary.date)}`
                      : "CTL"
                  }
                  accent="aqua"
                />
                <MetricCard
                  label="Fatigue"
                  value={formatOneDecimal(pmcSummary?.atl ?? null)}
                  numeric={pmcSummary?.atl ?? undefined}
                  hint="ATL"
                  accent="papaya"
                />
                <MetricCard
                  label="Form"
                  value={
                    pmcSummary?.form !== null && pmcSummary?.form !== undefined
                      ? formatSigned(pmcSummary.form)
                      : "—"
                  }
                  hint="Fitness − fatigue"
                  status={formState?.label}
                  statusClass={
                    formState ? FORM_TONE_CLASS[formState.tone] : undefined
                  }
                  accent="citron"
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
                  accent="blue"
                />
              </div>

              <section
                aria-labelledby="pmc-heading"
                className="rounded-xl border border-outline bg-surface p-4 shadow-panel transition-[border-color] duration-200 hover:border-outline-strong sm:p-6"
              >
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <span
                      aria-hidden="true"
                      className="lane-tape mb-2 block h-1 w-9 rounded-full"
                    />
                    <h2
                      id="pmc-heading"
                      className="display-title text-[1.45rem] text-on-surface"
                    >
                      Fitness and form
                    </h2>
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
                      body="Choose a longer range."
                    />
                  </div>
                )}
              </section>
            </>
          )}

          <ProgressionSection
            wellness={wellnessQuery.data ?? []}
            activities={activitiesQuery.data ?? []}
            activitiesPending={activitiesQuery.isPending}
            activitiesError={
              activitiesQuery.isError ? activitiesQuery.error : null
            }
            onRetryActivities={() => void activitiesQuery.refetch()}
            isRetryingActivities={activitiesQuery.isFetching}
            range={range}
            weekStartsOn={preferences.firstDayOfWeek}
            unitSystem={unitSystem}
          />

          {insights.length > 0 ? (
            <FitnessInsights insights={insights} />
          ) : null}

          {hasWellnessSeries ? (
            <WellnessSection
              series={wellnessSeries}
              range={range}
              unitSystem={unitSystem}
            />
          ) : null}
        </>
      )}

      <section
        aria-labelledby="volume-heading"
        className="rounded-xl border border-outline bg-surface p-4 shadow-panel transition-[border-color] duration-200 hover:border-outline-strong sm:p-6"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <span
              aria-hidden="true"
              className="lane-tape mb-2 block h-1 w-9 rounded-full"
            />
            <h2
              id="volume-heading"
              className="display-title text-[1.45rem] text-on-surface"
            >
              Training volume
            </h2>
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
              body="Completed sessions will appear here."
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
                Monthly totals are used for ranges over three years.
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
        className="rounded-xl border border-outline bg-surface p-4 shadow-panel transition-[border-color] duration-200 hover:border-outline-strong sm:p-6"
      >
        <div className="mb-4">
          <span
            aria-hidden="true"
            className="lane-tape mb-2 block h-1 w-9 rounded-full"
          />
          <h2
            id="zones-heading"
            className="display-title text-[1.45rem] text-on-surface"
          >
            Time in zones
          </h2>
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
            body="Activities with zone times will add up here."
          />
        ) : (
          <ActivityZones
            zoneSets={zoneSets}
            unitSystem={unitSystem}
            group="other"
          />
        )}
      </section>
    </div>
  );
}
