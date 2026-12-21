import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { LimitedBadge } from "@/components/ui/limited-badge";
import { SportTile } from "@/components/ui/sport-mark";
import { getSecondaryMetric } from "@/lib/activities";
import { getActivityDateKey } from "@/lib/calendar";
import {
  formatActivityDate,
  getLocalTimeLabel,
} from "@/lib/calendar-format";
import type { ActivitySummary } from "@/lib/intervals/types";
import { getSportGroup, getSportLabel } from "@/lib/sports";
import {
  formatDistanceShort,
  formatDuration,
  type UnitSystem,
} from "@/lib/units";
import { cn } from "@/lib/utils";

export function ActivityRow({
  activity,
  unitSystem,
  todayKey,
  index = 0,
}: {
  activity: ActivitySummary;
  unitSystem: UnitSystem;
  todayKey: string;
  index?: number;
}) {
  const group = getSportGroup(activity.type);
  const limited = activity.limited;
  const day = getActivityDateKey(activity);
  const dateLabel = day
    ? formatActivityDate(day, todayKey)
    : "Date unavailable";
  const timeLabel = day ? getLocalTimeLabel(activity.startDateLocal) : null;
  const loadLabel =
    activity.trainingLoad !== null
      ? String(Math.round(activity.trainingLoad))
      : "—";
  const sportLabel = limited ? "Strava" : getSportLabel(activity.type);
  const meta = [sportLabel, dateLabel, timeLabel].filter(Boolean) as string[];
  const externalUrl = `https://intervals.icu/activities/${encodeURIComponent(
    activity.id,
  )}`;

  const metrics: { label: string; value: string }[] = [];
  if (!limited) {
    metrics.push({
      label: "Distance",
      value:
        activity.distanceMeters !== null
          ? formatDistanceShort(activity.distanceMeters, unitSystem)
          : "—",
    });
    metrics.push({
      label: "Time",
      value:
        activity.movingTimeSeconds !== null
          ? formatDuration(activity.movingTimeSeconds)
          : "—",
    });
    metrics.push({
      label: "Avg HR",
      value:
        activity.averageHeartRate !== null
          ? `${Math.round(activity.averageHeartRate)} bpm`
          : "—",
    });
    const secondary = getSecondaryMetric(activity, unitSystem);
    if (secondary) metrics.push(secondary);
  }

  return (
    <li
      style={{ animationDelay: `${Math.min(index, 8) * 28}ms` }}
      className="row-enter group relative flex items-start gap-3 px-4 py-4 transition-colors duration-150 hover:bg-surface-muted/60 sm:gap-4 sm:px-5"
    >
      <Link
        href={`/activities/${encodeURIComponent(activity.id)}`}
        aria-label={`View details for ${activity.name}`}
        className="absolute inset-0 z-10 rounded-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary"
      />
      <SportTile group={group} size="md" muted={limited} className="mt-0.5" />

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <p className="min-w-0 break-words text-[0.97rem] font-semibold leading-snug text-on-surface transition-colors duration-150 group-hover:text-primary">
                {activity.name}
              </p>
              {limited ? <LimitedBadge /> : null}
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted">
              {meta.map((part, index) => (
                <span
                  key={`${part}-${index}`}
                  className="inline-flex items-center gap-1.5"
                >
                  {index > 0 ? <span aria-hidden="true">·</span> : null}
                  <span className={index === 1 || index === 2 ? "tnum" : undefined}>
                    {part}
                  </span>
                </span>
              ))}
            </p>
          </div>

          <div className="relative z-20 flex shrink-0 flex-col items-end gap-1.5">
            <div className="text-right">
              <span className="block text-[0.7rem] font-medium text-muted">
                Load
              </span>
              <span className="tnum block text-base font-semibold leading-tight text-on-surface">
                {loadLabel}
              </span>
            </div>
            <a
              href={externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Open ${activity.name} in intervals.icu (opens in a new tab)`}
              title="Open in intervals.icu (new tab)"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-outline-strong bg-surface px-2 text-[0.7rem] font-semibold text-on-surface transition-colors duration-150 hover:border-primary hover:bg-surface-muted hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <ArrowUpRight aria-hidden="true" className="size-3.5" />
              <span className="hidden sm:inline">intervals.icu</span>
            </a>
          </div>
        </div>

        {limited ? (
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-dashed border-outline-strong px-3 py-2.5 text-xs leading-relaxed text-muted">
            <span>Strava limits shared details for this activity.</span>
            <a
              href={externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="relative z-20 inline-flex items-center gap-1 font-semibold text-secondary underline-offset-4 hover:underline"
            >
              Open in intervals.icu
              <ArrowUpRight aria-hidden="true" className="size-3.5" />
            </a>
          </div>
        ) : (
          <dl
            className={cn(
              "mt-3 grid gap-2 border-t border-outline/70 pt-3 sm:gap-3",
              metrics.length === 4
                ? "grid-cols-2 sm:grid-cols-4"
                : "grid-cols-3",
            )}
          >
            {metrics.map((metric) => (
              <div key={metric.label} className="min-w-0">
                <dt className="truncate text-[0.7rem] font-medium text-muted">
                  {metric.label}
                </dt>
                <dd className="tnum mt-0.5 truncate text-xs font-semibold text-on-surface sm:text-sm">
                  {metric.value}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </li>
  );
}
