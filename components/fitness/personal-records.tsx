"use client";

import Link from "next/link";
import { ChevronRight, Trophy } from "lucide-react";
import { Reveal } from "@/components/ui/reveal";
import { formatDayShort } from "@/lib/calendar-format";
import {
  formatPersonalRecordTime,
  type SportPersonalRecords,
} from "@/lib/fitness-prs";
import type { UnitSystem } from "@/lib/units";
import { formatDistanceShort } from "@/lib/units";

const SPORT_COLOR: Record<SportPersonalRecords["group"], string> = {
  run: "var(--sport-run)",
  ride: "var(--sport-ride)",
  swim: "var(--sport-swim)",
};

/**
 * Best times at standard distances for each sport with enough session
 * distance. Each record links to the session that holds the time.
 */
export function PersonalRecordsSection({
  sports,
  unitSystem,
}: {
  sports: readonly SportPersonalRecords[];
  unitSystem: UnitSystem;
}) {
  if (sports.length === 0) return null;

  return (
    <Reveal>
    <section
      aria-labelledby="prs-heading"
      className="rounded-xl border border-outline bg-surface p-4 shadow-panel transition-[border-color] duration-200 hover:border-outline-strong sm:p-6"
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="prs-heading"
            className="display-title flex items-center gap-2 text-[1.35rem] text-on-surface"
          >
            <Trophy
              aria-hidden="true"
              className="size-5 text-primary"
              strokeWidth={1.9}
            />
            Activity PRs
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
            Best times at standard distances from all your sessions. Times for
            shorter distances come from longer sessions at the same pace.
          </p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {sports.map((sport) => (
          <div
            key={sport.group}
            className="overflow-hidden rounded-xl border border-outline bg-surface-muted/40"
          >
            <div className="flex items-center gap-2 border-b border-outline px-4 py-3">
              <span
                aria-hidden="true"
                className="size-2.5 rounded-full"
                style={{ backgroundColor: SPORT_COLOR[sport.group] }}
              />
              <h3 className="text-sm font-semibold text-on-surface">
                {sport.label}
              </h3>
              <span className="tnum ml-auto rounded-full bg-surface px-2 py-0.5 text-[0.68rem] font-semibold text-muted">
                {sport.records.length}
              </span>
            </div>
            <ul className="divide-y divide-outline">
              {sport.records.map((record) => {
                const dateLabel = record.date
                  ? formatDayShort(record.date, true)
                  : null;
                return (
                  <li
                    key={record.id}
                    className="flex items-center justify-between gap-3 px-4 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-on-surface">
                        {record.label}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-muted">
                        {dateLabel ? `${dateLabel} · ` : ""}
                        {record.activity.name}
                        {record.activity.distanceMeters !== null
                          ? ` · ${formatDistanceShort(
                              record.activity.distanceMeters,
                              unitSystem,
                            )}`
                          : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span
                        className="tnum text-base font-semibold text-on-surface"
                        title="Best time for this distance"
                      >
                        {formatPersonalRecordTime(record.timeSeconds)}
                      </span>
                      <Link
                        href={`/activities/${encodeURIComponent(record.activity.id)}`}
                        aria-label={`Open ${record.activity.name}`}
                        className="grid size-7 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      >
                        <ChevronRight
                          aria-hidden="true"
                          className="size-4"
                        />
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </section>
    </Reveal>
  );
}
