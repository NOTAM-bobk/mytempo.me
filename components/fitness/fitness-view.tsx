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
import { EmptyPanel } from "@/components/fitness/empty-panel";
import {
  FitnessTabs,
  type FitnessTabId,
} from "@/components/fitness/fitness-tabs";
import { HealthSection } from "@/components/fitness/health-view";
import { LifetimeTotals } from "@/components/fitness/lifetime-totals";
import { PersonalRecordsSection } from "@/components/fitness/personal-records";
import { PmcChart } from "@/components/fitness/pmc-chart";
import { WorkloadRatioChart } from "@/components/fitness/workload-ratio-chart";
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
import {
  GarminRecentActivities,
  GarminRecoverySection,
} from "@/components/garmin/insights-view";
import { usePreferences } from "@/components/providers/preferences-provider";
import { AnimatedValue } from "@/components/ui/animated-value";
import { buttonClassName } from "@/components/ui/button";
import { Reveal } from "@/components/ui/reveal";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { StatHelp } from "@/components/ui/stat-help";
import {
  useActivityZones,
  useFitnessActivities,
  useWellnessRange,
} from "@/hooks/use-fitness-data";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import { MascotBadge } from "@/components/ui/mascot";
import { formatDayShort } from "@/lib/calendar-format";
import type { DateRange } from "@/lib/calendar";
import {
  addDays,
  dateKeyToUtcMs,
  MIN_DATE_KEY,
} from "@/lib/date-keys";
import {
  aggregateZoneSets,
  buildPmcSeries,
  buildVolumeSeries,
  buildWorkloadRatioSeries,
  describeForm,
  describeRampRate,
  describeWorkloadRatio,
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
  type WorkloadRatioPoint,
} from "@/lib/fitness";
import {
  buildAdaptiveTips,
  buildFitnessInsights,
  buildTrainingSnapshot,
  getTrainingFetchRange,
} from "@/lib/insights";
import { buildPersonalRecords } from "@/lib/fitness-prs";
import { HEALTH_LOOKBACK_DAYS } from "@/lib/health";
import { buildLifetimeTotals } from "@/lib/lifetime";
import { SPORT_GROUPS } from "@/lib/sports";
import type { UnitSystem } from "@/lib/units";
import { saveFitnessOfflineSnapshot } from "@/lib/offline-snapshot";
import type { GarminRangeId } from "@/lib/garmin/types";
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

const WORKLOAD_TONE_CLASS: Record<"good" | "watch" | "neutral", string> = {
  good: "text-[var(--chart-form-positive)]",
  watch: "text-[var(--chart-form-negative)]",
  neutral: "text-muted",
};

