"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type SidebarNavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Extra text shown in the tooltip when the sidebar is collapsed. */
  description?: string;
  /** Small tag at the end of the row, such as "Soon". */
  badge?: string;
  /** Unread count shown as a number badge on the row or icon. */
  count?: number;
  /** Match the path exactly, for section home routes like /coach. */
  exact?: boolean;
  /** Stable id used by the in-app walkthrough to spotlight this row. */
  tourId?: string;
};

/** Short badge label: numbers above 99 read as "99+". */
export function formatUnreadCount(count: number): string {
  return count > 99 ? "99+" : String(Math.max(0, Math.floor(count)));
}

type TooltipState = {
  label: string;
  description?: string;
  top: number;
  left: number;
};

/**
 * One floating tooltip for the collapsed sidebar. It uses fixed positioning
 * and a body portal so the scrolling sidebar cannot clip it. The tooltip is
 * visual only: collapsed links keep their own aria-label for screen readers.
 */
function useCollapsedTooltip(collapsed: boolean) {
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const [lastCollapsed, setLastCollapsed] = useState(collapsed);

  // Drop any open tooltip when the sidebar opens or closes.
  if (lastCollapsed !== collapsed) {
    setLastCollapsed(collapsed);
    setTooltip(null);
  }

  const showTooltip = useCallback(
    (element: HTMLElement, label: string, description?: string) => {
      if (!collapsed) return;
      const rect = element.getBoundingClientRect();
      setTooltip({
        label,
        description,
        top: rect.top + rect.height / 2,
        left: rect.right + 10,
      });
    },
    [collapsed],
  );

  const hideTooltip = useCallback(() => setTooltip(null), []);

  useEffect(() => {
    if (!tooltip) return;
    const hide = () => setTooltip(null);
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    return () => {
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
    };
  }, [tooltip]);

  return { tooltip, showTooltip, hideTooltip };
}

function CollapsedTooltip({ tooltip }: { tooltip: TooltipState | null }) {
  if (!tooltip) return null;
  return createPortal(
    <div
      aria-hidden="true"
      data-sidebar-tooltip=""
      className="pointer-events-none fixed z-[60] hidden max-w-60 -translate-y-1/2 rounded-xl surface-3d px-2.5 py-1.5 text-xs text-on-surface md:block"
      style={{ top: tooltip.top, left: tooltip.left }}
    >
      <span className="block font-medium">{tooltip.label}</span>
      {tooltip.description ? (
        <span className="mt-0.5 block text-muted">{tooltip.description}</span>
      ) : null}
    </div>,
    document.body,
  );
}

