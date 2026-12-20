"use client";

import { usePreferences } from "@/components/providers/preferences-provider";
import {
  formatZoneRange,
  getZoneSetTitle,
} from "@/lib/activity-detail";
import { formatHrZoneRange, getSportHrZoneSettings, HR_ZONE_COUNT } from "@/lib/hr-zones";
import type { ActivityZoneSet } from "@/lib/intervals/types";
import type { SportGroupId } from "@/lib/sports";
import {
  formatDuration,
  formatDurationShort,
  type UnitSystem,
} from "@/lib/units";
import { cn } from "@/lib/utils";

const ZONE_BG = [
  "zone-bg-1",
  "zone-bg-2",
  "zone-bg-3",
  "zone-bg-4",
  "zone-bg-5",
  "zone-bg-6",
  "zone-bg-7",
] as const;

const ZONE_FILL = [
  "zone-fill-1",
  "zone-fill-2",
  "zone-fill-3",
  "zone-fill-4",
  "zone-fill-5",
  "zone-fill-6",
  "zone-fill-7",
] as const;

function zoneIndex(zone: number): number {
  return Math.max(0, Math.min(6, Math.round(zone) - 1));
}

export function ActivityZones({
  zoneSets,
  unitSystem,
  group,
}: {
  zoneSets: readonly ActivityZoneSet[];
  unitSystem: UnitSystem;
  group: SportGroupId;
}) {
  const { preferences } = usePreferences();
  const customHrUpper =
    getSportHrZoneSettings(preferences, group)?.upper ?? null;
  const sets = zoneSets.filter(
    (set) =>
      set.totalSeconds > 0 &&
      set.buckets.length > 0 &&
      set.buckets.some((bucket) => bucket.seconds > 0),
  );
  if (sets.length === 0) return null;

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {sets.map((set) => {
        const title = getZoneSetTitle(set);
        const total = set.totalSeconds;
        const segments = set.buckets
          .filter((bucket) => bucket.seconds > 0)
          .map((bucket) => ({
            zone: bucket.zone,
            percent: (bucket.seconds / total) * 100,
          }));
        let offset = 0;

        return (
          <section
            key={`${set.kind}-${set.paceUnit ?? "default"}`}
            aria-label={`${title} zones`}
            className="rounded-2xl border border-outline bg-surface-muted/50 p-4"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h3 className="text-sm font-semibold text-on-surface">
                {title}
              </h3>
              <p className="tnum text-xs text-muted">
                Total{" "}
                <span className="font-semibold text-on-surface">
                  {formatDuration(total)}
                </span>
              </p>
            </div>

            <div
              aria-hidden="true"
              className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-surface-container"
            >
              <svg
                viewBox="0 0 100 10"
                preserveAspectRatio="none"
                className="block h-full w-full"
              >
                {segments.map((segment) => {
                  const x = offset;
                  offset += segment.percent;
                  return (
                    <rect
                      key={segment.zone}
                      x={x}
                      y="0"
                      width={segment.percent}
                      height="10"
                      className={ZONE_FILL[zoneIndex(segment.zone)]}
                    />
                  );
                })}
              </svg>
            </div>

            <ul className="mt-4 space-y-3">
              {set.buckets.map((bucket) => {
                const index = zoneIndex(bucket.zone);
                const percent =
                  total > 0 ? (bucket.seconds / total) * 100 : 0;
                const range =
                  set.kind === "heartRate" &&
                  customHrUpper !== null &&
                  bucket.zone >= 1 &&
                  bucket.zone <= HR_ZONE_COUNT
                    ? formatHrZoneRange(bucket.zone, customHrUpper)
                    : formatZoneRange(set, bucket, unitSystem, group);
                return (
                  <li
                    key={bucket.zone}
                    className={cn(
                      "grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-3",
                      bucket.seconds === 0 && "opacity-55",
                    )}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className={cn(
                          "size-2.5 shrink-0 rounded-full",
                          ZONE_BG[index],
                        )}
                      />
                      <span className="tnum text-xs font-semibold text-on-surface">
                        Z{bucket.zone}
                      </span>
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-xs text-muted">
                        {range ?? `Zone ${bucket.zone}`}
                      </span>
                      <span
                        aria-hidden="true"
                        className="mt-1.5 block h-2 w-full overflow-hidden rounded-full bg-surface-container"
                      >
                        <svg
                          viewBox="0 0 100 8"
                          preserveAspectRatio="none"
                          className="block h-full w-full"
                        >
                          <rect
                            x="0"
                            y="0"
                            width={Math.max(0, Math.min(100, percent))}
                            height="8"
                            className={ZONE_FILL[index]}
                          />
                        </svg>
                      </span>
                    </span>
                    <span className="text-right">
                      <span className="tnum block text-xs font-semibold text-on-surface">
                        {formatDurationShort(bucket.seconds)}
                      </span>
                      <span className="tnum block text-[0.68rem] text-muted">
                        {Math.round(percent)}%
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
