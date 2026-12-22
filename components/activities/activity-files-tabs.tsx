"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const TABS = [
  {
    href: "/activities",
    label: "All activities",
    isActive: (path: string) => !path.startsWith("/activities/files"),
  },
  {
    href: "/activities/files",
    label: "Activity files",
    isActive: (path: string) =>
      path === "/activities/files" || path.startsWith("/activities/files/"),
  },
] as const;

/** Switch between provider activities and the uploaded activity file library. */
export function ActivityFilesTabs() {
  const pathname = usePathname();
  const path =
    pathname.length > 1 && pathname.endsWith("/")
      ? pathname.slice(0, -1)
      : pathname;

  return (
    <nav aria-label="Activity views">
      <div className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-xl border border-outline bg-surface p-1 shadow-panel">
        {TABS.map((tab) => {
          const active = tab.isActive(path);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "inline-flex h-8 items-center rounded-lg px-3 text-[0.8125rem] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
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
  );
}