function MetricCard({
  label,
  value,
  hint,
  help,
  status,
  statusClass,
}: {
  label: string;
  value: string;
  hint: string;
  help?: string;
  status?: string;
  statusClass?: string;
}) {
  return (
    <div className="min-w-0 rounded-2xl surface-3d p-4 shadow-panel transition-[transform,border-color] duration-200 ease-out hover:-translate-y-0.5 hover:border-outline-strong">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <p className="text-xs font-medium text-muted">{label}</p>
          {help ? <StatHelp label={label}>{help}</StatHelp> : null}
        </div>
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
      <AnimatedValue
        text={value}
        className="display-number mt-2 block text-[clamp(1.65rem,5vw,2.1rem)] leading-none text-on-surface"
      />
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
        <div className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6">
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
        className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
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

function summarizeWorkload(
  points: readonly WorkloadRatioPoint[],
  latest: WorkloadRatioPoint | null,
): string {
  if (points.length === 0) return "No training load in this range.";
  const parts = [
    `Load balance chart with ${points.length} points comparing 7-day load with the 4-week weekly average.`,
  ];
  if (latest && latest.ratio !== null) {
    parts.push(
      `Latest ratio is ${latest.ratio.toFixed(2)} times the 4-week average.`,
    );
    const state = describeWorkloadRatio(latest.ratio);
    if (state) parts.push(`${state.label}.`);
  }
  return parts.join(" ");
}

export function FitnessView({
  intervalsConnected = true,
  garminConnected = false,
}: {
  intervalsConnected?: boolean;
  garminConnected?: boolean;
}) {
  const today = useTodayKey();
  const unitSystem = useUnitSystem();
  const { preferences } = usePreferences();
  const [tab, setTab] = useState<FitnessTabId>("fitness");
  const [rangeId, setRangeId] = useState<FitnessRangeId>("3m");
  const [garminRangeId, setGarminRangeId] = useState<GarminRangeId>("14d");
  const [volumeMetric, setVolumeMetric] = useState<VolumeMetric>("time");
  const [volumeGranularity, setVolumeGranularity] =
    useState<VolumeGranularity>("week");

  const range = useMemo(
    () => (today ? getFitnessRange(rangeId, today) : null),
    [rangeId, today],
  );
  // The fetch covers the selected charts, the fixed 5-week insight windows,
  // and enough history before the range start for the Health history's 4-week
  // baseline, so tips and grades stay accurate across the whole range.
  const trainingFetchRange = useMemo(() => {
    if (!today || !range) return null;
    const base = getTrainingFetchRange(range, today);
    const healthFrom = addDays(range.from, -HEALTH_LOOKBACK_DAYS);
    const from = healthFrom < base.from ? healthFrom : base.from;
    return { from: from < MIN_DATE_KEY ? MIN_DATE_KEY : from, to: base.to };
  }, [range, today]);
  // Activities reach 27 days before the range so the load balance ratio has
  // a full 4-week window from the first visible day.
  const activityFetchRange = useMemo<DateRange | null>(() => {
    if (!today || !range) return null;
    const from = addDays(range.from, -27);
    return {
      from: from < MIN_DATE_KEY ? MIN_DATE_KEY : from,
      to: range.to,
    };
  }, [range, today]);
  const allTimeRange = useMemo<DateRange | null>(
    () => (today ? { from: MIN_DATE_KEY, to: today } : null),
    [today],
  );

  const wellnessQuery = useWellnessRange(trainingFetchRange);
  const activitiesQuery = useFitnessActivities(activityFetchRange);
  const zonesQuery = useActivityZones(range);
  const lifetimeActivitiesQuery = useFitnessActivities(allTimeRange);
  const lifetimeWellnessQuery = useWellnessRange(allTimeRange);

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
    () => (snapshot ? buildFitnessInsights(snapshot, unitSystem) : []),
    [snapshot, unitSystem],
  );
  const workloadPoints = useMemo(
    () =>
      range ? buildWorkloadRatioSeries(activitiesQuery.data ?? [], range) : [],
    [activitiesQuery.data, range],
  );
  const lifetime = useMemo(
    () =>
      today
        ? buildLifetimeTotals({
            activities: lifetimeActivitiesQuery.data ?? [],
            wellness: lifetimeWellnessQuery.data ?? [],
            today,
            weekStartsOn: preferences.firstDayOfWeek,
          })
        : null,
    [
      lifetimeActivitiesQuery.data,
      lifetimeWellnessQuery.data,
      preferences.firstDayOfWeek,
      today,
    ],
  );
  const personalRecords = useMemo(
    () => buildPersonalRecords(lifetimeActivitiesQuery.data ?? []),
    [lifetimeActivitiesQuery.data],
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
  const workloadLatest =
    workloadPoints.length > 0
      ? (workloadPoints[workloadPoints.length - 1] ?? null)
      : null;
  const workloadState = describeWorkloadRatio(workloadLatest?.ratio ?? null);
  const lifetimePending =
    lifetimeActivitiesQuery.isPending || lifetimeWellnessQuery.isPending;
  const lifetimeError = lifetimeActivitiesQuery.isError
    ? lifetimeActivitiesQuery.error
    : lifetimeWellnessQuery.isError
      ? lifetimeWellnessQuery.error
      : null;
  const lifetimeRetrying =
    lifetimeActivitiesQuery.isFetching || lifetimeWellnessQuery.isFetching;
  const retryLifetime = () => {
    if (lifetimeActivitiesQuery.isError) void lifetimeActivitiesQuery.refetch();
    if (lifetimeWellnessQuery.isError) void lifetimeWellnessQuery.refetch();
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      <header className="flex flex-wrap items-center gap-2 sm:gap-3">
        <FitnessTabs tab={tab} onTabChange={setTab} />
        <div className="flex min-w-0 items-center">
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
        <MascotBadge
          pose="run"
          size={52}
          className="ml-auto hidden shrink-0 lg:inline-grid"
        />
      </header>

      {wellnessQuery.isPending ? (
        <SummarySkeleton />
      ) : wellnessQuery.isError ? (
        <section
          aria-label="Fitness data error"
          className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
        >
          <SectionError
            title="Fitness and wellness data could not load"
            error={wellnessQuery.error}
            onRetry={() => void wellnessQuery.refetch()}
            isRetrying={wellnessQuery.isFetching}
          />
        </section>
      ) : (
        <div
          key={tab}
          id={`fitness-panel-${tab}`}
          role="tabpanel"
          aria-labelledby={`fitness-tab-${tab}`}
          tabIndex={0}
          className="row-enter space-y-6 focus-visible:outline-none sm:space-y-8"
        >
          {tab === "fitness" ? (
            <>
            {!hasFitnessData ? (
            <>
              <section
                aria-label="No fitness data"
                className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
              >
                <EmptyPanel
                  pose="stretch"
                  icon={TrendingUp}
                  title="No fitness data yet"
                  body={
                    garminConnected
                      ? "Finish Garmin activities with training load to see fitness and form."
                      : "Finish activities with training load, or sync wellness data in intervals.icu, to see fitness and form."
                  }
                >
                  {intervalsConnected ? (
                    <a
                      href="https://intervals.icu"
                      target="_blank"
                      rel="noopener noreferrer"
                      className={buttonClassName({ variant: "outline", size: "sm" })}
                    >
                      Open intervals.icu
                      <ArrowUpRight aria-hidden="true" className="size-4" />
                    </a>
                  ) : null}
                </EmptyPanel>
              </section>
              {tips.length > 0 ? <AdaptiveTips tips={tips} /> : null}
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Reveal className="min-w-0">
                  <MetricCard
                    label="Fitness"
                    value={formatOneDecimal(pmcSummary?.ctl ?? null)}
                    hint={
                      pmcSummary
                        ? `CTL · ${formatDayShort(pmcSummary.date)}`
                        : "CTL"
                    }
                    help="Fitness (CTL) is your rolling 42-day training load. More load raises it, and rest days lower it slowly."
                  />
                </Reveal>
                <Reveal className="min-w-0" delay={0.05}>
                  <MetricCard
                    label="Fatigue"
                    value={formatOneDecimal(pmcSummary?.atl ?? null)}
                    hint="ATL"
                    help="Fatigue (ATL) is your rolling 7-day training load. It moves faster than fitness and shows your recent stress."
                  />
                </Reveal>
                <Reveal className="min-w-0" delay={0.1}>
                  <MetricCard
                    label="Form"
                    value={
                      pmcSummary?.form !== null && pmcSummary?.form !== undefined
                        ? formatSigned(pmcSummary.form)
                        : "—"
                    }
                    hint="Fitness − fatigue"
                    help="Form (TSB) is fitness minus fatigue. Positive values mean fresher legs. Negative values mean you still carry fatigue."
                    status={formState?.label}
                    statusClass={
                      formState ? FORM_TONE_CLASS[formState.tone] : undefined
                    }
                  />
                </Reveal>
                <Reveal className="min-w-0" delay={0.15}>
                  <MetricCard
                    label="Ramp rate"
                    value={
                      pmcSummary?.rampRate !== null &&
                      pmcSummary?.rampRate !== undefined
                        ? formatSigned(pmcSummary.rampRate)
                        : "—"
                    }
                    hint="CTL per week"
                    help="Ramp rate is how much your fitness changes each week. A slow, steady rise is easier to hold. A fast rise raises injury risk."
                    status={rampState?.label}
                    statusClass={
                      rampState ? RAMP_TONE_CLASS[rampState.tone] : undefined
                    }
                  />
                </Reveal>
              </div>

              {tips.length > 0 ? <AdaptiveTips tips={tips} /> : null}

              <Reveal>
              <section
                aria-labelledby="pmc-heading"
                className="rounded-2xl surface-3d p-4 shadow-panel transition-[border-color] duration-200 hover:border-outline-strong sm:p-6"
              >
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2
                      id="pmc-heading"
                      className="display-title text-[1.35rem] text-on-surface"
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
                      pose="stretch"
                      icon={TrendingUp}
                      title="No fitness data in this range"
                      body="Choose a longer range."
                    />
                  </div>
                )}
              </section>
              </Reveal>

              <Reveal>
              <section
                aria-labelledby="workload-heading"
                className="rounded-2xl surface-3d p-4 shadow-panel transition-[border-color] duration-200 hover:border-outline-strong sm:p-6"
              >
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2
                      id="workload-heading"
                      className="display-title text-[1.35rem] text-on-surface"
                    >
                      Load balance
                    </h2>
                    <p className="mt-0.5 text-xs text-muted">
                      7-day training load compared with your 4-week weekly
                      average.
                    </p>
                  </div>
                  {workloadLatest &&
                  workloadLatest.ratio !== null &&
                  workloadState ? (
                    <div className="text-right">
                      <AnimatedValue
                        text={`${workloadLatest.ratio.toFixed(1)}×`}
                        className="tnum display-number block text-[1.5rem] leading-none text-on-surface"
                      />
                      <p className="mt-1 text-[0.68rem] font-medium text-muted">
                        {formatDayShort(workloadLatest.date)} ·{" "}
                        <span className={WORKLOAD_TONE_CLASS[workloadState.tone]}>
                          {workloadState.label}
                        </span>
                      </p>
                    </div>
                  ) : null}
                </div>

                {activitiesQuery.isPending ? (
                  <div
                    aria-busy="true"
                    aria-label="Loading load balance"
                    className="mt-4"
                  >
                    <span className="sr-only">Loading load balance...</span>
                    <Skeleton
                      className="h-[260px] w-full sm:h-[280px]"
                      rounded="2xl"
                    />
                  </div>
                ) : activitiesQuery.isError ? (
                  <div className="mt-4">
                    <SectionError
                      title="Load balance could not load"
                      error={activitiesQuery.error}
                      onRetry={() => void activitiesQuery.refetch()}
                      isRetrying={activitiesQuery.isFetching}
                    />
                  </div>
                ) : workloadPoints.length === 0 ? (
                  <div className="mt-4">
                    <EmptyPanel
                      pose="run"
                      icon={Activity}
                      title="No training load in this range"
                      body="Sessions with training load will map your load balance here."
                    />
                  </div>
                ) : (
                  <div className="mt-4">
                    <ul
                      aria-label="Chart legend"
                      className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted"
                    >
                      <li className="inline-flex items-center gap-1.5">
                        <span
                          aria-hidden="true"
                          className="h-0.5 w-4 rounded-full bg-[var(--chart-ctl)]"
                        />
                        Load ratio
                      </li>
                      <li className="inline-flex items-center gap-1.5">
                        <span
                          aria-hidden="true"
                          className="size-2.5 rounded-sm bg-[var(--chart-form-positive)] opacity-30"
                        />
                        Target 0.8–1.3×
                      </li>
                    </ul>
                    <div className="mt-2">
                      <WorkloadRatioChart points={workloadPoints} />
                      <p className="sr-only">
                        {summarizeWorkload(workloadPoints, workloadLatest)}
                      </p>
                    </div>
                  </div>
                )}
              </section>
              </Reveal>
            </>
          )}

          {insights.length > 0 ? (
            <FitnessInsights insights={insights} />
          ) : null}
            </>
          ) : null}

          {tab === "volume" ? (
            <>
              <LifetimeTotals
        totals={lifetime}
        pending={lifetimePending}
        error={lifetimeError}
        onRetry={retryLifetime}
        isRetrying={lifetimeRetrying}
        unitSystem={unitSystem}
      />

              <ProgressionSection
        wellness={wellnessQuery.data ?? []}
        activities={activitiesQuery.data ?? []}
        activitiesPending={activitiesQuery.isPending}
        activitiesError={activitiesQuery.isError ? activitiesQuery.error : null}
        onRetryActivities={() => void activitiesQuery.refetch()}
        isRetryingActivities={activitiesQuery.isFetching}
        range={range}
        weekStartsOn={preferences.firstDayOfWeek}
        unitSystem={unitSystem}
      />

      <Reveal>
      <section
        aria-labelledby="volume-heading"
        className="rounded-2xl surface-3d p-4 shadow-panel transition-[border-color] duration-200 hover:border-outline-strong sm:p-6"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2
              id="volume-heading"
              className="display-title text-[1.35rem] text-on-surface"
            >
              Training volume
            </h2>
          </div>
          <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto">
            <div className="min-w-0 max-w-full">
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
            <div className="min-w-0 max-w-full">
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
              pose="run"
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
                  <AnimatedValue
                    text={formatVolumeValue(
                      volumeMetric,
                      volumeSeries.total,
                      unitSystem,
                    )}
                  />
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
      </Reveal>

      <Reveal>
      <section
        aria-labelledby="zones-heading"
        className="rounded-2xl surface-3d p-4 shadow-panel transition-[border-color] duration-200 hover:border-outline-strong sm:p-6"
      >
        <div className="mb-4">
          <h2
            id="zones-heading"
            className="display-title text-[1.35rem] text-on-surface"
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
            pose="search"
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
      </Reveal>

              <PersonalRecordsSection
                sports={personalRecords}
                unitSystem={unitSystem}
              />
            </>
          ) : null}

          {tab === "wellness" ? (
            <>
              {hasWellnessSeries ? (
                <WellnessSection
                  series={wellnessSeries}
                  range={range}
                  unitSystem={unitSystem}
                />
              ) : !garminConnected ? (
                <section
                  aria-label="No wellness data"
                  className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
                >
                  <EmptyPanel
                    pose="sleep"
                    icon={HeartPulse}
                    title="No wellness data yet"
                    body={
                      intervalsConnected
                        ? "Sync sleep, HRV, resting heart rate, or steps from intervals.icu to see wellness trends."
                        : "Connect a wearable that syncs sleep, HRV, resting heart rate, or steps to see wellness trends."
                    }
                  >
                    {intervalsConnected ? (
                      <a
                        href="https://intervals.icu"
                        target="_blank"
                        rel="noopener noreferrer"
                        className={buttonClassName({
                          variant: "outline",
                          size: "sm",
                        })}
                      >
                        Open intervals.icu
                        <ArrowUpRight aria-hidden="true" className="size-4" />
                      </a>
                    ) : null}
                  </EmptyPanel>
                </section>
              ) : null}

              {garminConnected ? (
                <GarminRecoverySection
                  intervalsConnected={intervalsConnected}
                  rangeId={garminRangeId}
                  onRangeChange={setGarminRangeId}
                />
              ) : null}

              {garminConnected ? (
                <GarminRecentActivities rangeId={garminRangeId} />
              ) : null}
            </>
          ) : null}

          {tab === "health" ? (
            <HealthSection
              wellness={wellnessQuery.data ?? []}
              today={today}
              range={range}
            />
          ) : null}
        </div>
      )}
    </div>
  );
}
