"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Activity, TrendingUp } from "lucide-react";
import {
  EmptyPanel,
} from "@/components/fitness/empty-panel";
import { FitnessProgressionChart } from "@/components/fitness/fitness-progression-chart";
import { SectionError } from "@/components/fitness/section-error";
import { SPORT_COLOR_VAR } from "@/components/fitness/volume-chart";
import { SportProgressionChart } from "@/components/fitness/sport-progression-chart";
import { AnimatedValue } from "@/components/ui/animated-value";
import { Reveal } from "@/components/ui/reveal";
import { SPORT_ICONS, SPORT_TONES } from "@/components/ui/sport-mark";
import { Skeleton } from "@/components/ui/skeleton";
import type { DateRange } from "@/lib/calendar";
import { formatSigned } from "@/lib/fitness";
import type { ActivitySummary, WellnessDay } from "@/lib/intervals/types";
import {
  buildFitnessProgression,
  buildSportProgressions,
  formatSportPerformance,
  formatSportVolume,
  type SportProgression,
} from "@/lib/progression";
import { SPORT_GROUPS, type SportGroupId } from "@/lib/sports";
import type { UnitSystem } from "@/lib/units";
import { cn } from "@/lib/utils";

function performanceLabel(progression: SportProgression): string {
  if (progression.metric === "pace" || progression.metric === "swimPace") {
    return "Latest pace";
  }
  if (progression.metric === "power") return "Latest power";
  if (progression.metric === "speed") return "Latest speed";
  if (progression.metric === "heartRate") return "Latest heart rate";
  return "";
}

function summarizeFitness(
  progression: ReturnType<typeof buildFitnessProgression>,
): string {
  if (!progression.hasCtl && !progression.hasLoad) {
    return "Fitness progression chart. No load or fitness data in this range.";
  }
  const grain =
    progression.granularity === "week" ? "weekly" : "monthly";
  const parts = [
    `Fitness progression chart with ${progression.points.length} ${grain} buckets.`,
  ];
  if (progression.latestCtl !== null) {
    parts.push(`Latest fitness is ${progression.latestCtl.toFixed(1)}.`);
  }
  if (progression.ctlChange !== null) {
    parts.push(`Change across the range is ${formatSigned(progression.ctlChange)}.`);
  }
  if (progression.bestLoad) {
    parts.push(
      `Highest load is ${Math.round(progression.bestLoad.load)} in ${progression.bestLoad.fullLabel}.`,
    );
  }
  return parts.join(" ");
}

function summarizeSport(
  progression: SportProgression,
  unitSystem: UnitSystem,
): string {
  const label = SPORT_GROUPS[progression.group].label;
  const parts = [
    `${label} progression chart with ${progression.points.length} ${
      progression.granularity === "week" ? "weekly" : "monthly"
    } buckets.`,
    `${progression.totalSessions} ${
      progression.totalSessions === 1 ? "session" : "sessions"
    } and ${formatSportVolume(
      progression.volumeKind,
      progression.totalVolume,
      unitSystem,
    )} total.`,
  ];
  if (progression.metric && progression.bestPerformance !== null) {
    parts.push(
      `Best ${progression.metricLabel.toLowerCase()} is ${formatSportPerformance(
        progression.metric,
        progression.bestPerformance,
        unitSystem,
      )}.`,
    );
  }
  return parts.join(" ");
}

