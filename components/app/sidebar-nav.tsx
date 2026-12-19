"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type SidebarNavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
};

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
      <ul className="flex list-none flex-col gap-0.5">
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
                title={collapsed ? item.label : undefined}
                className={cn(
                  "group flex h-9 items-center gap-2.5 rounded-lg text-[0.8125rem] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                  collapsed ? "justify-center px-0" : "px-2.5",
                  active
                    ? "bg-surface-muted text-on-surface"
                    : "text-muted hover:bg-surface-muted/60 hover:text-on-surface",
                )}
              >
                <Icon
                  aria-hidden="true"
                  className={cn(
                    "size-4 shrink-0",
                    active
                      ? "text-primary"
                      : "text-muted group-hover:text-on-surface",
                  )}
                  strokeWidth={1.75}
                />
                {collapsed ? null : item.label}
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
      <ul className="flex list-none flex-col gap-0.5">
        {items.map((item) => {
          const Icon = item.icon;
          const label = `${item.label}, coming soon`;
          return (
            <li key={item.href}>
              <span
                aria-disabled="true"
                title={label}
                className={cn(
                  "flex h-9 cursor-default items-center gap-2.5 rounded-lg text-[0.8125rem] font-medium text-faint",
                  collapsed ? "justify-center px-0" : "px-2.5",
                )}
              >
                <Icon
                  aria-hidden="true"
                  className="size-4 shrink-0"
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
