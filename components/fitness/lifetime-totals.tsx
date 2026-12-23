"use client";

import {
  Clock,
  Footprints,
  Flame,
  Mountain,
  Moon,
  Route,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import { EmptyPanel } from "@/components/fitness/empty-panel";
import { SectionError } from "@/components/fitness/section-error";
import { AnimatedValue } from "@/components/ui/animated-value";
import { Reveal } from "@/components/ui/reveal";
import { Skeleton } from "@/components/ui/skeleton";
import { StatHelp } from "@/components/ui/stat-help";
import { formatDayShort, formatMonthYear } from "@/lib/calendar-format";
import {
  formatLifetimeCount,
  formatLifetimeDistance,
  formatLifetimeDuration,
  formatLifetimeElevation,
  type LifetimeTotals as LifetimeTotalsData,
} from "@/lib/lifetime";
import type { UnitSystem } from "@/lib/units";

type LifetimeTile = {
  id: string;
  label: string;
  value: string;
  hint: string;
  icon: LucideIcon;
  help?: string;
};

function buildTiles(
  totals: LifetimeTotalsData,
  unitSystem: UnitSystem,
): LifetimeTile[] {
  const tiles: LifetimeTile[] = [];

  if (totals.activityCount > 0) {
    tiles.push({
      id: "distance",
      label: "Distance",
      value: formatLifetimeDistance(totals.distanceMeters, unitSystem),
      hint: totals.firstActivityDate
        ? `Since ${formatMonthYear(totals.firstActivityDate)}`
        : "All recorded sessions",
      icon: Route,
    });

    const bestWeek = totals.biggestWeek
      ? totals.biggestWeek.distanceMeters > 0
        ? formatLifetimeDistance(totals.biggestWeek.distanceMeters, unitSystem)
        : formatLifetimeDuration(totals.biggestWeek.movingTimeSeconds)
      : null;
    tiles.push({
      id: "time",
      label: "Moving time",
      value: formatLifetimeDuration(totals.movingTimeSeconds),
      hint: bestWeek ? `Biggest week: ${bestWeek}` : "Total session time",
      icon: Clock,
    });

    tiles.push({
      id: "elevation",
      label: "Elevation gain",
      value: formatLifetimeElevation(totals.elevationGainMeters, unitSystem),
      hint: "Total climb",
      icon: Mountain,
    });
  }

  if (totals.steps !== null) {
    tiles.push({
      id: "steps",
      label: "Steps",
      value: formatLifetimeCount(totals.steps),
      hint: `${formatLifetimeCount(totals.stepDays)} ${
        totals.stepDays === 1 ? "day" : "days"
      } tracked`,
      icon: Footprints,
    });
  }

  if (totals.activityCount > 0) {
    tiles.push({
      id: "activities",
      label: "Activities",
      value: formatLifetimeCount(totals.activityCount),
      hint: totals.firstActivityDate
        ? `First: ${formatDayShort(totals.firstActivityDate, true)}`
        : "Completed sessions",
      icon: Trophy,
    });
  }

  if (totals.sleepSeconds !== null) {
    tiles.push({
      id: "sleep",
      label: "Sleep tracked",
      value: formatLifetimeDuration(totals.sleepSeconds),
      hint: `${formatLifetimeCount(totals.sleepDays)} ${
        totals.sleepDays === 1 ? "night" : "nights"
      }`,
      icon: Moon,
    });
  }

  if (totals.activityCount > 0) {
    tiles.push({
      id: "load",
      label: "Training load",
      value: formatLifetimeCount(totals.trainingLoad),
      hint: "Sum of session load",
      icon: Flame,
      help: "Training load adds up the load score of every session from intervals.icu. Higher load means more training stress.",
    });
  }

  if (totals.longestDistance) {
    tiles.push({
      id: "longest",
      label: "Longest session",
      value: formatLifetimeDistance(
        totals.longestDistance.distanceMeters ?? 0,
        unitSystem,
      ),
      hint: `${totals.longestDistance.name} · ${formatDayShort(
        totals.longestDistance.date,
        true,
      )}`,
      icon: Trophy,
    });
  }

  return tiles;
}

/**
 * All-time totals for the athlete: mileage, moving time, steps, elevation,
 * activities, sleep, load, and the longest session on record.
 */
export function LifetimeTotals({
  totals,
  pending,
  error,
  onRetry,
  isRetrying,
  unitSystem,
}: {
  totals: LifetimeTotalsData | null;
  pending: boolean;
  error: Error | null;
  onRetry: () => void;
  isRetrying: boolean;
  unitSystem: UnitSystem;
}) {
  const tiles = totals ? buildTiles(totals, unitSystem) : [];
  const hasTiles = tiles.length > 0;

  return (
    <Reveal>
    <section
      aria-labelledby="lifetime-heading"
      className="rounded-xl border border-outline bg-surface p-4 shadow-panel transition-[border-color] duration-200 hover:border-outline-strong sm:p-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2
            id="lifetime-heading"
            className="display-title text-[1.35rem] text-on-surface"
          >
            Lifetime totals
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            Every session and wellness day on record, all time.
          </p>
        </div>
      </div>

      {error && !pending ? (
        <div className="mt-4">
          <SectionError
            title="Lifetime totals could not load"
            error={error}
            onRetry={onRetry}
            isRetrying={isRetrying}
          />
        </div>
      ) : pending && !hasTiles ? (
        <div
          aria-busy="true"
          aria-label="Loading lifetime totals"
          className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4"
        >
          <span className="sr-only">Loading lifetime totals...</span>
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-[6.25rem]" rounded="2xl" />
          ))}
        </div>
      ) : !totals || !hasTiles ? (
        <div className="mt-4">
          <EmptyPanel
            pose="cheer"
            icon={Trophy}
            title="No lifetime totals yet"
            body="Finished activities and wellness records will add up here."
          />
        </div>
      ) : (
        <>
          <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {tiles.map((tile) => {
              const Icon = tile.icon;
              return (
                <div
                  key={tile.id}
                  className="min-w-0 rounded-xl border border-outline bg-surface-muted/35 p-3.5 transition-colors duration-200 hover:bg-surface-muted/60"
                >
                  <dt className="flex items-center gap-1.5 text-[0.7rem] font-medium text-muted">
                    <Icon
                      aria-hidden="true"
                      className="size-3.5 shrink-0"
                      strokeWidth={1.75}
                    />
                    <span className="truncate">{tile.label}</span>
                    {tile.help ? (
                      <StatHelp label={tile.label}>{tile.help}</StatHelp>
                    ) : null}
                  </dt>
                  <dd className="display-number mt-2 break-words text-[clamp(1.05rem,4.2vw,1.5rem)] leading-none text-on-surface">
                    <AnimatedValue text={tile.value} />
                  </dd>
                  <dd className="mt-1.5 truncate text-[0.7rem] text-muted">
                    {tile.hint}
                  </dd>
                </div>
              );
            })}
          </dl>
          <p className="mt-3 text-xs leading-relaxed text-muted">
            All-time totals skip limited Strava entries.
            {totals.steps !== null
              ? " Steps come from your intervals.icu wellness records."
              : ""}
          </p>
        </>
      )}
    </section>
    </Reveal>
  );
}
