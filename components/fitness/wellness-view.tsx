"use client";

import { WellnessTrendChart } from "@/components/fitness/wellness-trend-chart";
import { AnimatedValue } from "@/components/ui/animated-value";
import { Reveal } from "@/components/ui/reveal";
import { StatHelp } from "@/components/ui/stat-help";
import type { DateRange } from "@/lib/calendar";
import { formatDayShort } from "@/lib/calendar-format";
import { dateKeyToUtcMs, MIN_DATE_KEY } from "@/lib/date-keys";
import type { UnitSystem } from "@/lib/units";
import {
  formatWellnessValue,
  getWellnessMetric,
  type WellnessMetricId,
  type WellnessMetricSeries,
} from "@/lib/wellness";

/** Plain-language help for wellness metrics that are less common. */
const WELLNESS_HELP: Partial<Record<WellnessMetricId, string>> = {
  hrv: "Heart rate variability is the change in time between heartbeats. Higher values often mean good recovery. Compare it with your own normal range.",
  restingHeartRate:
    "Resting heart rate is your pulse when fully at rest, usually measured on waking. A rise of several beats can be a sign of tiredness or illness.",
  sleepScore:
    "Sleep score is intervals.icu's rating of your sleep quality. It uses how long and how restfully you slept.",
  readiness:
    "Readiness estimates how ready you are to train today. Wearables base it on sleep, HRV, and resting heart rate.",
};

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
  const latestValue = formatWellnessValue(
    series.id,
    series.latest.value,
    unitSystem,
  );
  const latest = series.id === "steps" ? `${latestValue} steps` : latestValue;
  const rolling =
    series.rolling !== null
      ? formatWellnessValue(series.id, series.rolling, unitSystem)
      : "not available";
  return `${definition.label} trend from ${from} to ${to}. Latest reading ${latest} on ${formatDayShort(
    series.latest.date,
    true,
  )}. 7-day average ${rolling}.`;
}

/**
 * Wellness block on the combined Fitness & wellness page: latest readings
 * plus a daily and 7-day rolling trend chart for each metric with data.
 */
export function WellnessSection({
  series,
  range,
  unitSystem,
}: {
  series: readonly WellnessMetricSeries[];
  range: DateRange;
  unitSystem: UnitSystem;
}) {
  const activeSeries = series.filter((item) => item.latest !== null);
  if (activeSeries.length === 0) return null;

  return (
    <section aria-labelledby="wellness-heading" className="space-y-3">
      <Reveal>
        <div>
          <h2
            id="wellness-heading"
            className="display-title text-[1.35rem] text-on-surface"
          >
            Wellness
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            Latest readings and daily trends from intervals.icu.
          </p>
        </div>
      </Reveal>

      <Reveal>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {activeSeries.map((item) => {
            const latest = item.latest;
            if (!latest || latest.value === null) return null;
            const rolling =
              item.rolling !== null
                ? formatWellnessValue(item.id, item.rolling, unitSystem)
                : "—";
            return (
              <div
                key={item.id}
                className="min-w-0 rounded-xl border border-outline bg-surface p-4 shadow-panel transition-colors duration-200 hover:bg-surface-muted/50"
              >
                <dt className="flex min-w-0 items-center gap-1.5 text-xs text-muted">
                  <span className="truncate">
                    {getWellnessMetric(item.id).label}
                  </span>
                  {WELLNESS_HELP[item.id] ? (
                    <StatHelp label={getWellnessMetric(item.id).label}>
                      {WELLNESS_HELP[item.id]}
                    </StatHelp>
                  ) : null}
                </dt>
                <dd className="display-number mt-1.5 break-words text-[1.5rem] leading-none text-on-surface">
                  <AnimatedValue
                    text={formatWellnessValue(item.id, latest.value, unitSystem)}
                  />
                </dd>
                <dd className="mt-1.5 text-xs text-muted">
                  {formatDayShort(latest.date)}
                </dd>
                <dd className="tnum mt-1.5 text-xs text-muted">
                  7-day avg{" "}
                  <span className="font-semibold text-on-surface">
                    <AnimatedValue text={rolling} />
                  </span>
                </dd>
              </div>
            );
          })}
        </dl>
      </Reveal>

      <div className="grid gap-4 lg:grid-cols-2">
        {activeSeries.map((item, index) => {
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
            <Reveal
              key={item.id}
              className="min-w-0"
              delay={(index % 2) * 0.06}
            >
            <section
              aria-labelledby={`wellness-trend-${item.id}`}
              className="rounded-xl border border-outline bg-surface p-4 shadow-panel transition-[border-color] duration-200 hover:border-outline-strong sm:p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                <div className="min-w-0">
                  <h3
                    id={`wellness-trend-${item.id}`}
                    className="display-title flex items-center gap-2 text-[1.25rem] text-on-surface"
                  >
                    {definition.label}
                    {WELLNESS_HELP[item.id] ? (
                      <StatHelp label={definition.label}>
                        {WELLNESS_HELP[item.id]}
                      </StatHelp>
                    ) : null}
                  </h3>
                </div>
                <div className="text-right">
                  <p className="tnum text-sm font-semibold text-on-surface">
                    <AnimatedValue
                      text={formatWellnessValue(
                        item.id,
                        latest.value,
                        unitSystem,
                      )}
                    />
                  </p>
                  <p className="tnum text-[0.68rem] text-muted">
                    7-day avg <AnimatedValue text={rolling} />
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
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}
