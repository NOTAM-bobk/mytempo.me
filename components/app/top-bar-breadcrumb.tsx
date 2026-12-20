"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { isValidActivityId } from "@/lib/activity-id";
import { getActivityIdFromPath, getBreadcrumbs, type Breadcrumb } from "@/lib/breadcrumbs";
import { useActivityDetail } from "@/hooks/use-activity-detail";
import { cn } from "@/lib/utils";

function BreadcrumbTrail({
  crumbs,
  className,
}: {
  crumbs: readonly Breadcrumb[];
  className?: string;
}) {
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
              className={cn(
                "flex items-center gap-1.5",
                last ? "min-w-0" : "min-w-0 shrink-0",
              )}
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

/** Detail breadcrumb that loads the activity name for the trailing crumb. */
function ActivityBreadcrumb({
  pathname,
  activityId,
  className,
}: {
  pathname: string;
  activityId: string;
  className?: string;
}) {
  const query = useActivityDetail(activityId);
  const crumbs = getBreadcrumbs(pathname, {
    activityName: query.data?.name ?? null,
  });
  return <BreadcrumbTrail crumbs={crumbs} className={className} />;
}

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
  const activityId = getActivityIdFromPath(pathname);
  if (activityId && isValidActivityId(activityId)) {
    return (
      <ActivityBreadcrumb
        pathname={pathname}
        activityId={activityId}
        className={className}
      />
    );
  }
  return (
    <BreadcrumbTrail crumbs={getBreadcrumbs(pathname)} className={className} />
  );
}
