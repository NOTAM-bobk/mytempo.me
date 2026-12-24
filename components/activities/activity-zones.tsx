"use client";

import { useMemo } from "react";
import { usePreferences } from "@/components/providers/preferences-provider";
import {
  formatZoneRange,
  getZoneSetTitle,
} from "@/lib/activity-detail";
import { formatHrZoneRange, getSportHrZoneSettings, HR_ZONE_COUNT } from "@/lib/hr-zones";
import type {
  ActivityStreams,
  ActivityZoneBucket,
  ActivityZoneSet,
} from "@/lib/intervals/types";
import { buildPaceDistribution } from "@/lib/pace-distribution";
import type { SportGroupId } from "@/lib/sports";
import {
  formatDuration,
  formatDurationShort,
  METERS_PER_MILE,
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

function hasZoneTime(set: ActivityZoneSet): boolean {
  return (
    set.totalSeconds > 0 &&
    set.buckets.length > 0 &&
    set.buckets.some((bucket) => bucket.seconds > 0)
  );
}

function formatSpeedRange(
  bucket: ActivityZoneBucket,
  unitSystem: UnitSystem,
): string | null {
  const convert = (speed: number) =>
    unitSystem === "imperial"
      ? (speed * 3.6 * 1_000) / METERS_PER_MILE
      : speed * 3.6;
  const unit = unitSystem === "imperial" ? "mph" : "km/h";
  if (bucket.lower !== null && bucket.upper !== null) {
    return `${Math.round(convert(bucket.lower))}–${Math.round(convert(bucket.upper))} ${unit}`;
  }
  if (bucket.upper !== null) return `< ${Math.round(convert(bucket.upper))} ${unit}`;
  if (bucket.lower !== null) return `> ${Math.round(convert(bucket.lower))} ${unit}`;
  return null;
}

/** One zone card: total time bar, then one row per zone with its time. */
function ZoneSetCard({
  set,
  title,
  unitSystem,
  group,
  customHrUpper = null,
  speedRanges = false,
}: {
  set: ActivityZoneSet;
  title: string;
  unitSystem: UnitSystem;
  group: SportGroupId;
  customHrUpper?: readonly number[] | null;
  /** Format pace-kind bounds as km/h or mph instead of min/km. */
  speedRanges?: boolean;
}) {
  const total = set.totalSeconds;
  const visible = set.buckets.filter((bucket) => bucket.seconds > 0);
  const segments = visible.map((bucket, index) => {
    const percent = total > 0 ? (bucket.seconds / total) * 100 : 0;
    const offset = visible
      .slice(0, index)
      .reduce((sum, previous) => sum + (previous.seconds / total) * 100, 0);
    return { zone: bucket.zone, percent, offset };
  });

  return (
    <section
      aria-label={speedRanges ? "Time in speed" : `${title} zones`}
      className="rounded-2xl border border-outline bg-surface-muted/50 p-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="text-sm font-semibold text-on-surface">{title}</h3>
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
          {segments.map((segment) => (
            <rect
              key={segment.zone}
              x={segment.offset}
              y="0"
              width={segment.percent}
              height="10"
              className={ZONE_FILL[zoneIndex(segment.zone)]}
            />
          ))}
        </svg>
      </div>

      <ul className="mt-4 space-y-3">
        {set.buckets.map((bucket) => {
          const index = zoneIndex(bucket.zone);
          const percent = total > 0 ? (bucket.seconds / total) * 100 : 0;
          const range =
            set.kind === "heartRate" &&
            customHrUpper !== null &&
            bucket.zone >= 1 &&
            bucket.zone <= HR_ZONE_COUNT
              ? formatHrZoneRange(bucket.zone, customHrUpper)
              : speedRanges
                ? formatSpeedRange(bucket, unitSystem)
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
}

/**
 * Zone cards for a set of zone summaries (heart rate, power, pace). Used by
 * the Fitness page time in zones chart.
 */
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
  const sets = zoneSets.filter(hasZoneTime);
  if (sets.length === 0) return null;

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {sets.map((set) => (
        <ZoneSetCard
          key={`${set.kind}-${set.paceUnit ?? "default"}`}
          set={set}
          title={getZoneSetTitle(set)}
          unitSystem={unitSystem}
          group={group}
          customHrUpper={customHrUpper}
        />
      ))}
    </div>
  );
}

/**
 * Activity detail charts: Time in zones (heart rate, power) on the left and
 * Time in pace on the right. Pace comes from the activity's pace zone times,
 * or from the speed stream when the activity has no pace zones.
 */
export function ActivityZonesPace({
  zoneSets,
  streams,
  unitSystem,
  group,
}: {
  zoneSets: readonly ActivityZoneSet[];
  streams: ActivityStreams | null;
  unitSystem: UnitSystem;
  group: SportGroupId;
}) {
  const { preferences } = usePreferences();
  const customHrUpper =
    getSportHrZoneSettings(preferences, group)?.upper ?? null;
  const active = zoneSets.filter(hasZoneTime);
  const zoneCards = active.filter((set) => set.kind !== "pace");
  const paceSets = active.filter((set) => set.kind === "pace");
  const hasPaceZones = paceSets.length > 0;
  const derivedPace = useMemo(
    () =>
      hasPaceZones ? null : buildPaceDistribution(streams, group, unitSystem),
    [hasPaceZones, streams, group, unitSystem],
  );

  const paceSport =
    group === "run" || group === "swim" || group === "walk";
  const paceCards: Array<{
    key: string;
    set: ActivityZoneSet;
    title: string;
    speedRanges: boolean;
  }> = [];
  if (hasPaceZones) {
    for (const set of paceSets) {
      paceCards.push({
        key: `zone-${set.paceUnit ?? "default"}-${set.basis ?? "default"}`,
        set,
        title: getZoneSetTitle(set),
        speedRanges: false,
      });
    }
  } else if (derivedPace) {
    paceCards.push({
      key: "stream-pace",
      set: derivedPace,
      title: paceSport ? getZoneSetTitle(derivedPace) : "Speed",
      speedRanges: !paceSport,
    });
  }

  if (zoneCards.length === 0 && paceCards.length === 0) return null;
  const twoColumns = zoneCards.length > 0 && paceCards.length > 0;
  const paceHeading = hasPaceZones || paceSport ? "Time in pace" : "Time in speed";

  return (
    <div
      className={cn("grid gap-4 sm:gap-6", twoColumns && "lg:grid-cols-2")}
    >
      {zoneCards.length > 0 ? (
        <section
          aria-labelledby="zones-heading"
          className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
        >
          <h2
            id="zones-heading"
            className="display-title mb-4 text-[1.35rem] text-on-surface"
          >
            Time in zones
          </h2>
          <div className="grid gap-4">
            {zoneCards.map((set) => (
              <ZoneSetCard
                key={`${set.kind}-${set.paceUnit ?? "default"}`}
                set={set}
                title={getZoneSetTitle(set)}
                unitSystem={unitSystem}
                group={group}
                customHrUpper={customHrUpper}
              />
            ))}
          </div>
        </section>
      ) : null}

      {paceCards.length > 0 ? (
        <section
          aria-labelledby="pace-heading"
          className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
        >
          <h2
            id="pace-heading"
            className="display-title mb-4 text-[1.35rem] text-on-surface"
          >
            {paceHeading}
          </h2>
          <div className="grid gap-4">
            {paceCards.map((card) => (
              <ZoneSetCard
                key={card.key}
                set={card.set}
                title={card.title}
                unitSystem={unitSystem}
                group={group}
                speedRanges={card.speedRanges}
              />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
