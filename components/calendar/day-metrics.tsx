import {
  Activity,
  Flame,
  Footprints,
  HeartPulse,
  Moon,
  Mountain,
  type LucideIcon,
} from "lucide-react";
import {
  getDayMetricItems,
  type DayMetricId,
  type DayMetrics,
} from "@/lib/day-metrics";
import { cn } from "@/lib/utils";

const METRIC_ICONS: Record<DayMetricId, LucideIcon> = {
  restingHeartRate: HeartPulse,
  hrv: Activity,
  steps: Footprints,
  floors: Mountain,
  sleepSeconds: Moon,
  calories: Flame,
};

const METRIC_LEGEND: readonly { icon: LucideIcon; label: string }[] = [
  { icon: HeartPulse, label: "Resting HR" },
  { icon: Activity, label: "HRV" },
  { icon: Footprints, label: "Steps" },
  { icon: Mountain, label: "Floors" },
  { icon: Moon, label: "Sleep" },
  { icon: Flame, label: "Calories" },
];

/**
 * Daily vitals for a calendar day card. Shown as one quiet strip of icon and
 * value pairs so the workout blocks stay the main thing in each cell. The day
 * sheet keeps the full labelled ledger.
 */
export function DayMetricsCell({
  metrics,
  className,
}: {
  metrics: DayMetrics | null;
  className?: string;
}) {
  const items = getDayMetricItems(metrics);
  if (items.length === 0) return null;

  return (
    <div className={cn("min-w-0", className)}>
      <dl className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
        {items.map((item) => {
          const Icon = METRIC_ICONS[item.id];
          const label = `${item.name} ${item.spoken}`;
          return (
            <div
              key={item.id}
              className="inline-flex min-w-0 items-center gap-1"
              title={label}
            >
              <dt className="sr-only">{item.name}</dt>
              <Icon
                aria-hidden="true"
                className="size-3 shrink-0 text-faint"
                strokeWidth={1.75}
              />
              <dd className="tnum truncate text-[0.66rem] font-medium leading-none text-muted">
                <span aria-hidden="true">{item.short}</span>
                <span className="sr-only"> {item.spoken}</span>
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}

/** Icon key for narrow calendar cells. */
export function DayMetricsLegend({ className }: { className?: string }) {
  return (
    <ul
      aria-label="Day card icons"
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.68rem] leading-none text-muted",
        className,
      )}
    >
      {METRIC_LEGEND.map((item) => {
        const Icon = item.icon;
        return (
          <li key={item.label} className="inline-flex items-center gap-1">
            <Icon
              aria-hidden="true"
              className="size-3 shrink-0"
              strokeWidth={1.75}
            />
            {item.label}
          </li>
        );
      })}
    </ul>
  );
}

/** Inline vitals row for agenda days. */
export function DayMetricsInline({
  metrics,
  className,
}: {
  metrics: DayMetrics | null;
  className?: string;
}) {
  const items = getDayMetricItems(metrics);
  if (items.length === 0) return null;

  return (
    <dl
      className={cn(
        "flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[0.7rem] leading-none",
        className,
      )}
    >
      {items.map((item) => (
        <div
          key={item.id}
          className="inline-flex items-baseline gap-1 whitespace-nowrap"
        >
          <dt className="text-muted">{item.name}</dt>
          <dd className="tnum font-medium text-on-surface">{item.spoken}</dd>
        </div>
      ))}
    </dl>
  );
}
