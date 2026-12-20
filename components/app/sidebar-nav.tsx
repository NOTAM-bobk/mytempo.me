"use client";

import type { CSSProperties } from "react";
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
  /** CSS colour for the playful icon chip. Falls back to the primary colour. */
  tone?: string;
};

function chipStyle(item: SidebarNavItem): CSSProperties {
  return { "--chip": item.tone ?? "var(--primary)" } as CSSProperties;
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
                style={chipStyle(item)}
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
                <span
                  aria-hidden="true"
                  data-active={active ? "true" : "false"}
                  className={cn(
                    "nav-icon-chip",
                    collapsed ? "size-7" : "size-8",
                  )}
                >
                  <Icon
                    className="size-[58%]"
                    strokeWidth={active ? 2.1 : 1.9}
                  />
                </span>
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
                style={chipStyle(item)}
                className={cn(
                  "group flex cursor-default items-center gap-3 rounded-xl font-medium text-faint",
                  collapsed
                    ? "h-11 justify-center px-0"
                    : "h-10 px-3 text-sm",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "nav-icon-chip opacity-55 saturate-50",
                    collapsed ? "size-7" : "size-8",
                  )}
                >
                  <Icon className="size-[58%]" strokeWidth={1.9} />
                </span>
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
