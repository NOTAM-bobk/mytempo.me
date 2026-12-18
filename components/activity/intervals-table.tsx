"use client";

import { formatDurationShort } from "@/lib/units";
import type { ActivityInterval } from "@/lib/intervals/types";
import { getSportGroup } from "@/lib/sports";
import {
  formatDistanceShort,
  formatDuration,
  formatPace,
  formatSpeed,
  formatSwimPace,
  type UnitSystem,
} from "@/lib/units";
import { cn } from "@/lib/utils";

function intervalTypeLabel(type: string | null): string | null {
  if (!type) return null;
  const normalized = type.trim().toLowerCase();
  if (!normalized) return null;
  if (normalized === "work") return "Work";
  if (normalized === "recovery") return "Recovery";
  if (normalized === "rest") return "Rest";
  return normalized
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function IntervalsTable({
  intervals,
  selectedId,
  onSelect,
  sportType,
  unitSystem,
}: {
  intervals: ActivityInterval[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  sportType: string | null;
  unitSystem: UnitSystem;
}) {
  if (intervals.length === 0) return null;

  const group = getSportGroup(sportType);
  const hasDistance = intervals.some((item) => item.distanceMeters !== null);
  const hasPower = intervals.some((item) => item.averageWatts !== null);
  const hasPace = intervals.some((item) => item.averageSpeedMps !== null);
  const hasHeartRate = intervals.some(
    (item) => item.averageHeartRate !== null,
  );

  const prefersPace = group === "run" || group === "walk" || group === "swim";
  const metric: "pace" | "speed" | "power" | null = prefersPace
    ? hasPace
      ? "pace"
      : hasPower
        ? "power"
        : null
    : hasPower
      ? "power"
      : hasPace
        ? "speed"
        : null;
  const metricHeading =
    metric === "power" ? "Power" : metric === "pace" ? "Pace" : "Speed";

  function toggle(id: string) {
    onSelect(selectedId === id ? null : id);
  }

  function formatMetric(interval: ActivityInterval): string {
    if (metric === "power" && interval.averageWatts !== null) {
      return `${Math.round(interval.averageWatts)} W`;
    }
    if (metric === "pace" && interval.averageSpeedMps !== null) {
      return group === "swim"
        ? formatSwimPace(100 / interval.averageSpeedMps, unitSystem)
        : formatPace(1000 / interval.averageSpeedMps, unitSystem);
    }
    if (metric === "speed" && interval.averageSpeedMps !== null) {
      return formatSpeed(interval.averageSpeedMps, unitSystem);
    }
    return "—";
  }

  return (
    <section
      aria-labelledby="activity-intervals-heading"
      className="rounded-[2rem] border border-outline bg-surface p-4 shadow-lift sm:p-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2
          id="activity-intervals-heading"
          className="text-base font-semibold text-on-surface"
        >
          Intervals &amp; laps
        </h2>
        <p className="text-xs text-muted">
          Select a row to highlight it on the charts and map.
        </p>
      </div>

      <div className="mt-4 -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <table className="w-full min-w-[28rem] border-collapse text-left text-sm">
          <caption className="sr-only">
            Intervals and laps. Each row shows duration, distance,{" "}
            {metricHeading.toLowerCase()} and average heart rate. Select a
            row to highlight it on the charts and map.
          </caption>
          <thead>
            <tr className="border-b border-outline text-[0.62rem] font-semibold uppercase tracking-[0.1em] text-muted">
              <th scope="col" className="py-2 pr-3 font-semibold">
                Interval
              </th>
              <th scope="col" className="py-2 pl-2 text-right font-semibold">
                Time
              </th>
              {hasDistance ? (
                <th scope="col" className="py-2 pl-2 text-right font-semibold">
                  Distance
                </th>
              ) : null}
              {metric ? (
                <th scope="col" className="py-2 pl-2 text-right font-semibold">
                  {metricHeading}
                </th>
              ) : null}
              {hasHeartRate ? (
                <th scope="col" className="py-2 pl-2 text-right font-semibold">
                  HR
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody className="divide-y divide-outline">
            {intervals.map((interval, index) => {
              const selected = selectedId === interval.id;
              const seconds =
                interval.movingTimeSeconds ?? interval.elapsedTimeSeconds;
              const typeLabel = intervalTypeLabel(interval.type);
              return (
                <tr
                  key={interval.id}
                  aria-selected={selected}
                  onClick={() => toggle(interval.id)}
                  className={cn(
                    "cursor-pointer transition-colors duration-150 hover:bg-surface-container/50",
                    selected && "bg-primary-container/45 hover:bg-primary-container/60",
                  )}
                >
                  <th scope="row" className="py-2.5 pr-3 font-medium">
                    <button
                      type="button"
                      aria-pressed={selected}
                      onClick={(event) => {
                        event.stopPropagation();
                        toggle(interval.id);
                      }}
                      className="flex items-center gap-2 rounded-md text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "grid size-6 shrink-0 place-items-center rounded-full text-[0.65rem] font-semibold",
                          selected
                            ? "bg-primary text-on-primary"
                            : "bg-surface-container text-muted",
                        )}
                      >
                        {index + 1}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-on-surface">
                          {interval.label ?? (typeLabel ? `Interval ${index + 1}` : `Lap ${index + 1}`)}
                        </span>
                        {typeLabel ? (
                          <span className="mt-0.5 block text-[0.62rem] font-medium uppercase tracking-[0.08em] text-muted">
                            {typeLabel}
                          </span>
                        ) : null}
                      </span>
                    </button>
                  </th>
                  <td className="tnum whitespace-nowrap py-2.5 pl-2 text-right font-semibold text-on-surface">
                    {seconds !== null ? formatDuration(seconds) : "—"}
                  </td>
                  {hasDistance ? (
                    <td className="tnum whitespace-nowrap py-2.5 pl-2 text-right text-muted">
                      {interval.distanceMeters !== null
                        ? formatDistanceShort(interval.distanceMeters, unitSystem)
                        : "—"}
                    </td>
                  ) : null}
                  {metric ? (
                    <td className="tnum whitespace-nowrap py-2.5 pl-2 text-right font-semibold text-on-surface">
                      {formatMetric(interval)}
                    </td>
                  ) : null}
                  {hasHeartRate ? (
                    <td className="tnum whitespace-nowrap py-2.5 pl-2 text-right text-muted">
                      {interval.averageHeartRate !== null
                        ? `${Math.round(interval.averageHeartRate)} bpm`
                        : "—"}
                    </td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[0.68rem] text-muted">
          {intervals.length} {intervals.length === 1 ? "interval" : "intervals"}
          {selectedId
            ? ` · ${formatDurationShort(
                intervals.find((item) => item.id === selectedId)
                  ?.movingTimeSeconds ?? null,
              )} selected`
            : ""}
        </p>
        {selectedId ? (
          <button
            type="button"
            onClick={() => onSelect(null)}
            className="rounded-md text-xs font-semibold text-secondary underline-offset-4 hover:underline"
          >
            Clear selection
          </button>
        ) : null}
      </div>
    </section>
  );
}
