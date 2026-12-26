"use client";

import {
  CloudSun,
  Footprints,
  Gauge,
  HeartPulse,
  TrendingUp,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { DetailStatGroup } from "@/lib/activity-detail";

const GROUP_ICONS: Record<DetailStatGroup["id"], LucideIcon> = {
  overview: Gauge,
  heartRate: HeartPulse,
  power: Zap,
  form: Footprints,
  environment: CloudSun,
  load: TrendingUp,
};

// The header reads like a data sheet, so the first group gets a more
// specific name than "Overview".
const GROUP_TITLES: Partial<Record<DetailStatGroup["id"], string>> = {
  overview: "Time & distance",
};

/**
 * Every summary field of an activity, grouped in compact label / value
 * columns. Lives inside the activity header under "All fields".
 */
export function ActivityAllFields({
  groups,
  id,
}: {
  groups: readonly DetailStatGroup[];
  id: string;
}) {
  if (groups.length === 0) {
    return (
      <p id={id} className="text-sm text-muted">
        No other fields were recorded for this activity.
      </p>
    );
  }
  return (
    <div
      id={id}
      className="grid gap-x-10 gap-y-7 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4"
    >
      {groups.map((group) => {
        const Icon = GROUP_ICONS[group.id];
        const title = GROUP_TITLES[group.id] ?? group.title;
        return (
          <section
            key={group.id}
            aria-labelledby={`field-group-${group.id}`}
            className="min-w-0"
          >
            <h3
              id={`field-group-${group.id}`}
              className="flex items-center gap-2 text-sm font-semibold text-on-surface"
            >
              <Icon aria-hidden="true" className="size-4 shrink-0 text-muted" />
              {title}
            </h3>
            <dl className="mt-2.5 space-y-0.5">
              {group.items.map((item) => (
                <div
                  key={item.label}
                  className="flex min-w-0 items-baseline justify-between gap-4 py-1 text-[0.8125rem]"
                >
                  <dt className="min-w-0 truncate text-muted">{item.label}</dt>
                  <dd className="flex shrink-0 items-baseline gap-2 text-right">
                    <span className="tnum font-medium text-on-surface">
                      {item.value}
                    </span>
                    {item.hint ? (
                      <span className="hidden max-w-40 truncate text-xs text-muted sm:inline">
                        {item.hint}
                      </span>
                    ) : null}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        );
      })}
    </div>
  );
}
