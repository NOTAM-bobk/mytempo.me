import {
  formatPercent,
  type ZoneDistribution,
} from "@/lib/activity-analysis";
import { formatDurationShort } from "@/lib/units";

export function ZonesSection({
  distributions,
}: {
  distributions: ZoneDistribution[];
}) {
  if (distributions.length === 0) return null;

  return (
    <section
      aria-labelledby="activity-zones-heading"
      className="rounded-[2rem] border border-outline bg-surface p-4 shadow-lift sm:p-6"
    >
      <h2
        id="activity-zones-heading"
        className="text-base font-semibold text-on-surface"
      >
        Time in zones
      </h2>
      <p className="mt-1 text-xs leading-relaxed text-muted">
        Time and share of recorded zone time. Zone thresholds come from
        intervals.icu.
      </p>

      <div className="mt-5 grid gap-6 lg:grid-cols-2">
        {distributions.map((distribution) => (
          <div key={distribution.id}>
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-muted">
                {distribution.title}
              </h3>
              <span className="tnum text-xs text-muted">
                {formatDurationShort(distribution.totalSeconds)} total
              </span>
            </div>

            <ul className="mt-3 space-y-3">
              {distribution.zones.map((zone) => (
                <li
                  key={zone.key}
                  className="grid grid-cols-[4.75rem_minmax(0,1fr)] items-center gap-3 sm:grid-cols-[6rem_minmax(0,1fr)]"
                >
                  <div className="min-w-0">
                    <span className="block text-xs font-semibold text-on-surface">
                      {zone.label}
                    </span>
                    {zone.rangeLabel ? (
                      <span
                        className="tnum mt-0.5 block truncate text-[0.62rem] text-muted"
                        title={zone.rangeLabel}
                      >
                        {zone.rangeLabel}
                      </span>
                    ) : null}
                  </div>
                  <div className="min-w-0">
                    <div className="h-2.5 overflow-hidden rounded-full bg-surface-container">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(2, Math.min(100, zone.percent))}%`,
                          backgroundColor: `var(--zone-${zone.colorIndex})`,
                        }}
                      />
                    </div>
                    <div className="tnum mt-1 flex items-center justify-between gap-2 text-[0.68rem] text-muted">
                      <span>{formatDurationShort(zone.seconds)}</span>
                      <span className="font-semibold text-on-surface">
                        {formatPercent(zone.percent)}
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
