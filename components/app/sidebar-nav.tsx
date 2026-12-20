"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type SidebarNavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Tooltip text shown when the sidebar is collapsed. */
  description?: string;
  /** CSS colour for the mobile tab icon. Falls back to the primary colour. */
  tone?: string;
}

export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Quiet sidebar navigation. Every item is a real link with a clear current state. */
export function SidebarNav({
  items,
  collapsed = false,
  className,
  onNavigate,
}: {
  items: readonly SidebarNavItem[];
  collapsed?: boolean;
  className?: string;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  return (
    <nav aria-label="Primary" className={className}>
      <ul role="list" className="flex list-none flex-col gap-0.5">
        {items.map((item) => {
          const active = isActivePath(pathname, item.href);
          const Icon = item.icon;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                aria-label={collapsed ? item.label : undefined}
                title={
                  collapsed ? (item.description ?? item.label) : undefined
                }
                className={cn(
                  "group flex items-center gap-3 rounded-xl font-medium transition-[background-color,color,transform] duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                  collapsed
                    ? "h-11 justify-center px-0"
                    : "h-10 px-3 text-sm",
                  active
                    ? "bg-surface-muted text-on-surface"
                    : "text-muted hover:bg-surface-muted/60 hover:text-on-surface",
                )}
              >
                <Icon
                  aria-hidden="true"
                  className={cn(
                    "shrink-0",
                    collapsed ? "size-[1.125rem]" : "size-5",
                    active && "text-primary",
                  )}
                  strokeWidth={active ? 2 : 1.75}
                />
                {collapsed ? null : (
                  <span className="min-w-0 truncate">{item.label}</span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Sidebar rows for features that are announced but not built yet. */
export function SidebarSoonNav({
  items,
  collapsed = false,
  className,
}: {
  items: readonly SidebarNavItem[];
  collapsed?: boolean;
  className?: string;
}) {
  return (
    <nav aria-label="Coming soon" className={className}>
      <ul role="list" className="flex list-none flex-col gap-0.5">
        {items.map((item) => {
          const Icon = item.icon;
          const label = `${item.label}, coming soon`;
          return (
            <li key={item.href}>
              <span
                aria-disabled="true"
                title={label}
                className={cn(
                  "group flex cursor-default items-center gap-3 rounded-xl font-medium text-faint",
                  collapsed
                    ? "h-11 justify-center px-0"
                    : "h-10 px-3 text-sm",
                )}
              >
                <Icon
                  aria-hidden="true"
                  className={cn(
                    "shrink-0",
                    collapsed ? "size-[1.125rem]" : "size-5",
                  )}
                  strokeWidth={1.75}
                />
                {collapsed ? (
                  <span className="sr-only">{label}</span>
                ) : (
                  <span className="min-w-0 truncate">{item.label}</span>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
