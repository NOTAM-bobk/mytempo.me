"use client";

import { Zap } from "lucide-react";
import {
  getSplitUnitMeters,
  type ActivitySplit,
} from "@/lib/activity-analysis";
import { formatPace, type UnitSystem } from "@/lib/units";
import { cn } from "@/lib/utils";

const numberFormat = new Intl.NumberFormat("en-US");
const FEET_PER_METER = 3.280_839_895;

function formatElevationDelta(
  delta: number | null,
  unitSystem: UnitSystem,
): string {
  if (delta === null) return "—";
  const unit = unitSystem === "imperial" ? "ft" : "m";
  const converted = unitSystem === "imperial" ? delta * FEET_PER_METER : delta;
  const rounded = Math.round(converted);
  if (rounded === 0) return `0 ${unit}`;
  return `${rounded > 0 ? "+" : "−"}${numberFormat.format(Math.abs(rounded))} ${unit}`;
}

export function ActivitySplits({
  splits,
  unitSystem,
}: {
  splits: readonly ActivitySplit[];
  unitSystem: UnitSystem;
}) {
  if (splits.length === 0) return null;

  const unit = unitSystem === "imperial" ? "mi" : "km";
  const unitMeters = getSplitUnitMeters(unitSystem);
  const hasHeartRate = splits.some(
    (split) => split.averageHeartRate !== null,
  );
  const hasElevation = splits.some(
    (split) => split.elevationDeltaMeters !== null,
  );

  return (
    <div className="max-h-[30rem] overflow-auto rounded-2xl border border-outline">
      <table className="w-full min-w-[520px] border-collapse text-left text-sm">
        <caption className="sr-only">
          Splits per {unitSystem === "imperial" ? "mile" : "kilometre"}. The
          fastest split is highlighted, and partial splits are marked.
        </caption>
        <thead className="sticky top-0 z-10 bg-surface-container">
          <tr className="text-[0.65rem] font-semibold uppercase tracking-[0.1em] text-muted">
            <th scope="col" className="w-14 px-4 py-3">
              #
            </th>
            <th scope="col" className="px-3 py-3">
              Split
            </th>
            <th scope="col" className="px-3 py-3 text-right">
              Pace
            </th>
            {hasHeartRate ? (
              <th scope="col" className="px-3 py-3 text-right">
                Avg HR
              </th>
            ) : null}
            {hasElevation ? (
              <th scope="col" className="px-3 py-3 pr-4 text-right">
                Elevation
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {splits.map((split) => {
            const label = split.isPartial
              ? `${(split.distanceMeters / unitMeters).toFixed(2)} ${unit}`
              : `${split.number} ${unit}`;
            return (
              <tr
                key={split.number}
                className={cn(
                  "border-t border-outline",
                  split.isFastest &&
                    "bg-[color-mix(in_oklab,var(--tertiary)_14%,transparent)]",
                )}
              >
                <td className="px-4 py-3 align-middle">
                  <span
                    className={cn(
                      "tnum grid size-7 place-items-center rounded-full border text-xs font-semibold",
                      split.isFastest
                        ? "border-transparent bg-tertiary-container text-on-tertiary-container"
                        : "border-outline text-muted",
                    )}
                  >
                    {split.number}
                  </span>
                </td>
                <td className="px-3 py-3 align-middle">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="tnum font-semibold text-on-surface">
                      {label}
                    </span>
                    {split.isFastest ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-tertiary-container px-2 py-0.5 text-[0.62rem] font-semibold uppercase leading-none tracking-[0.08em] text-on-tertiary-container">
                        <Zap aria-hidden="true" className="size-2.5" />
                        Fastest
                      </span>
                    ) : null}
                    {split.isPartial ? (
                      <span className="rounded-full border border-outline px-2 py-0.5 text-[0.62rem] font-semibold uppercase leading-none tracking-[0.08em] text-muted">
                        Partial
                      </span>
                    ) : null}
                  </span>
                </td>
                <td className="tnum px-3 py-3 text-right align-middle font-semibold text-on-surface">
                  {formatPace(split.paceSecondsPerKm, unitSystem)}
                </td>
                {hasHeartRate ? (
                  <td className="tnum px-3 py-3 text-right align-middle font-medium text-on-surface">
                    {split.averageHeartRate !== null
                      ? `${split.averageHeartRate} bpm`
                      : "—"}
                  </td>
                ) : null}
                {hasElevation ? (
                  <td className="tnum px-3 py-3 pr-4 text-right align-middle font-medium text-on-surface">
                    {formatElevationDelta(
                      split.elevationDeltaMeters,
                      unitSystem,
                    )}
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
