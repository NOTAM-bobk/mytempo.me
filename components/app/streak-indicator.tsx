"use client";

import { useActivityStreak } from "@/hooks/use-progress-state";
import { cn } from "@/lib/utils";

/**
 * Small activity streak number that sits on the corner of the profile avatar
 * in the account menu. It hides when there is no active streak. The account
 * button label carries the same information for screen readers.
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
        "tnum pointer-events-none absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center gap-[0.1rem] whitespace-nowrap rounded-full bg-streak px-1 text-[0.55rem] font-bold leading-none text-on-primary ring-2 ring-surface",
        className,
      )}
    >
      <span>{current > 99 ? "99+" : current}</span>
      <span className="text-[0.56rem] leading-none">🔥</span>
    </span>
  );
}