export function ProgressionSection({
  wellness,
  activities,
  activitiesPending,
  activitiesError,
  onRetryActivities,
  isRetryingActivities,
  range,
  weekStartsOn,
  unitSystem,
}: {
  wellness: readonly WellnessDay[];
  activities: readonly ActivitySummary[];
  activitiesPending: boolean;
  activitiesError: Error | null;
  onRetryActivities: () => void;
  isRetryingActivities: boolean;
  range: DateRange;
  weekStartsOn: 0 | 1;
  unitSystem: UnitSystem;
}) {
  const [selectedSport, setSelectedSport] = useState<SportGroupId | null>(null);

  const fitness = useMemo(
    () => buildFitnessProgression(wellness, activities, range, weekStartsOn),
    [activities, range, weekStartsOn, wellness],
  );
  const sports = useMemo(
    () => buildSportProgressions(activities, range, weekStartsOn),
    [activities, range, weekStartsOn],
  );
  const activeSport =
    sports.find((item) => item.group === selectedSport) ?? sports[0] ?? null;
  const trendLabel = `${fitness.trendWindow}-${
    fitness.granularity === "week" ? "week" : "month"
  } average`;
  const grainLabel = fitness.granularity === "week" ? "Weekly" : "Monthly";

  return (
    <section aria-labelledby="progression-heading" className="space-y-4">
      <Reveal>
      <div>
        <h2
          id="progression-heading"
          className="display-title text-[1.35rem] text-on-surface"
        >
          Long-term progression
        </h2>
        <p className="mt-0.5 text-xs text-muted">
          Fitness, load, and sport trends over the selected range.
        </p>
      </div>
      </Reveal>

      <Reveal>
      <section
        aria-labelledby="fitness-progression-heading"
        className="rounded-xl border border-outline bg-surface p-4 shadow-panel transition-[border-color] duration-200 hover:border-outline-strong sm:p-6"
      >
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            <h3
              id="fitness-progression-heading"
              className="display-title text-[1.15rem] text-on-surface"
            >
              Fitness progression
            </h3>
            <p className="mt-0.5 text-xs text-muted">
              {grainLabel} training load, fitness (CTL), and the {trendLabel}.
            </p>
          </div>
          {fitness.hasCtl && fitness.latestCtl !== null ? (
            <dl className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs text-muted">
              <div>
                <dt className="inline">Fitness </dt>
                <dd className="tnum inline font-semibold text-on-surface">
                  <AnimatedValue text={fitness.latestCtl.toFixed(1)} />
                </dd>
              </div>
              {fitness.ctlChange !== null ? (
                <div>
                  <dt className="inline">Range change </dt>
                  <dd className="tnum inline font-semibold text-on-surface">
                    <AnimatedValue text={formatSigned(fitness.ctlChange)} />
                  </dd>
                </div>
              ) : null}
            </dl>
          ) : null}
        </div>

        {!fitness.hasCtl && !fitness.hasLoad ? (
          <div className="mt-4">
            <EmptyPanel
              pose="run"
              icon={TrendingUp}
              title="No fitness progression in this range"
              body="Sync wellness and activities to intervals.icu to see long-term fitness here."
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
                  className="h-2.5 w-3 rounded-sm bg-[var(--chart-atl)] opacity-40"
                />
                Training load
              </li>
              <li className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="h-0.5 w-4 rounded-full bg-[var(--chart-ctl)]"
                />
                Fitness (CTL)
              </li>
              <li className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="h-0 w-4 border-t-2 border-dashed border-[var(--chart-tsb)]"
                />
                {trendLabel}
              </li>
            </ul>
            <div className="mt-2">
              <FitnessProgressionChart progression={fitness} />
              <p className="sr-only">{summarizeFitness(fitness)}</p>
            </div>
          </div>
        )}
      </section>
      </Reveal>

      <Reveal>
      <section
        aria-labelledby="sport-progression-heading"
        className="rounded-xl border border-outline bg-surface p-4 shadow-panel transition-[border-color] duration-200 hover:border-outline-strong sm:p-6"
      >
        <div className="min-w-0">
          <h3
            id="sport-progression-heading"
            className="display-title text-[1.15rem] text-on-surface"
          >
            Sport progression
          </h3>
          <p className="mt-0.5 text-xs text-muted">
            Volume and a sport-specific performance trend for each sport you
            train.
          </p>
        </div>

        {activitiesPending ? (
          <div
            aria-busy="true"
            aria-label="Loading sport progression"
            className="mt-4"
          >
            <span className="sr-only">Loading sport progression...</span>
            <Skeleton className="h-[300px] w-full" rounded="2xl" />
          </div>
        ) : activitiesError ? (
          <div className="mt-4">
            <SectionError
              title="Sport progression could not load"
              error={activitiesError}
              onRetry={onRetryActivities}
              isRetrying={isRetryingActivities}
            />
          </div>
        ) : !activeSport ? (
          <div className="mt-4">
            <EmptyPanel
              pose="run"
              icon={Activity}
              title="No sport progression in this range"
              body="Completed sessions in this range add up here."
            />
          </div>
        ) : (
          <div className="mt-4">
            <div
              role="group"
              aria-label="Sport"
              className="flex flex-wrap items-center gap-1.5"
            >
              {sports.map((item) => {
                const Icon = SPORT_ICONS[item.group];
                const active = item.group === activeSport.group;
                return (
                  <button
                    key={item.group}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedSport(item.group)}
                    className={cn(
                      "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-[background-color,border-color,color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                      active
                        ? SPORT_TONES[item.group].chipActive
                        : SPORT_TONES[item.group].chipIdle,
                    )}
                  >
                    <Icon
                      aria-hidden="true"
                      className="size-3.5 text-current"
                      strokeWidth={1.75}
                    />
                    {SPORT_GROUPS[item.group].label}
                  </button>
                );
              })}
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="min-w-0 rounded-xl bg-surface-container/45 px-3.5 py-3">
                <dt className="truncate text-[0.68rem] font-medium text-muted">
                  Sessions
                </dt>
                <dd className="tnum mt-1 text-base font-semibold text-on-surface">
                  <AnimatedValue text={String(activeSport.totalSessions)} />
                </dd>
              </div>
              <div className="min-w-0 rounded-xl bg-surface-container/45 px-3.5 py-3">
                <dt className="truncate text-[0.68rem] font-medium text-muted">
                  {activeSport.volumeKind === "distance" ? "Distance" : "Time"}
                </dt>
                <dd className="tnum mt-1 text-base font-semibold text-on-surface">
                  <AnimatedValue
                    text={formatSportVolume(
                      activeSport.volumeKind,
                      activeSport.totalVolume,
                      unitSystem,
                    )}
                  />
                </dd>
              </div>
              {activeSport.metric && activeSport.latestPerformance !== null ? (
                <div className="min-w-0 rounded-xl bg-surface-container/45 px-3.5 py-3">
                  <dt className="truncate text-[0.68rem] font-medium text-muted">
                    {performanceLabel(activeSport)}
                  </dt>
                  <dd className="tnum mt-1 text-base font-semibold text-on-surface">
                    <AnimatedValue
                      text={formatSportPerformance(
                        activeSport.metric,
                        activeSport.latestPerformance,
                        unitSystem,
                      )}
                    />
                  </dd>
                  {activeSport.bestPerformance !== null ? (
                    <dd className="tnum mt-0.5 truncate text-[0.68rem] text-muted">
                      Best{" "}
                      <AnimatedValue
                        text={formatSportPerformance(
                          activeSport.metric,
                          activeSport.bestPerformance,
                          unitSystem,
                        )}
                      />
                    </dd>
                  ) : null}
                </div>
              ) : null}
            </dl>

            <ul
              aria-label="Chart legend"
              className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted"
            >
              <li className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="h-2.5 w-3 rounded-sm opacity-75"
                  style={{
                    backgroundColor: SPORT_COLOR_VAR[activeSport.group],
                  }}
                />
                {activeSport.volumeKind === "distance" ? "Distance" : "Time"}
              </li>
              {activeSport.metric ? (
                <li className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="h-0.5 w-4 rounded-full bg-[var(--chart-ctl)]"
                  />
                  {activeSport.metricLabel}
                  {activeSport.metricBetter === "lower"
                    ? " (faster is higher)"
                    : ""}
                </li>
              ) : null}
            </ul>

            <div className="mt-2">
              <SportProgressionChart
                progression={activeSport}
                unitSystem={unitSystem}
              />
              <p className="sr-only">
                {summarizeSport(activeSport, unitSystem)}
              </p>
            </div>

            <p className="mt-2 text-xs text-muted">
              {activeSport.granularity === "week"
                ? "Weekly totals for this range."
                : "Monthly totals for longer ranges."}{" "}
              <Link
                href="/activities"
                className="font-medium text-secondary underline-offset-4 hover:underline"
              >
                Open activities
              </Link>
            </p>
          </div>
        )}
      </section>
      </Reveal>
    </section>
  );
}
