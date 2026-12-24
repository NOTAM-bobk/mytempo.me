"use client";

import { ArrowDown, LoaderCircle } from "lucide-react";
import {
  PULL_READY_DISTANCE,
  type PullRefreshPhase,
} from "@/hooks/use-pull-to-refresh";
import { cn } from "@/lib/utils";

/**
 * Visual pull-to-refresh row. Place it as the first child of the scroll
 * container that uses usePullToRefresh. Its height follows the finger and
 * pushes the content down; it is hidden from assistive tech because the
 * page already announces when data updates.
 */
export function PullRefreshIndicator({
  phase,
  distance,
  compact = false,
}: {
  phase: PullRefreshPhase;
  distance: number;
  /** Icon only, for narrow containers such as the collapsed sidebar. */
  compact?: boolean;
}) {
  const opacity = Math.max(
    0,
    Math.min(1, (distance - 12) / (PULL_READY_DISTANCE - 20)),
  );
  const progress = Math.min(1, distance / PULL_READY_DISTANCE);
  const label =
    phase === "refreshing"
      ? "Refreshing…"
      : phase === "ready"
        ? "Release to refresh"
        : "Pull to refresh";

  return (
    <div
      aria-hidden="true"
      data-pull-refresh={phase}
      style={{ height: distance }}
      className={cn(
        "flex items-end justify-center overflow-hidden",
        (phase === "idle" || phase === "refreshing") &&
          "transition-[height] duration-200 ease-out",
      )}
    >
      <div
        style={{
          opacity: phase === "refreshing" ? 1 : opacity,
        }}
        className="flex h-10 shrink-0 items-center gap-1.5 pb-1 text-xs font-medium text-muted"
      >
        {phase === "refreshing" ? (
          <LoaderCircle
            aria-hidden="true"
            className="size-3.5 shrink-0 animate-spin motion-reduce:animate-none"
            strokeWidth={1.75}
          />
        ) : (
          <ArrowDown
            aria-hidden="true"
            className="size-3.5 shrink-0 transition-transform duration-150"
            style={{
              transform: `rotate(${phase === "ready" ? 180 : Math.round(progress * 180)}deg)`,
            }}
            strokeWidth={1.75}
          />
        )}
        <span className={compact ? "hidden" : undefined}>{label}</span>
      </div>
    </div>
  );
}
