import Link from "next/link";
import { X } from "lucide-react";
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
  onRemove,
  hasUnreadNote = false,
}: {
  activity: ActivitySummary;
  unitSystem: UnitSystem;
  todayKey: string;
  index?: number;
  onRemove?: () => void;
  /** Shows a "Coach note" pill when a coach left an unread note. */
  hasUnreadNote?: boolean;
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
        className="absolute inset-0 z-10 rounded-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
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
              {hasUnreadNote ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-primary-container px-2 py-0.5 text-[0.65rem] font-semibold leading-none text-on-primary-container">
                  <span
                    aria-hidden="true"
                    className="size-1.5 shrink-0 rounded-full bg-primary"
                  />
                  Coach note
                </span>
              ) : null}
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

          <div className="relative z-20 shrink-0 text-right">
            <span className="block text-[0.7rem] font-medium text-muted">
              Load
            </span>
            <span className="tnum block text-base font-semibold leading-tight text-on-surface">
              {loadLabel}
            </span>
            {onRemove ? (
              <button
                type="button"
                onClick={onRemove}
                aria-label={`Remove ${activity.name} from saved activities`}
                className="mt-1.5 inline-flex items-center gap-1 rounded-md px-1 text-[0.68rem] font-medium text-muted transition-colors hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <X aria-hidden="true" className="size-3.5" />
                Remove
              </button>
            ) : null}
          </div>
        </div>

        {limited ? (
          <div className="mt-3 rounded-xl border border-dashed border-outline-strong px-3 py-2.5 text-xs leading-relaxed text-muted">
            Strava limits shared details for this activity.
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
