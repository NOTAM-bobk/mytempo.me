"use client";

import { cn } from "@/lib/utils";
import {
  formatIntervalType,
  formatStreamSpeed,
  getIntervalName,
} from "@/lib/activity-detail";
import type { ActivityInterval } from "@/lib/intervals/types";
import type { SportGroupId } from "@/lib/sports";
import {
  formatDistanceShort,
  formatDuration,
  type UnitSystem,
} from "@/lib/units";

function intervalDuration(interval: ActivityInterval): number | null {
  if (interval.movingTimeSeconds !== null) return interval.movingTimeSeconds;
  if (interval.elapsedTimeSeconds !== null) return interval.elapsedTimeSeconds;
  if (
    interval.startTimeSeconds !== null &&
    interval.endTimeSeconds !== null
  ) {
    return Math.max(0, interval.endTimeSeconds - interval.startTimeSeconds);
  }
  return null;
}

export function ActivityIntervals({
  intervals,
  selectedIndex,
  onSelect,
  unitSystem,
  group,
}: {
  intervals: readonly ActivityInterval[];
  selectedIndex: number | null;
  onSelect: (index: number) => void;
  unitSystem: UnitSystem;
  group: SportGroupId;
}) {
  if (intervals.length === 0) return null;

  const hasDuration = intervals.some(
    (interval) => intervalDuration(interval) !== null,
  );
  const hasDistance = intervals.some(
    (interval) => interval.distanceMeters !== null,
  );
  const hasSpeed = intervals.some(
    (interval) => interval.averageSpeedMps !== null,
  );
  const hasPower = intervals.some(
    (interval) => interval.averageWatts !== null,
  );
  const hasHeartRate = intervals.some(
    (interval) => interval.averageHeartRate !== null,
  );
  const speedLabel =
    group === "run" || group === "walk" || group === "swim" ? "Pace" : "Speed";

  return (
    <div className="overflow-x-auto rounded-2xl border border-outline">
      <table className="w-full min-w-[600px] border-collapse text-left text-sm">
        <caption className="sr-only">
          Intervals and laps. Select a row to highlight it on the charts and
          map.
        </caption>
        <thead>
          <tr className="bg-surface-container/60 text-[0.65rem] font-semibold uppercase tracking-[0.1em] text-muted">
            <th scope="col" className="w-14 px-4 py-3">
              #
            </th>
            <th scope="col" className="px-3 py-3">
              Interval
            </th>
            {hasDuration ? (
              <th scope="col" className="px-3 py-3 text-right">
                Time
              </th>
            ) : null}
            {hasDistance ? (
              <th scope="col" className="px-3 py-3 text-right">
                Distance
              </th>
            ) : null}
            {hasSpeed ? (
              <th scope="col" className="px-3 py-3 text-right">
                {speedLabel}
              </th>
            ) : null}
            {hasPower ? (
              <th scope="col" className="px-3 py-3 text-right">
                Power
              </th>
            ) : null}
            {hasHeartRate ? (
              <th scope="col" className="px-3 py-3 pr-4 text-right">
                HR
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {intervals.map((interval, index) => {
            const selected = selectedIndex === index;
            const name = getIntervalName(interval, index);
            const typeLabel = formatIntervalType(interval.type);
            const showType = Boolean(typeLabel && typeLabel !== name);
            const duration = intervalDuration(interval);
            const speed = formatStreamSpeed(
              interval.averageSpeedMps,
              group,
              unitSystem,
            );
            return (
              <tr
                key={interval.id ?? `interval-${index}`}
                onClick={() => onSelect(index)}
                className={cn(
                  "border-t border-outline transition-colors",
                  selected
                    ? "bg-primary-container/45"
                    : "cursor-pointer hover:bg-surface-container/45",
                )}
              >
                <th scope="row" className="px-4 py-3 align-middle">
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      onSelect(index);
                    }}
                    aria-pressed={selected}
                    aria-label={`${selected ? "Clear highlight for" : "Highlight"} interval ${index + 1}: ${name}`}
                    className={cn(
                      "tnum grid size-7 place-items-center rounded-full border text-xs font-semibold transition-colors",
                      selected
                        ? "border-transparent bg-primary text-on-primary"
                        : "border-outline text-muted hover:border-outline-strong hover:text-on-surface",
                    )}
                  >
                    {index + 1}
                  </button>
                </th>
                <td className="px-3 py-3 align-middle">
                  <span className="block font-semibold leading-snug text-on-surface">
                    {name}
                  </span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.68rem] text-muted">
                    {showType ? <span>{typeLabel}</span> : null}
                    {selected ? (
                      <span className="font-semibold text-primary">
                        Highlighted
                      </span>
                    ) : null}
                  </span>
                </td>
                {hasDuration ? (
                  <td className="tnum px-3 py-3 text-right align-middle font-medium text-on-surface">
                    {duration !== null ? formatDuration(duration) : "—"}
                  </td>
                ) : null}
                {hasDistance ? (
                  <td className="tnum px-3 py-3 text-right align-middle font-medium text-on-surface">
                    {interval.distanceMeters !== null
                      ? formatDistanceShort(interval.distanceMeters, unitSystem)
                      : "—"}
                  </td>
                ) : null}
                {hasSpeed ? (
                  <td className="tnum px-3 py-3 text-right align-middle font-medium text-on-surface">
                    {speed ?? "—"}
                  </td>
                ) : null}
                {hasPower ? (
                  <td className="tnum px-3 py-3 text-right align-middle font-medium text-on-surface">
                    {interval.averageWatts !== null
                      ? `${Math.round(interval.averageWatts)} W`
                      : "—"}
                  </td>
                ) : null}
                {hasHeartRate ? (
                  <td className="tnum px-3 py-3 pr-4 text-right align-middle font-medium text-on-surface">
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
  );
}