export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Quiet sidebar navigation. Every item is a real link with a clear current state. */
export function SidebarNav({
  items,
  collapsed = false,
  className,
}: {
  items: readonly SidebarNavItem[];
  collapsed?: boolean;
  className?: string;
}) {
  const pathname = usePathname();
  const { tooltip, showTooltip, hideTooltip } = useCollapsedTooltip(collapsed);
  const listRef = useRef<HTMLUListElement>(null);
  const itemRefs = useRef<Array<HTMLLIElement | null>>([]);
  const previousIndexRef = useRef<number | null>(null);
  const [selector, setSelector] = useState({
    top: 0,
    height: 0,
    visible: false,
  });
  const [selectorDuration, setSelectorDuration] = useState(180);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const activeIndex = items.findIndex((item) =>
        item.exact ? pathname === item.href : isActivePath(pathname, item.href),
      );
      if (activeIndex < 0) {
        setSelector((current) => ({ ...current, visible: false }));
        previousIndexRef.current = null;
        return;
      }
      const item = itemRefs.current[activeIndex];
      if (!item) return;
      const distance =
        previousIndexRef.current === null
          ? 0
          : Math.abs(activeIndex - previousIndexRef.current);
      setSelectorDuration(Math.min(420, 150 + distance * 55));
      setSelector({
        top: item.offsetTop,
        height: item.offsetHeight,
        visible: true,
      });
      previousIndexRef.current = activeIndex;
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname, items, collapsed]);

  return (
    <nav aria-label="Primary" className={className}>
      <ul
        ref={listRef}
        role="list"
        className="relative flex list-none flex-col gap-0.5"
      >
        {selector.visible ? (
          <span
            aria-hidden="true"
            className="chip-3d pointer-events-none absolute inset-x-0 rounded-xl transition-[top,height] motion-reduce:transition-none"
            style={{
              top: selector.top,
              height: selector.height,
              transitionDuration: `${selectorDuration}ms`,
              transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
            }}
          />
        ) : null}
        {items.map((item, index) => {
          const active = item.exact
            ? pathname === item.href
            : isActivePath(pathname, item.href);
          const Icon = item.icon;
          return (
            <li
              key={item.href}
              ref={(element) => {
                itemRefs.current[index] = element;
              }}
            >
              <Link
                href={item.href}
                data-tour={item.tourId ? `nav-${item.tourId}` : undefined}
                aria-current={active ? "page" : undefined}
                aria-label={
                  collapsed
                    ? `${item.label}${
                        item.count && item.count > 0
                          ? `, ${formatUnreadCount(item.count)} unread`
                          : ""
                      }${item.badge ? `, ${item.badge}` : ""}`
                    : undefined
                }
                onPointerEnter={
                  collapsed
                    ? (event) =>
                        showTooltip(
                          event.currentTarget,
                          item.label,
                          item.description,
                        )
                    : undefined
                }
                onPointerLeave={collapsed ? hideTooltip : undefined}
                onFocus={
                  collapsed
                    ? (event) =>
                        showTooltip(
                          event.currentTarget,
                          item.label,
                          item.description,
                        )
                    : undefined
                }
                onBlur={collapsed ? hideTooltip : undefined}
                onKeyDown={
                  collapsed
                    ? (event) => {
                        if (event.key === "Escape") hideTooltip();
                      }
                    : undefined
                }
                className={cn(
                  // Same px-4 in both states keeps every icon on one vertical
                  // line: the sidebar narrows and hides the text, nothing moves.
                  "group relative z-10 flex h-11 items-center rounded-xl px-4 text-sm font-medium transition-[color,transform] duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  collapsed ? "gap-0" : "gap-3",
                  active
                    ? "text-on-surface"
                    : "text-muted hover:bg-[var(--chip)] hover:text-on-surface",
                )}
              >
                <span className="relative grid shrink-0 place-items-center">
                  <Icon
                    aria-hidden="true"
                    className={cn(
                      "size-5 shrink-0",
                      active && "text-primary",
                    )}
                    strokeWidth={active ? 2 : 1.75}
                  />
                  {item.count && item.count > 0 && collapsed ? (
                    <span
                      aria-hidden="true"
                      className="tnum absolute -right-2 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[0.6rem] font-semibold leading-none text-on-primary"
                    >
                      {formatUnreadCount(item.count)}
                    </span>
                  ) : null}
                </span>
                <span
                  aria-hidden={collapsed || undefined}
                  className={cn(
                    "min-w-0 overflow-hidden whitespace-nowrap text-left transition-[opacity,width] duration-200 ease-out motion-reduce:transition-none",
                    collapsed ? "w-0 opacity-0" : "flex-1 opacity-100",
                  )}
                >
                  {item.label}
                </span>
                {item.count && item.count > 0 && !collapsed ? (
                  <span
                    aria-hidden="true"
                    className="tnum grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-primary px-1.5 text-[0.65rem] font-semibold leading-none text-on-primary"
                  >
                    {formatUnreadCount(item.count)}
                  </span>
                ) : null}
                {item.badge && !collapsed ? (
                  <span className="shrink-0 rounded-full border border-outline px-1.5 py-0.5 text-[0.62rem] font-medium leading-none text-muted">
                    {item.badge}
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
      <CollapsedTooltip tooltip={tooltip} />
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
  const { tooltip, showTooltip, hideTooltip } = useCollapsedTooltip(collapsed);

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
                onPointerEnter={
                  collapsed
                    ? (event) =>
                        showTooltip(event.currentTarget, item.label, "Coming soon")
                    : undefined
                }
                onPointerLeave={collapsed ? hideTooltip : undefined}
                className={cn(
                  "group flex h-11 cursor-default items-center rounded-xl px-4 text-sm font-medium text-faint",
                  collapsed ? "gap-0" : "gap-3",
                )}
              >
                <Icon
                  aria-hidden="true"
                  className="size-5 shrink-0"
                  strokeWidth={1.75}
                />
                <span
                  className={cn(
                    "min-w-0 overflow-hidden whitespace-nowrap text-left transition-[opacity,width] duration-200 ease-out motion-reduce:transition-none",
                    collapsed ? "w-0 opacity-0" : "flex-1 opacity-100",
                  )}
                >
                  {item.label}
                </span>
                {collapsed ? <span className="sr-only">{label}</span> : null}
              </span>
            </li>
          );
        })}
      </ul>
      <CollapsedTooltip tooltip={tooltip} />
    </nav>
  );
}
