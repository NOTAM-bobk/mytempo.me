"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useHideOnScrollDown } from "@/hooks/use-hide-on-scroll";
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
    label: "Overlay",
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

/** Switch between provider activities, saved activities, the file library, overlay, and custom metrics. */
export function ActivityFilesTabs() {
  const pathname = usePathname();
  const path =
    pathname.length > 1 && pathname.endsWith("/")
      ? pathname.slice(0, -1)
      : pathname;

  const hidden = useHideOnScrollDown();

  return (
    <div
      aria-hidden={hidden || undefined}
      inert={hidden || undefined}
      className={cn(
        "grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none",
        hidden
          ? "pointer-events-none grid-rows-[0fr] opacity-0"
          : "grid-rows-[1fr] opacity-100",
      )}
    >
      <nav aria-label="Activity views" className="min-h-0 overflow-hidden">
        <div className="scrollbar-none inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl surface-3d p-1 shadow-panel sm:flex-wrap sm:overflow-visible">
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
      </nav>
    </div>
  );
}
