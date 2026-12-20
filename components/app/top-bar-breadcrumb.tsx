"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { getBreadcrumbs } from "@/lib/breadcrumbs";
import { cn } from "@/lib/utils";

/**
 * Page name and breadcrumb trail for the top bar. It sits in line with the
 * brand and replaces the old quick-tool chips.
 */
export function TopBarBreadcrumb({
  pathname,
  className,
}: {
  pathname: string;
  className?: string;
}) {
  const crumbs = getBreadcrumbs(pathname);
  if (crumbs.length === 0) return null;
  const current = crumbs[crumbs.length - 1];

  if (crumbs.length === 1) {
    return (
      <nav aria-label="Breadcrumb" className={cn("min-w-0", className)}>
        <span
          aria-current="page"
          className="block truncate text-sm font-medium text-on-surface"
        >
          {current?.label}
        </span>
      </nav>
    );
  }

  return (
    <nav aria-label="Breadcrumb" className={cn("min-w-0", className)}>
      <ol className="flex min-w-0 items-center gap-1.5 text-sm">
        {crumbs.map((crumb, index) => {
          const last = index === crumbs.length - 1;
          return (
            <li
              key={`${crumb.label}-${index}`}
              className="flex min-w-0 items-center gap-1.5"
            >
              {index > 0 ? (
                <ChevronRight
                  aria-hidden="true"
                  className="size-3.5 shrink-0 text-muted"
                  strokeWidth={1.75}
                />
              ) : null}
              {crumb.href && !last ? (
                <Link
                  href={crumb.href}
                  className="truncate rounded-md font-medium text-muted transition-colors duration-150 hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  {crumb.label}
                </Link>
              ) : (
                <span
                  aria-current={last ? "page" : undefined}
                  className={cn(
                    "truncate font-medium",
                    last ? "text-on-surface" : "text-muted",
                  )}
                >
                  {crumb.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
