"use client";

import { useMemo, type ReactNode } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  Bike,
  Dumbbell,
  Footprints,
  Waves,
} from "lucide-react";
import { RecoveryChart } from "@/components/garmin/recovery-chart";
import {
  BodyBatteryStressChart,
  RestingHrChart,
  SleepStagesChart,
  StepsChart,
} from "@/components/garmin/recovery-charts";
import { AnimatedValue } from "@/components/ui/animated-value";
import { Button, buttonClassName } from "@/components/ui/button";
import { Reveal } from "@/components/ui/reveal";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { useWellnessRange } from "@/hooks/use-fitness-data";
import { useGarminInsights } from "@/hooks/use-garmin-insights";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import { MascotBadge } from "@/components/ui/mascot";
import { ApiClientError } from "@/lib/api-client";
import { formatDateRange, formatDayShort } from "@/lib/calendar-format";
import { addDays } from "@/lib/date-keys";
import { getLatestPmc } from "@/lib/fitness";
import {
  GARMIN_RANGE_OPTIONS,
  averageOf,
  buildRecoveryAverages,
  buildRecoverySignals,
  buildRecoveryTips,
  findLatestValue,
  formatHrv,
  formatSleep,
  formatSteps,
  getGarminRange,
  getGarminSportGroup,
  getGarminSportLabel,
} from "@/lib/garmin/summary";
import type {
  GarminActivityItem,
  GarminDay,
  GarminRangeId,
} from "@/lib/garmin/types";
import {
  formatDistance,
  formatDurationShort,
  type UnitSystem,
} from "@/lib/units";
import { cn } from "@/lib/utils";

const SIGNAL_DOT: Record<"good" | "watch" | "neutral", string> = {
  good: "bg-secondary",
  watch: "bg-primary",
  neutral: "bg-outline-strong",
};

function lastDayWith(
  days: readonly GarminDay[],
  pick: (day: GarminDay) => number | null,
): GarminDay | null {
  for (let index = days.length - 1; index >= 0; index -= 1) {
    const day = days[index]!;
    if (pick(day) !== null) return day;
  }
  return null;
}

function titleCase(value: string): string {
  return value.charAt(0) + value.slice(1).toLowerCase();
}

function formatCount(value: number): string {
  return new Intl.NumberFormat("en-US").format(Math.round(value));
}

function InsightsSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading recovery data"
      className="space-y-5"
    >
      <span className="sr-only">Loading recovery data...</span>
      <div aria-hidden="true" className="space-y-5">
        <Skeleton className="h-[140px] w-full" rounded="xl" />
        <Skeleton className="h-[140px] w-full" rounded="xl" />
        <Skeleton className="h-[178px] w-full" rounded="xl" />
        <Skeleton className="h-[360px] w-full" rounded="xl" />
        <Skeleton className="h-[260px] w-full" rounded="xl" />
      </div>
    </div>
  );
}

function LatestCell({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="min-w-0 bg-surface p-4">
      <dt className="truncate text-xs text-muted">{label}</dt>
      <dd className="display-number mt-1.5 text-[1.5rem] leading-none text-on-surface">
        <AnimatedValue text={value} />
      </dd>
      <dd className="mt-1.5 truncate text-xs text-muted">{hint}</dd>
    </div>
  );
}

function AverageCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-lg border border-outline bg-surface-muted/40 px-3 py-2.5">
      <dt className="truncate text-[0.68rem] text-muted">{label}</dt>
      <dd className="tnum mt-1 truncate text-sm font-semibold text-on-surface">
        <AnimatedValue text={value} />
      </dd>
    </div>
  );
}

function SportIcon({ sport }: { sport: string }) {
  const group = getGarminSportGroup(sport);
  const Icon =
    group === "ride"
      ? Bike
      : group === "swim"
        ? Waves
        : group === "strength"
          ? Dumbbell
          : group === "run" || group === "walk"
            ? Footprints
            : Activity;
  return <Icon aria-hidden="true" className="size-4" strokeWidth={1.75} />;
}

