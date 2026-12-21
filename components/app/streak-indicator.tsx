"use client";

import { useActivityStreak } from "@/hooks/use-progress-state";
import { cn } from "@/lib/utils";

/**
 * Small activity streak number that sits on the corner of the profile avatar
 * in the top bar. It hides when there is no active streak. The account button
 * label carries the same information for screen readers.
 */
export function StreakBadge({ className }: { className?: string }) {
  const { streak, today, ready } = useActivityStreak();
  const current = streak.current;
  if (!ready || current <= 0) return null;
  const activeToday = today !== null && streak.lastActiveDay === today;
  const dayLabel = current === 1 ? "day" : "days";

  return (
    <span
      aria-hidden="true"
      title={`Activity streak: ${current} ${dayLabel}${
        activeToday ? ", activity logged today" : ""
      }`}
      className={cn(
        "tnum pointer-events-none absolute -right-1.5 -top-1.5 inline-flex h-[1.1rem] min-w-[1.1rem] items-center justify-center gap-[0.15rem] whitespace-nowrap rounded-full bg-streak px-1.5 text-[0.6rem] font-bold leading-none text-on-primary ring-2 ring-surface",
        className,
      )}
    >
      <span>{current > 99 ? "99+" : current}</span>
      <span className="text-[0.62rem] leading-none">🔥</span>
    </span>
  );
}
