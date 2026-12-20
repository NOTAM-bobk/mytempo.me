"use client";

import { useMemo, useState } from "react";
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
import { Button, buttonClassName } from "@/components/ui/button";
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
  buildRecoverySignals,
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

function InsightsSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading recovery data"
      className="space-y-5"
    >
      <span className="sr-only">Loading recovery data...</span>
      <div aria-hidden="true" className="space-y-5">
        <Skeleton className="h-[108px] w-full" rounded="xl" />
        <Skeleton className="h-[178px] w-full" rounded="xl" />
        <Skeleton className="h-[360px] w-full" rounded="xl" />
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
        {value}
      </dd>
      <dd className="mt-1.5 truncate text-xs text-muted">{hint}</dd>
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

export function InsightsView({
  intervalsConnected,
}: {
  intervalsConnected: boolean;
}) {
  const today = useTodayKey();
  const unitSystem = useUnitSystem();
  const [rangeId, setRangeId] = useState<GarminRangeId>("14d");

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

  const latestSleep = findLatestValue(days, (day) => day.sleepSeconds);
  const latestHrv = findLatestValue(days, (day) => day.hrv);
  const latestRhr = findLatestValue(days, (day) => day.restingHeartRate);
  const latestBattery = findLatestValue(days, (day) => day.bodyBattery);
  const latestSteps = findLatestValue(days, (day) => day.steps);
  const latestStress = findLatestValue(days, (day) => day.stress);

  const signals = useMemo(
    () => buildRecoverySignals(days, pmc?.form ?? null),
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
        onChange={setRangeId}
        labelledBy="recovery-range-label"
      />
    </div>
  );

  const pageHeader = (
    <header className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <h1 className="display-title text-[1.55rem] leading-tight text-on-surface sm:text-[1.85rem]">
          Recovery
        </h1>
        <p className="mt-1 max-w-xl text-sm leading-relaxed text-muted">
          Sleep, HRV, and readiness from Garmin.
        </p>
      </div>
      <MascotBadge pose="sleep" size={52} className="hidden sm:inline-grid" />
    </header>
  );

  if (!today || !range || insightsQuery.isPending) {
    return (
      <div className="space-y-6 sm:space-y-8">
        {pageHeader}
        <div className="flex justify-end">{rangeControl}</div>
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
      <div className="space-y-6 sm:space-y-8">
        {pageHeader}
        <div className="flex justify-end">{rangeControl}</div>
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
      <div className="space-y-6 sm:space-y-8">
        {pageHeader}
        <div className="flex justify-end">{rangeControl}</div>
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
  const stepsFraction =
    stepsDay?.steps != null && stepsDay.stepGoal != null && stepsDay.stepGoal > 0
      ? Math.round((stepsDay.steps / stepsDay.stepGoal) * 100)
      : null;

  return (
    <div className="space-y-6 sm:space-y-8">
      {pageHeader}
      <div className="flex justify-end">{rangeControl}</div>

      {insights.partial ? (
        <p className="text-xs text-muted">Some Garmin data did not load.</p>
      ) : null}

      <section aria-label="Latest readings">
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-outline bg-outline shadow-panel sm:grid-cols-3 lg:grid-cols-6">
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
        </dl>
      </section>

      {intervalsConnected ? (
        <section
          aria-labelledby="combined-heading"
          className="rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2
              id="combined-heading"
              className="display-title text-[1.3rem] text-on-surface"
            >
              Training and recovery
            </h2>
            {pmc ? (
              <p className="tnum text-xs text-muted">
                Fitness{" "}
                <span className="font-semibold text-on-surface">
                  {pmc.ctl !== null ? pmc.ctl.toFixed(1) : "—"}
                </span>{" "}
                · Fatigue{" "}
                <span className="font-semibold text-on-surface">
                  {pmc.atl !== null ? pmc.atl.toFixed(1) : "—"}
                </span>{" "}
                · Form{" "}
                <span className="font-semibold text-on-surface">
                  {pmc.form !== null
                    ? `${pmc.form > 0 ? "+" : ""}${pmc.form.toFixed(1)}`
                    : "—"}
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
      ) : null}

      {hasSleep || hasHrv ? (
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
              <p className="mt-1 text-sm text-muted">
                {range ? formatDateRange(range.start, range.end) : null}
              </p>
            </div>
            <ul
              aria-label="Chart legend"
              className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted"
            >
              {hasSleep ? (
                <li className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="size-2 rounded-sm bg-[var(--chart-tsb)]"
                  />
                  Sleep
                </li>
              ) : null}
              {hasHrv ? (
                <li className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="h-0.5 w-4 rounded-full bg-[var(--chart-ctl)]"
                  />
                  HRV
                </li>
              ) : null}
            </ul>
          </div>
          <div className="mt-3">
            <RecoveryChart days={days} />
          </div>
        </section>
      ) : null}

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
    </div>
  );
}
