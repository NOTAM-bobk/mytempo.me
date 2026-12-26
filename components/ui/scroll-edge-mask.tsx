"use client";

import type { ScrollEdges } from "@/hooks/use-scroll-edges";
import { cn } from "@/lib/utils";

const TONE = {
  surface: "from-surface via-surface/55",
  container: "from-surface-container via-surface-container/55",
  background: "from-background via-background/50",
} as const;

const RADIUS = {
  "2xl": { left: "rounded-l-2xl", right: "rounded-r-2xl" },
  full: { left: "rounded-l-full", right: "rounded-r-full" },
  none: { left: "", right: "" },
} as const;

/**
 * Frosted edge bands for a horizontal tab or toggle row. Render inside a
 * `relative` wrapper around the scroller. Each side fades in only while
 * content sits past that edge. Add `sm:hidden` for rows that wrap on wider
 * screens.
 */
export function ScrollEdgeMask({
  edges,
  tone = "surface",
  radius = "2xl",
  className,
}: {
  edges: ScrollEdges;
  tone?: keyof typeof TONE;
  radius?: keyof typeof RADIUS;
  className?: string;
}) {
  const base =
    "pointer-events-none absolute inset-y-0 z-10 w-7 to-transparent backdrop-blur-[3px] transition-opacity duration-200 motion-reduce:transition-none";
  const corners = RADIUS[radius];
  return (
    <>
      <span
        aria-hidden="true"
        className={cn(
          base,
          "left-0 bg-gradient-to-r",
          TONE[tone],
          corners.left,
          edges.left ? "opacity-100" : "opacity-0",
          className,
        )}
      />
      <span
        aria-hidden="true"
        className={cn(
          base,
          "right-0 bg-gradient-to-l",
          TONE[tone],
          corners.right,
          edges.right ? "opacity-100" : "opacity-0",
          className,
        )}
      />
    </>
  );
}
