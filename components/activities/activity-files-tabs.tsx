"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { ScrollEdgeMask } from "@/components/ui/scroll-edge-mask";
import { useHideOnScrollDown } from "@/hooks/use-hide-on-scroll";
import { useScrollEdges } from "@/hooks/use-scroll-edges";
import { cn } from "@/lib/utils";

const TABS = [
  {
    href: "/activities",
    label: "All activities",
    isActive: (path: string) =>
      path === "/activities" ||
      (path.startsWith("/activities/") &&
        !path.startsWith("/activities/files") &&
        !path.startsWith("/activities/saved") &&
        !path.startsWith("/activities/overlay") &&
        !path.startsWith("/activities/metrics")),
  },
  {
    href: "/activities/saved",
    label: "Saved activities",
    isActive: (path: string) =>
      path === "/activities/saved" || path.startsWith("/activities/saved/"),
  },
  {
    href: "/activities/files",
    label: "Activity files",
    isActive: (path: string) =>
      path === "/activities/files" || path.startsWith("/activities/files/"),
  },
  {
    href: "/activities/overlay",
    label: "Compare",
    isActive: (path: string) =>
      path === "/activities/overlay" || path.startsWith("/activities/overlay/"),
  },
  {
    href: "/activities/metrics",
    label: "Custom metrics",
    isActive: (path: string) =>
      path === "/activities/metrics" || path.startsWith("/activities/metrics/"),
  },
] as const;

/**
 * Switch between provider activities, saved activities, the file library,
 * Compare, and custom metrics. On its own pages the bar sticks to the top of
 * the viewport and slides away while scrolling down. `inline` renders just
 * the bar so the Activities page can group it with the filters.
 */
export function ActivityFilesTabs({ inline = false }: { inline?: boolean } = {}) {
  const pathname = usePathname();
  const path =
    pathname.length > 1 && pathname.endsWith("/")
      ? pathname.slice(0, -1)
      : pathname;

  const hidden = useHideOnScrollDown();
  const {
    ref: scrollerRef,
    edges,
    onScroll,
    revealActive,
  } = useScrollEdges<HTMLDivElement>(path);
  useEffect(() => {
    revealActive('[aria-current="page"]');
  }, [path, revealActive]);

  const nav = (
    <nav aria-label="Activity views">
      <div className="relative min-w-0 max-w-full">
        <div
          ref={scrollerRef}
          onScroll={onScroll}
          className="scrollbar-none inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl surface-3d p-1 shadow-panel sm:flex-wrap sm:overflow-visible"
        >
        {TABS.map((tab) => {
          const active = tab.isActive(path);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "inline-flex h-9 shrink-0 items-center rounded-lg px-3 text-[0.8125rem] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:h-8",
                active
                  ? "bg-on-surface font-semibold text-surface"
                  : "text-muted hover:bg-surface-muted hover:text-on-surface",
              )}
            >
              {tab.label}
            </Link>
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
    </nav>
  );

  if (inline) return nav;

  return (
    <div
      aria-hidden={hidden || undefined}
      inert={hidden || undefined}
      className={cn(
        // `mb-0` keeps the page column's space-y margin off this wrapper, and
        // the bottom padding sets the gap to the page content below.
        "sticky top-0 z-30 -mx-4 -mt-3 mb-0 bg-background px-4 pb-5 pt-3 transition-[transform,opacity] duration-200 ease-out motion-reduce:transition-none sm:-mx-6 sm:-mt-4 sm:px-6 sm:pb-6 sm:pt-4 md:-mx-8 md:px-8",
        hidden && "pointer-events-none -translate-y-full opacity-0",
      )}
    >
      {nav}
    </div>
  );
}
