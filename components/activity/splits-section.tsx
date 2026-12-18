import type { ActivitySplits } from "@/lib/intervals/types";
import {
  formatDistanceShort,
  formatElevation,
  type UnitSystem,
} from "@/lib/units";
import { cn } from "@/lib/utils";

function formatSplitPace(secondsPerUnit: number, unit: "km" | "mi"): string {
  if (!Number.isFinite(secondsPerUnit) || secondsPerUnit <= 0) return "—";
  const total = Math.round(secondsPerUnit);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")} /${unit}`;
}

export function SplitsSection({
  splits,
  unitSystem,
}: {
  splits: ActivitySplits | null;
  unitSystem: UnitSystem;
}) {
  if (!splits || splits.splits.length === 0) return null;

  const unit: "km" | "mi" = unitSystem === "imperial" ? "mi" : "km";

  return (
    <section
      aria-labelledby="activity-splits-heading"
      className="rounded-[2rem] border border-outline bg-surface p-4 shadow-lift sm:p-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2
          id="activity-splits-heading"
          className="text-base font-semibold text-on-surface"
        >
          Splits
        </h2>
        <p className="text-xs text-muted">Per {unit}, calculated from the streams</p>
      </div>

      <div className="mt-4 -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <table className="w-full min-w-[22rem] border-collapse text-left text-sm">
          <caption className="sr-only">
            Splits per {unit}. Each row shows pace, average heart rate and
            elevation change. The fastest full split is marked.
          </caption>
          <thead>
            <tr className="border-b border-outline text-[0.62rem] font-semibold uppercase tracking-[0.1em] text-muted">
              <th scope="col" className="py-2 pr-3 font-semibold">
                Split
              </th>
              <th scope="col" className="py-2 pl-2 text-right font-semibold">
                Pace
              </th>
              <th scope="col" className="py-2 pl-2 text-right font-semibold">
                Avg HR
              </th>
              <th scope="col" className="py-2 pl-2 text-right font-semibold">
                Elevation
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline">
            {splits.splits.map((split, index) => {
              const fastest = splits.fastestSplitIndex === index;
              const label = split.partial
                ? formatDistanceShort(split.distanceMeters, unitSystem)
                : `${split.number} ${unit}`;
              const elevation = split.elevationChangeMeters;
              return (
                <tr
                  key={split.number}
                  className={cn(fastest && "bg-secondary-container/45")}
                >
                  <th
                    scope="row"
                    className="py-2.5 pr-3 font-medium text-on-surface"
                  >
                    <span className="tnum whitespace-nowrap">{label}</span>
                    {fastest ? (
                      <span className="ml-2 inline-flex whitespace-nowrap rounded-full bg-secondary-container px-2 py-0.5 text-[0.6rem] font-semibold uppercase tracking-[0.08em] text-on-secondary-container">
                        Fastest
                      </span>
                    ) : null}
                  </th>
                  <td className="tnum whitespace-nowrap py-2.5 pl-2 text-right font-semibold text-on-surface">
                    {formatSplitPace(split.paceSecondsPerUnit, unit)}
                  </td>
                  <td className="tnum whitespace-nowrap py-2.5 pl-2 text-right text-muted">
                    {split.averageHeartRate !== null
                      ? `${Math.round(split.averageHeartRate)} bpm`
                      : "—"}
                  </td>
                  <td className="tnum whitespace-nowrap py-2.5 pl-2 text-right text-muted">
                    {elevation !== null
                      ? `${elevation > 0 ? "+" : ""}${formatElevation(elevation, unitSystem)}`
                      : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[0.68rem] leading-relaxed text-muted">
        The last row can be a partial {unit}
        {splits.splits.some((split) => split.partial) ? "" : " when the activity ends mid-split"}.
        {splits.fastestSplitIndex === null
          ? " No complete split to compare."
          : ""}
      </p>
    </section>
  );
}