function ActivityRow({
  activity,
  unitSystem,
}: {
  activity: GarminActivityItem;
  unitSystem: UnitSystem;
}) {
  const dateKey = activity.startedAt.slice(0, 10);
  const meta = `${formatDayShort(dateKey)} · ${getGarminSportLabel(activity.sport)}`;
  const hasDistance = activity.distanceMeters !== null && activity.distanceMeters > 0;
  const primary = hasDistance
    ? formatDistance(activity.distanceMeters, unitSystem)
    : formatDurationShort(activity.durationSeconds);
  const secondary = [
    hasDistance ? formatDurationShort(activity.durationSeconds) : null,
    activity.averageHeartRate !== null
      ? `${Math.round(activity.averageHeartRate)} bpm`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <li className="border-b border-outline last:border-0">
      <a
        href={`https://connect.garmin.com/modern/activity/${encodeURIComponent(activity.id)}`}
        target="_blank"
        rel="noopener noreferrer"
        className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-1 py-3 transition-colors duration-150 hover:bg-surface-muted sm:px-2"
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-surface-muted text-muted">
          <SportIcon sport={activity.sport} />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium text-on-surface">
            {activity.name}
          </span>
          <span className="mt-0.5 block truncate text-xs text-muted">
            {meta}
          </span>
        </span>
        <span className="text-right">
          <span className="tnum block whitespace-nowrap text-sm font-medium text-on-surface">
            {primary}
          </span>
          <span className="tnum mt-0.5 flex items-center justify-end gap-1 whitespace-nowrap text-xs text-muted">
            {secondary || "View"}
            <ArrowUpRight aria-hidden="true" className="size-3" strokeWidth={1.8} />
            <span className="sr-only">on Garmin Connect, opens in a new tab</span>
          </span>
        </span>
      </a>
    </li>
  );
}

function LegendItem({
  color,
  line,
  children,
}: {
  color: string;
  line?: boolean;
  children: ReactNode;
}) {
  return (
    <li className="inline-flex items-center gap-1.5">
      <span
        aria-hidden="true"
        className={cn(
          "shrink-0",
          line ? "h-0.5 w-4 rounded-full" : "size-2 rounded-sm",
        )}
        style={{ backgroundColor: color }}
      />
      {children}
    </li>
  );
}

/**
 * Recovery block on the Fitness & wellness page. Shows Garmin sleep, HRV,
 * resting heart rate, steps, SpO2, Body Battery, stress, recovery signals and
 * tips, and trend charts. The selected range is controlled by the page so
 * the recent activities list can sit at the end of the page.
 */
