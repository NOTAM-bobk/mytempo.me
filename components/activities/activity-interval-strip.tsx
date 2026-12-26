"use client";

import { getIntervalName } from "@/lib/activity-detail";
import type { ActivityInterval } from "@/lib/intervals/types";
import { formatDurationShort } from "@/lib/units";
import { cn } from "@/lib/utils";

const VISIBLE_INTERVALS = 8;

function intervalSeconds(interval: ActivityInterval): number | null {
  if (interval.movingTimeSeconds !== null) return interval.movingTimeSeconds;
  if (interval.elapsedTimeSeconds !== null) return interval.elapsedTimeSeconds;
  if (interval.startTimeSeconds !== null && interval.endTimeSeconds !== null) {
    return Math.max(0, interval.endTimeSeconds - interval.startTimeSeconds);
  }
  return null;
}

function formatIntervalTime(seconds: number | null): string | null {
  if (seconds === null) return null;
  const total = Math.round(seconds);
  if (total < 60) return `${total}s`;
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  if (minutes >= 60) return formatDurationShort(total);
  return secs > 0 ? `${minutes}m${String(secs).padStart(2, "0")}s` : `${minutes}m`;
}

/**
 * One quiet row of interval chips under the activity header: time and
 * average heart rate (or power). Selecting a chip highlights the interval.
 */
export function ActivityIntervalStrip({
  intervals,
  selectedIndex,
  onSelect,
  onShowAll,
}: {
  intervals: readonly ActivityInterval[];
  selectedIndex: number | null;
  onSelect: (index: number) => void;
  onShowAll: () => void;
}) {
  if (intervals.length === 0) return null;
  const visible = intervals.slice(0, VISIBLE_INTERVALS);
  const hidden = intervals.length - visible.length;

  return (
    <div
      role="group"
      aria-label="Intervals"
      className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none]"
    >
      {visible.map((interval, index) => {
        const time = formatIntervalTime(intervalSeconds(interval));
        const effort =
          interval.averageWatts !== null
            ? `${Math.round(interval.averageWatts)} W`
            : interval.averageHeartRate !== null
              ? `${Math.round(interval.averageHeartRate)} bpm`
              : null;
        const selected = selectedIndex === index;
        return (
          <button
            key={interval.id ?? index}
            type="button"
            onClick={() => onSelect(index)}
            aria-pressed={selected}
            title={getIntervalName(interval, index)}
            className={cn(
              "tnum inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[0.8125rem] transition-colors",
              selected
                ? "border-on-surface/25 bg-surface-container text-on-surface"
                : "border-outline text-on-surface hover:bg-surface-container",
            )}
          >
            <span className="font-medium">{time ?? `#${index + 1}`}</span>
            {effort ? (
              <span
                className={
                  interval.averageWatts !== null
                    ? "text-[var(--chart-power)]"
                    : "text-[var(--chart-hr)]"
                }
              >
                {effort}
              </span>
            ) : null}
          </button>
        );
      })}
      {hidden > 0 ? (
        <button
          type="button"
          onClick={onShowAll}
          className="inline-flex h-8 shrink-0 items-center rounded-full px-3 text-[0.8125rem] font-medium text-muted transition-colors hover:bg-surface-container hover:text-on-surface"
        >
          +{hidden} more
        </button>
      ) : null}
    </div>
  );
}
