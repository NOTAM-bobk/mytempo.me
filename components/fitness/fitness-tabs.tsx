"use client";

import { useEffect, useRef, type KeyboardEvent } from "react";
import {
  Activity,
  BarChart3,
  HeartPulse,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import { ScrollEdgeMask } from "@/components/ui/scroll-edge-mask";
import { useScrollEdges } from "@/hooks/use-scroll-edges";
import { cn } from "@/lib/utils";

export type FitnessTabId = "fitness" | "volume" | "wellness" | "health";

export const FITNESS_TABS: readonly {
  id: FitnessTabId;
  label: string;
  icon: LucideIcon;
}[] = [
  { id: "fitness", label: "Fitness", icon: TrendingUp },
  { id: "volume", label: "Volume", icon: BarChart3 },
  { id: "wellness", label: "Wellness", icon: HeartPulse },
  { id: "health", label: "Health", icon: Activity },
];

/**
 * Top toggles for the Fitness & wellness page. Matches the pill tab rows on
 * Planning and Automation. On phones the row scrolls sideways and frosts the
 * cut-off edges; from sm up it wraps.
 */
export function FitnessTabs({
  tab,
  onTabChange,
}: {
  tab: FitnessTabId;
  onTabChange: (tab: FitnessTabId) => void;
}) {
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const { ref: scrollerRef, edges, onScroll, revealActive } =
    useScrollEdges<HTMLDivElement>(tab);

  useEffect(() => {
    revealActive('[role="tab"][aria-selected="true"]');
  }, [revealActive, tab]);

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const order = FITNESS_TABS.map((item) => item.id);
    const current = order.indexOf(tab);
    let next = current;
    if (event.key === "ArrowRight") next = (current + 1) % order.length;
    else if (event.key === "ArrowLeft")
      next = (current - 1 + order.length) % order.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = order.length - 1;
    else return;
    event.preventDefault();
    const nextTab = order[next];
    if (!nextTab) return;
    onTabChange(nextTab);
    tabRefs.current[nextTab]?.focus();
  }

  return (
    <div className="relative min-w-0 max-w-full">
      <div
        ref={scrollerRef}
        role="tablist"
        aria-label="Fitness areas"
        onScroll={onScroll}
        className="scrollbar-none inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl surface-3d p-1 shadow-panel sm:flex-wrap sm:overflow-visible"
      >
        {FITNESS_TABS.map((item) => {
          const active = item.id === tab;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              ref={(node) => {
                tabRefs.current[item.id] = node;
              }}
              id={`fitness-tab-${item.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={`fitness-panel-${item.id}`}
              tabIndex={active ? 0 : -1}
              onClick={() => onTabChange(item.id)}
              onKeyDown={handleKeyDown}
              className={cn(
                "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[0.8125rem] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:h-8",
                active
                  ? "bg-on-surface font-semibold text-surface"
                  : "text-muted hover:bg-surface-muted hover:text-on-surface",
              )}
            >
              <Icon
                aria-hidden="true"
                className="size-3.5 shrink-0"
                strokeWidth={1.9}
              />
              {item.label}
            </button>
          );
        })}
      </div>
      <ScrollEdgeMask
        edges={edges}
        tone="surface"
        radius="2xl"
        className="sm:hidden"
      />
    </div>
  );
}