export function GarminRecoverySection({
  intervalsConnected = false,
  rangeId,
  onRangeChange,
}: {
  intervalsConnected?: boolean;
  rangeId: GarminRangeId;
  onRangeChange: (next: GarminRangeId) => void;
}) {
  const today = useTodayKey();

  const range = useMemo(
    () => (today ? getGarminRange(rangeId, today) : null),
    [rangeId, today],
  );
  const insightsQuery = useGarminInsights(range);
  const intervalsRange = useMemo(
    () =>
      intervalsConnected && today
        ? { from: addDays(today, -41), to: today }
        : null,
    [intervalsConnected, today],
  );
  const wellnessQuery = useWellnessRange(intervalsRange);

  const insights = insightsQuery.data ?? null;
  const days = useMemo(() => insights?.days ?? [], [insights]);
  const pmc = useMemo(
    () =>
      intervalsConnected && today
        ? getLatestPmc(wellnessQuery.data ?? [], today)
        : null,
    [intervalsConnected, today, wellnessQuery.data],
  );

  const sleepDay = lastDayWith(days, (day) => day.sleepSeconds);
  const hrvDay = lastDayWith(days, (day) => day.hrv);
  const rhrDay = lastDayWith(days, (day) => day.restingHeartRate);
  const stepsDay = lastDayWith(days, (day) => day.steps);
  const batteryDay = lastDayWith(days, (day) => day.bodyBattery);
  const stressDay = lastDayWith(days, (day) => day.stress);
  const spo2Day = lastDayWith(days, (day) => day.spo2);

  const latestSleep = findLatestValue(days, (day) => day.sleepSeconds);
  const latestHrv = findLatestValue(days, (day) => day.hrv);
  const latestRhr = findLatestValue(days, (day) => day.restingHeartRate);
  const latestBattery = findLatestValue(days, (day) => day.bodyBattery);
  const latestSteps = findLatestValue(days, (day) => day.steps);
  const latestStress = findLatestValue(days, (day) => day.stress);
  const latestSpo2 = findLatestValue(days, (day) => day.spo2);
  const latestSleepScore = findLatestValue(days, (day) => day.sleepScore);
  const floorsDay = lastDayWith(days, (day) => day.floors);
  const caloriesDay = lastDayWith(days, (day) => day.calories);
  const latestFloors = findLatestValue(days, (day) => day.floors);
  const latestCalories = findLatestValue(days, (day) => day.calories);

  const averages = useMemo(() => buildRecoveryAverages(days), [days]);
  const signals = useMemo(
    () => buildRecoverySignals(days, pmc?.form ?? null),
    [days, pmc?.form],
  );
  const tips = useMemo(
    () => buildRecoveryTips(days, pmc?.form ?? null),
    [days, pmc?.form],
  );

  const rangeControl = (
    <div className="flex items-center gap-2">
      <span id="recovery-range-label" className="sr-only">
        Date range
      </span>
      <SegmentedControl
        name="recovery-range"
        value={rangeId}
        options={GARMIN_RANGE_OPTIONS}
        onChange={onRangeChange}
        labelledBy="recovery-range-label"
      />
    </div>
  );

  const sectionHeader = (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h2
          id="recovery-heading"
          className="display-title text-[1.35rem] text-on-surface"
        >
          Recovery
        </h2>
      </div>
      {rangeControl}
    </header>
  );

  if (!today || !range || insightsQuery.isPending) {
    return (
      <div className="space-y-5">
        {sectionHeader}
        <InsightsSkeleton />
      </div>
    );
  }

  if (insightsQuery.isError) {
    const error = insightsQuery.error;
    const needsSettings =
      error instanceof ApiClientError &&
      (error.status === 409 ||
        error.code === "garmin_not_connected" ||
        error.code === "garmin_key_rejected");
    return (
      <div className="space-y-5">
        {sectionHeader}
        <section
          role="alert"
          className="rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-on-surface">
                Garmin data is unavailable
              </h2>
              <p className="mt-1 max-w-xl text-sm leading-relaxed text-muted">
                {needsSettings
                  ? error.message
                  : "Could not load Garmin data. Try again in a moment."}
              </p>
            </div>
            <MascotBadge pose="oops" size={48} />
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {!needsSettings ? (
              <Button size="sm" onClick={() => void insightsQuery.refetch()}>
                Try again
              </Button>
            ) : null}
            <Link
              href="/settings"
              className={buttonClassName({
                variant: needsSettings ? "primary" : "outline",
                size: "sm",
              })}
            >
              Open settings
            </Link>
          </div>
        </section>
      </div>
    );
  }

  if (!insights || (days.length === 0 && insights.activities.length === 0)) {
    return (
      <div className="space-y-5">
        {sectionHeader}
        <section
          aria-label="No Garmin data"
          className="rounded-xl border border-dashed border-outline-strong bg-surface px-5 py-8 text-center"
        >
          <MascotBadge pose="sleep" size={56} className="mx-auto" />
          <h2 className="mt-4 text-base font-semibold text-on-surface">
            No Garmin data in this range
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-muted">
            Sync your Garmin watch, then try a longer range.
          </p>
        </section>
      </div>
    );
  }

  const hasSleep = days.some((day) => day.sleepSeconds !== null);
  const hasHrv = days.some((day) => day.hrv !== null);
  const hasSleepStages = days.some(
    (day) =>
      day.deepSleepSeconds !== null ||
      day.lightSleepSeconds !== null ||
      day.remSleepSeconds !== null ||
      day.awakeSeconds !== null,
  );
  const hasSteps = days.some((day) => day.steps !== null);
  const hasRestingHr = days.some((day) => day.restingHeartRate !== null);
  const hasBatteryOrStress = days.some(
    (day) => day.bodyBattery !== null || day.stress !== null,
  );
  const stepsFraction =
    stepsDay?.steps != null && stepsDay.stepGoal != null && stepsDay.stepGoal > 0
      ? Math.round((stepsDay.steps / stepsDay.stepGoal) * 100)
      : null;
  const sleepStageAverage = {
    deep: averageOf(days, (day) => day.deepSleepSeconds),
    light: averageOf(days, (day) => day.lightSleepSeconds),
    rem: averageOf(days, (day) => day.remSleepSeconds),
    awake: averageOf(days, (day) => day.awakeSeconds),
  };
  const hasAverages = Object.values(averages).some((value) => value !== null);
  const rangeLabel = formatDateRange(range.start, range.end);

  return (
    <section aria-labelledby="recovery-heading" className="space-y-5">
      {sectionHeader}

      {insights.partial ? (
        <p className="text-xs text-muted">Some Garmin data did not load.</p>
      ) : null}

      <section aria-label="Latest readings">
        <Reveal>
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-outline bg-outline shadow-panel sm:grid-cols-3 lg:grid-cols-5">
          <LatestCell
            label="Sleep"
            value={formatSleep(latestSleep?.value ?? null)}
            hint={
              sleepDay?.sleepScore != null
                ? `Score ${Math.round(sleepDay.sleepScore)}`
                : sleepDay
                  ? formatDayShort(sleepDay.date)
                  : "No data"
            }
          />
          <LatestCell
            label="Sleep score"
            value={
              latestSleepScore !== null
                ? String(Math.round(latestSleepScore.value))
                : "—"
            }
            hint="Out of 100"
          />
          <LatestCell
            label="HRV"
            value={formatHrv(latestHrv?.value ?? null)}
            hint={
              hrvDay?.hrvStatus
                ? titleCase(hrvDay.hrvStatus)
                : hrvDay
                  ? formatDayShort(hrvDay.date)
                  : "No data"
            }
          />
          <LatestCell
            label="Resting HR"
            value={
              latestRhr !== null
                ? `${Math.round(latestRhr.value)} bpm`
                : "—"
            }
            hint={rhrDay ? formatDayShort(rhrDay.date) : "No data"}
          />
          <LatestCell
            label="Body Battery"
            value={
              latestBattery !== null ? String(Math.round(latestBattery.value)) : "—"
            }
            hint={batteryDay ? formatDayShort(batteryDay.date) : "No data"}
          />
          <LatestCell
            label="Stress"
            value={
              latestStress !== null ? String(Math.round(latestStress.value)) : "—"
            }
            hint={stressDay ? "Daily average" : "No data"}
          />
          <LatestCell
            label="Blood oxygen"
            value={
              latestSpo2 !== null ? `${Math.round(latestSpo2.value)}%` : "—"
            }
            hint={spo2Day ? formatDayShort(spo2Day.date) : "No data"}
          />
          <LatestCell
            label="Steps"
            value={formatSteps(latestSteps?.value ?? null)}
            hint={
              stepsFraction !== null
                ? `${stepsFraction}% of goal`
                : stepsDay
                  ? formatDayShort(stepsDay.date)
                  : "No data"
            }
          />
          <LatestCell
            label="Floors"
            value={latestFloors !== null ? formatCount(latestFloors.value) : "—"}
            hint={floorsDay ? formatDayShort(floorsDay.date) : "No data"}
          />
          <LatestCell
            label="Calories"
            value={
              latestCalories !== null
                ? `${formatCount(latestCalories.value)} kcal`
                : "—"
            }
            hint={caloriesDay ? formatDayShort(caloriesDay.date) : "No data"}
          />
        </dl>
        </Reveal>
      </section>

      {hasAverages ? (
        <Reveal>
        <section
          aria-labelledby="averages-heading"
          className="rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2
              id="averages-heading"
              className="display-title text-[1.3rem] text-on-surface"
            >
              Range averages
            </h2>
            <p className="text-sm text-muted">{rangeLabel}</p>
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
            <AverageCell
              label="Sleep"
              value={formatSleep(averages.sleepSeconds)}
            />
            <AverageCell
              label="Sleep score"
              value={
                averages.sleepScore !== null
                  ? String(Math.round(averages.sleepScore))
                  : "—"
              }
            />
            <AverageCell label="HRV" value={formatHrv(averages.hrv)} />
            <AverageCell
              label="Resting HR"
              value={
                averages.restingHeartRate !== null
                  ? `${Math.round(averages.restingHeartRate)} bpm`
                  : "—"
              }
            />
            <AverageCell
              label="Body Battery"
              value={
                averages.bodyBattery !== null
                  ? String(Math.round(averages.bodyBattery))
                  : "—"
              }
            />
            <AverageCell
              label="Stress"
              value={
                averages.stress !== null
                  ? String(Math.round(averages.stress))
                  : "—"
              }
            />
            <AverageCell
              label="Blood oxygen"
              value={
                averages.spo2 !== null
                  ? `${Math.round(averages.spo2)}%`
                  : "—"
              }
            />
            <AverageCell
              label="Steps"
              value={
                averages.steps !== null ? formatSteps(averages.steps) : "—"
              }
            />
            <AverageCell
              label="Floors"
              value={
                averages.floors !== null ? formatCount(averages.floors) : "—"
              }
            />
            <AverageCell
              label="Calories"
              value={
                averages.calories !== null
                  ? `${formatCount(averages.calories)} kcal`
                  : "—"
              }
            />
          </dl>
        </section>
        </Reveal>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-2">
        <Reveal className="min-w-0">
        <section
          aria-labelledby="signals-heading"
          className="rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2
              id="signals-heading"
              className="display-title text-[1.3rem] text-on-surface"
            >
              Recovery signals
            </h2>
            {intervalsConnected && pmc ? (
              <p className="tnum text-xs text-muted">
                Fitness{" "}
                <span className="font-semibold text-on-surface">
                  <AnimatedValue
                    text={pmc.ctl !== null ? pmc.ctl.toFixed(1) : "—"}
                  />
                </span>{" "}
                · Fatigue{" "}
                <span className="font-semibold text-on-surface">
                  <AnimatedValue
                    text={pmc.atl !== null ? pmc.atl.toFixed(1) : "—"}
                  />
                </span>{" "}
                · Form{" "}
                <span className="font-semibold text-on-surface">
                  <AnimatedValue
                    text={
                      pmc.form !== null
                        ? `${pmc.form > 0 ? "+" : ""}${pmc.form.toFixed(1)}`
                        : "—"
                    }
                  />
                </span>
              </p>
            ) : null}
          </div>

          {signals.length > 0 ? (
            <ul className="mt-4 divide-y divide-outline border-t border-outline">
              {signals.map((signal) => (
                <li key={signal.id} className="flex items-start gap-3 py-3">
                  <span
                    aria-hidden="true"
                    className={cn(
                      "mt-1.5 size-1.5 shrink-0 rounded-full",
                      SIGNAL_DOT[signal.tone],
                    )}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-on-surface">
                      {signal.title}
                    </p>
                    <p className="mt-0.5 text-sm leading-relaxed text-muted">
                      {signal.detail}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-muted">
              Add a few nights of Garmin data to see recovery signals.
            </p>
          )}
        </section>
        </Reveal>

        <Reveal className="min-w-0" delay={0.06}>
        <section
          aria-labelledby="tips-heading"
          className="rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2
              id="tips-heading"
              className="display-title text-[1.3rem] text-on-surface"
            >
              Recovery tips
            </h2>
            <span className="text-xs text-muted">Based on this range</span>
          </div>
          {tips.length > 0 ? (
            <ul className="mt-4 divide-y divide-outline border-t border-outline">
              {tips.map((tip) => (
                <li key={tip.id} className="flex items-start gap-3 py-3">
                  <span
                    aria-hidden="true"
                    className={cn(
                      "mt-1.5 size-1.5 shrink-0 rounded-full",
                      SIGNAL_DOT[tip.tone],
                    )}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-on-surface">
                      {tip.title}
                    </p>
                    <p className="mt-0.5 text-sm leading-relaxed text-muted">
                      {tip.detail}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-muted">
              Recovery tips appear when Garmin data is available.
            </p>
          )}
        </section>
        </Reveal>
      </div>

      {hasSleep || hasHrv ? (
        <Reveal>
        <section
          aria-labelledby="trend-heading"
          className="rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2
                id="trend-heading"
                className="display-title text-[1.3rem] text-on-surface"
              >
                Sleep and HRV
              </h2>
              <p className="mt-1 text-sm text-muted">{rangeLabel}</p>
            </div>
            <ul
              aria-label="Chart legend"
              className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted"
            >
              {hasSleep ? (
                <LegendItem color="var(--chart-tsb)">Sleep</LegendItem>
              ) : null}
              {hasHrv ? (
                <LegendItem color="var(--chart-ctl)" line>
                  HRV
                </LegendItem>
              ) : null}
            </ul>
          </div>
          <div className="mt-3">
            <RecoveryChart days={days} />
          </div>
        </section>
        </Reveal>
      ) : null}

      {hasSleepStages || hasSteps ? (
        <div
          className={cn(
            "grid gap-5",
            hasSleepStages && hasSteps && "lg:grid-cols-2",
          )}
        >
          {hasSleepStages ? (
            <Reveal className="min-w-0">
            <section
              aria-labelledby="sleep-stages-heading"
              className="rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2
                    id="sleep-stages-heading"
                    className="display-title text-[1.3rem] text-on-surface"
                  >
                    Sleep stages
                  </h2>
                  <p className="mt-1 text-sm text-muted">{rangeLabel}</p>
                </div>
                <ul
                  aria-label="Chart legend"
                  className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted"
                >
                  <LegendItem color="var(--chart-ctl)">Deep</LegendItem>
                  <LegendItem color="var(--chart-tsb)">Light</LegendItem>
                  <LegendItem color="var(--chart-elevation)">REM</LegendItem>
                  <LegendItem color="var(--chart-steps)">Awake</LegendItem>
                </ul>
              </div>
              <div className="mt-3">
                <SleepStagesChart days={days} />
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-2.5 border-t border-outline pt-3">
                <AverageCell
                  label="Avg deep"
                  value={formatSleep(sleepStageAverage.deep)}
                />
                <AverageCell
                  label="Avg light"
                  value={formatSleep(sleepStageAverage.light)}
                />
                <AverageCell
                  label="Avg REM"
                  value={formatSleep(sleepStageAverage.rem)}
                />
                <AverageCell
                  label="Avg awake"
                  value={formatSleep(sleepStageAverage.awake)}
                />
              </dl>
            </section>
            </Reveal>
          ) : null}

          {hasSteps ? (
            <Reveal className="min-w-0" delay={0.06}>
            <section
              aria-labelledby="steps-heading"
              className="rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2
                    id="steps-heading"
                    className="display-title text-[1.3rem] text-on-surface"
                  >
                    Steps
                  </h2>
                  <p className="mt-1 text-sm text-muted">{rangeLabel}</p>
                </div>
                <ul
                  aria-label="Chart legend"
                  className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted"
                >
                  <LegendItem color="var(--chart-steps)">Steps</LegendItem>
                  <LegendItem color="var(--chart-axis)" line>
                    Goal
                  </LegendItem>
                </ul>
              </div>
              <div className="mt-3">
                <StepsChart days={days} />
              </div>
            </section>
            </Reveal>
          ) : null}
        </div>
      ) : null}

      {hasRestingHr || hasBatteryOrStress ? (
        <div
          className={cn(
            "grid gap-5",
            hasRestingHr && hasBatteryOrStress && "lg:grid-cols-2",
          )}
        >
          {hasRestingHr ? (
            <Reveal className="min-w-0">
            <section
              aria-labelledby="resting-hr-heading"
              className="rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2
                    id="resting-hr-heading"
                    className="display-title text-[1.3rem] text-on-surface"
                  >
                    Resting heart rate
                  </h2>
                  <p className="mt-1 text-sm text-muted">{rangeLabel}</p>
                </div>
                <ul
                  aria-label="Chart legend"
                  className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted"
                >
                  <LegendItem color="var(--chart-hr)" line>
                    Resting HR
                  </LegendItem>
                </ul>
              </div>
              <div className="mt-3">
                <RestingHrChart days={days} />
              </div>
            </section>
            </Reveal>
          ) : null}

          {hasBatteryOrStress ? (
            <Reveal className="min-w-0" delay={0.06}>
            <section
              aria-labelledby="battery-stress-heading"
              className="rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2
                    id="battery-stress-heading"
                    className="display-title text-[1.3rem] text-on-surface"
                  >
                    Body Battery and stress
                  </h2>
                  <p className="mt-1 text-sm text-muted">{rangeLabel}</p>
                </div>
                <ul
                  aria-label="Chart legend"
                  className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted"
                >
                  <LegendItem color="var(--chart-ctl)" line>
                    Body Battery
                  </LegendItem>
                  <LegendItem color="var(--chart-atl)" line>
                    Stress
                  </LegendItem>
                </ul>
              </div>
              <div className="mt-3">
                <BodyBatteryStressChart days={days} />
              </div>
            </section>
            </Reveal>
          ) : null}
        </div>
      ) : null}

    </section>
  );
}

/**
 * Recent Garmin activities for the recovery range. Shares the insights query
 * with the recovery section, so it makes no extra request.
 */
export function GarminRecentActivities({ rangeId }: { rangeId: GarminRangeId }) {
  const today = useTodayKey();
  const unitSystem = useUnitSystem();
  const range = useMemo(
    () => (today ? getGarminRange(rangeId, today) : null),
    [rangeId, today],
  );
  const insightsQuery = useGarminInsights(range);
  const insights = insightsQuery.data;
  if (
    !insights ||
    (insights.days.length === 0 && insights.activities.length === 0)
  ) {
    return null;
  }
  return (
    <Reveal>
    <section
      aria-labelledby="garmin-activities-heading"
      className="rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="garmin-activities-heading"
          className="display-title text-[1.3rem] text-on-surface"
        >
          Recent activities
        </h2>
        <span className="text-xs text-muted">From Garmin Connect</span>
      </div>
      {insights.activities.length > 0 ? (
        <ul className="mt-3 border-t border-outline">
          {insights.activities.slice(0, 10).map((activity) => (
            <ActivityRow
              key={activity.id}
              activity={activity}
              unitSystem={unitSystem}
            />
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-muted">
          No Garmin activities in this range.
        </p>
      )}
    </section>
    </Reveal>
  );
}
