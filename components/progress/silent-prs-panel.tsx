import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  Bike,
  CalendarDays,
  Gauge,
  HeartPulse,
  Mountain,
  Route,
  Timer,
  TrendingUp,
  Waves,
  type LucideIcon,
} from "lucide-react";
import { EmptyPanel } from "@/components/fitness/empty-panel";
import { formatDayShort } from "@/lib/calendar-format";
import type { SilentPr, SilentPrType } from "@/lib/progress/types";
import { SILENT_PR_XP } from "@/lib/progress/xp";

export const PR_ICONS: Record<SilentPrType, LucideIcon> = {
  power_hr_20m: TrendingUp,
  fastest_5k_block: Timer,
  fastest_10k_block: Gauge,
  longest_run: Route,
  longest_ride: Bike,
  biggest_climb: Mountain,
  biggest_week: CalendarDays,
  best_swim_pace: Waves,
  lowest_rhr_7d: HeartPulse,
  aerobic_efficiency: Activity,
};

export const PR_KIND_LABEL: Record<SilentPrType, string> = {
  power_hr_20m: "Power at low heart rate",
  fastest_5k_block: "Fastest 5K block",
  fastest_10k_block: "Fastest 10K block",
  longest_run: "Longest run",
  longest_ride: "Longest ride",
  biggest_climb: "Biggest climb",
  biggest_week: "Biggest training week",
  best_swim_pace: "Best swim pace",
  lowest_rhr_7d: "Resting heart rate",
  aerobic_efficiency: "Aerobic efficiency",
};

/** One PR row shared by the PRs card and the full PRs tab. */
export function PrRow({ pr }: { pr: SilentPr }) {
  const Icon = PR_ICONS[pr.type];
  const day = pr.achievedDateIso;
  return (
    <div className="flex flex-wrap items-center gap-3 py-3 sm:flex-nowrap">
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary-container text-on-primary-container">
        <Icon aria-hidden="true" className="size-4" strokeWidth={1.9} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-on-surface">{pr.title}</p>
        <p className="mt-0.5 text-xs text-muted">
          {PR_KIND_LABEL[pr.type]} · {formatDayShort(day, true)}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-3">
        <span className="tnum text-sm font-semibold text-on-surface">
          {pr.metricLabel}
        </span>
        <span className="tnum rounded-full bg-surface-muted px-2 py-0.5 text-[0.7rem] font-semibold text-muted">
          Base {SILENT_PR_XP[pr.type]} XP
        </span>
        {pr.activityId ? (
          <Link
            href={`/activities/${encodeURIComponent(pr.activityId)}`}
            className="inline-flex items-center gap-0.5 rounded-md text-xs font-medium text-secondary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Activity
            <ArrowUpRight
              aria-hidden="true"
              className="size-3"
              strokeWidth={1.8}
            />
            <span className="sr-only"> for {pr.title}</span>
          </Link>
        ) : null}
      </div>
    </div>
  );
}

export function SilentPrsPanel({ prs }: { prs: readonly SilentPr[] }) {
  if (prs.length === 0) {
    return (
      <EmptyPanel
        pose="search"
        icon={TrendingUp}
        title="No silent PRs yet"
        body="Silent PRs mark quiet fitness wins, not race times or leaderboards: strong power or pace at a lower heart rate, fast 5K and 10K blocks inside normal runs, your longest run or ride, biggest climb, biggest training week, best swim pace, a lower 7-day resting heart rate, and better aerobic efficiency."
      />
    );
  }

  return (
    <div>
      <div>
        <h3 className="text-sm font-semibold text-on-surface">
          Personal records
        </h3>
        <p className="mt-0.5 max-w-2xl text-sm leading-relaxed text-muted">
          Silent PRs are private wins from training and recovery. They never use
          race times or compare you to other athletes. Saved PRs stay in your
          device history.
        </p>
      </div>
      <ul className="mt-3 divide-y divide-outline border-t border-outline">
        {prs.map((pr) => (
          <li key={pr.id}>
            <PrRow pr={pr} />
          </li>
        ))}
      </ul>
    </div>
  );
}
