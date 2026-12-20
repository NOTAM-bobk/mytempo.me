"use client";

import Link from "next/link";
import { Flame } from "lucide-react";
import { useActivityStreak } from "@/hooks/use-progress-state";
import { cn } from "@/lib/utils";

/**
 * Compact activity streak beside the profile button in the top bar. It hides
 * on the calendar view, where the calendar toolbar uses the full top bar.
 */
export function StreakIndicator() {
  const { streak, today, ready } = useActivityStreak();
  const current = streak.current;
  const active = current > 0;
  const activeToday = today !== null && streak.lastActiveDay === today;
  const dayLabel = current === 1 ? "day" : "days";
  const label = !ready
    ? "Activity streak"
    : active
      ? `Activity streak: ${current} ${dayLabel}${
          activeToday ? ", activity logged today" : ""
        }. Open Progress.`
      : "Activity streak: 0 days. Open Progress to start a streak.";

  return (
    <Link
      href="/progress"
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-sm font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
        active
          ? "border-[color-mix(in_oklab,var(--streak)_32%,var(--outline))] bg-streak-soft/70 text-streak hover:bg-streak-soft"
          : "border-outline bg-surface text-muted hover:bg-surface-muted hover:text-on-surface",
      )}
    >
      <Flame
        aria-hidden="true"
        className={cn("size-4 shrink-0", active && "fill-current")}
        strokeWidth={2}
      />
      <span className="tnum min-w-[0.6rem] text-center leading-none">
        {ready ? current : "–"}
      </span>
    </Link>
  );
}
