"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  BatteryCharging,
  Bot,
  CalendarClock,
  CalendarDays,
  Compass,
  Gauge,
  HeartPulse,
  List,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Timer,
  Workflow,
  X,
} from "lucide-react";
import { AccountMenu } from "@/components/app/account-menu";
import {
  isActivePath,
  SidebarNav,
  SidebarSoonNav,
} from "@/components/app/sidebar-nav";
import { usePreferences } from "@/components/providers/preferences-provider";
import { Brand } from "@/components/ui/brand";
import { useAthleteProfile } from "@/hooks/use-athlete";
import type { ProviderStatus } from "@/lib/providers";
import { cn } from "@/lib/utils";

const INTERVALS_NAV = [
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/activities", label: "Activities", icon: List },
  {
    href: "/fitness",
    label: "Fitness & wellness",
    shortLabel: "Fitness",
    icon: HeartPulse,
  },
  { href: "/tools", label: "Tools", icon: Compass },
] as const;

const GARMIN_NAV = [
  { href: "/insights", label: "Recovery", icon: BatteryCharging },
] as const;

const CREATE_NAV = [
  { href: "/ai", label: "AI", icon: Bot },
  { href: "/planning", label: "Planning", icon: CalendarClock },
] as const;

// Quick tools in the top bar. Compact tools stay visible on phones; the rest
// appear from the small breakpoint up.
const TOP_TOOLS = [
  {
    href: "/planning",
    label: "Plan workout",
    shortLabel: "Plan",
    icon: CalendarClock,
    intervalsOnly: false,
    compact: true,
  },
  {
    href: "/ai",
    label: "Ask AI",
    shortLabel: "AI",
    icon: Bot,
    intervalsOnly: false,
    compact: true,
  },
  {
    href: "/tools?tool=zones",
    label: "Training zones",
    shortLabel: "Zones",
    icon: Gauge,
    intervalsOnly: true,
    compact: false,
  },
  {
    href: "/tools?tool=predictor",
    label: "Race predictor",
    shortLabel: "Predictor",
    icon: Timer,
    intervalsOnly: true,
    compact: false,
  },
] as const;

const SOON_NAV = [
  { href: "/automation", label: "Automation", icon: Workflow },
  { href: "/messages", label: "Messaging", icon: MessageSquare },
] as const;

export function AppShell({
  children,
  providers,
}: {
  children: React.ReactNode;
  providers: ProviderStatus;
}) {
  const pathname = usePathname();
  const { preferences, setPreference } = usePreferences();
  const collapsed = preferences.sidebarCollapsed;
  const { data: athlete, isPending } = useAthleteProfile(providers.intervals);
  const homeHref = providers.intervals ? "/calendar" : "/insights";
  // The drawer is tied to the path it opened on, so a route change closes it
  // without an effect.
  const [mobileNavPath, setMobileNavPath] = useState<string | null>(null);
  const mobileNavOpen = mobileNavPath === pathname;
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const restoreMenuFocusRef = useRef(false);

  const navItems = [
    ...(providers.intervals ? INTERVALS_NAV : []),
    ...(providers.garmin ? GARMIN_NAV : []),
  ];
  const topTools = TOP_TOOLS.filter(
    (tool) => !tool.intervalsOnly || providers.intervals,
  );
  const drawerItems = [...navItems, ...CREATE_NAV];
  const accountPending = providers.intervals && isPending;
  const external =
    providers.intervals || !providers.garmin
      ? {
          href: "https://intervals.icu",
          label: "Open intervals.icu",
        }
      : {
          href: "https://connect.garmin.com",
          label: "Open Garmin Connect",
        };

  useEffect(() => {
    if (!mobileNavOpen) return;
    closeButtonRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusableSelector =
      'a[href], button:not([disabled]):not([tabindex="-1"]), [tabindex]:not([tabindex="-1"])';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        restoreMenuFocusRef.current = true;
        setMobileNavPath(null);
        return;
      }
      if (event.key !== "Tab") return;
      const container = drawerRef.current;
      if (!container) return;
      const focusable = Array.from(
        container.querySelectorAll<HTMLElement>(focusableSelector),
      ).filter((element) => element.getClientRects().length > 0);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) {
        event.preventDefault();
        return;
      }
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !container.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !container.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [mobileNavOpen]);

  // The menu button sits in an inert container while the drawer is open, so
  // focus returns only after the drawer closes and the page is interactive.
  useEffect(() => {
    if (mobileNavOpen || !restoreMenuFocusRef.current) return;
    restoreMenuFocusRef.current = false;
    menuButtonRef.current?.focus();
  }, [mobileNavOpen]);

  function closeMobileNav() {
    restoreMenuFocusRef.current = true;
    setMobileNavPath(null);
  }

  const isCalendar = pathname === "/calendar";

  return (
    <div className="min-h-dvh bg-background">
      <a
        href="#main"
        className="skip-link"
        inert={mobileNavOpen || undefined}
      >
        Skip to content
      </a>

      <aside
        id="app-sidebar"
        aria-label="Sidebar"
        inert={mobileNavOpen || undefined}
        className={cn(
          "fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-outline bg-surface transition-[width] duration-200 ease-out md:flex",
          collapsed ? "w-[4.5rem]" : "w-56",
        )}
      >
        <div
          className={cn(
            "flex h-14 shrink-0 items-center border-b border-outline",
            collapsed ? "justify-center px-2" : "px-5",
          )}
        >
          <Brand href={homeHref} size={28} compact={collapsed} />
        </div>

        <div
          className={cn(
            "min-h-0 flex-1 overflow-y-auto py-3",
            collapsed ? "px-2" : "px-3",
          )}
        >
          <SidebarNav items={drawerItems} collapsed={collapsed} />

          <div
            className={cn(
              "mt-4 border-t border-outline pt-3",
              collapsed && "mt-3 pt-2.5",
            )}
          >
            {collapsed ? null : (
              <p className="px-2.5 pb-1.5 text-[0.68rem] font-medium text-muted">
                Coming soon
              </p>
            )}
            <SidebarSoonNav items={SOON_NAV} collapsed={collapsed} />
          </div>
        </div>

        <div
          className={cn(
            "shrink-0 border-t border-outline",
            collapsed ? "p-2" : "p-3",
          )}
        >
          <a
            href={external.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={external.label}
            title={external.label}
            className={cn(
              "flex items-center rounded-lg text-xs font-medium text-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface",
              collapsed
                ? "h-12 justify-center"
                : "justify-between gap-2 px-2.5 py-2",
            )}
          >
            {collapsed ? null : external.label}
            <ArrowUpRight
              aria-hidden="true"
              className={cn(
                "shrink-0 transition-[width,height] duration-200",
                collapsed ? "size-5" : "size-3.5",
              )}
              strokeWidth={1.75}
            />
          </a>
        </div>
      </aside>

      <div
        inert={mobileNavOpen || undefined}
        className={cn(
          "flex min-h-dvh flex-col transition-[padding-left] duration-200 ease-out",
          collapsed ? "md:pl-[4.5rem]" : "md:pl-56",
        )}
      >
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-outline bg-[color-mix(in_oklab,var(--surface)_82%,transparent)] px-4 backdrop-blur-md md:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setPreference({ sidebarCollapsed: !collapsed })
              }
              aria-label={collapsed ? "Open sidebar" : "Close sidebar"}
              aria-expanded={!collapsed}
              aria-controls="app-sidebar"
              title={collapsed ? "Open sidebar" : "Close sidebar"}
              className="hidden size-8 shrink-0 place-items-center rounded-lg text-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary md:grid"
            >
              {collapsed ? (
                <PanelLeftOpen
                  aria-hidden="true"
                  className="size-5 transition-transform duration-150"
                  strokeWidth={1.75}
                />
              ) : (
                <PanelLeftClose
                  aria-hidden="true"
                  className="size-4"
                  strokeWidth={1.75}
                />
              )}
            </button>
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setMobileNavPath(pathname)}
              aria-label="Open menu"
              aria-expanded={mobileNavOpen}
              aria-controls="mobile-nav"
              className="-ml-1 grid size-9 shrink-0 place-items-center rounded-lg text-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary md:hidden"
            >
              <Menu
                aria-hidden="true"
                className="size-5"
                strokeWidth={1.75}
              />
            </button>
            <Brand href={homeHref} size={26} className="md:hidden" />
          </div>

          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <nav
              aria-label="Quick tools"
              className="flex items-center gap-0.5 sm:gap-1"
            >
              {topTools.map((tool) => {
                const Icon = tool.icon;
                const active =
                  !tool.href.includes("?") &&
                  isActivePath(pathname, tool.href);
                return (
                  <Link
                    key={tool.href}
                    href={tool.href}
                    aria-label={tool.label}
                    title={tool.label}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-medium transition-[background-color,color,transform] duration-150 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:px-2.5",
                      !tool.compact && "hidden sm:inline-flex",
                      active
                        ? "bg-surface-muted text-on-surface"
                        : "text-muted hover:bg-surface-muted hover:text-on-surface",
                    )}
                  >
                    <Icon
                      aria-hidden="true"
                      className={cn(
                        "size-4 shrink-0",
                        active && "text-primary",
                      )}
                      strokeWidth={1.75}
                    />
                    <span className="hidden lg:inline">
                      {tool.shortLabel}
                    </span>
                  </Link>
                );
              })}
            </nav>
            <span
              aria-hidden="true"
              className="hidden h-5 w-px bg-outline sm:block"
            />
            <AccountMenu
              providers={providers}
              athleteName={athlete?.name}
              pending={accountPending}
            />
          </div>
        </header>

        <main
          id="main"
          className={cn("flex-1", isCalendar && "flex min-h-0 flex-col")}
        >
          {isCalendar ? (
            <div
              key={pathname}
              className="page-enter flex h-[calc(100dvh-7rem-env(safe-area-inset-bottom))] flex-col md:h-[calc(100dvh-3.5rem)]"
            >
              {children}
            </div>
          ) : (
            <div
              key={pathname}
              className="page-enter mx-auto w-full max-w-[1160px] px-4 pb-24 pt-5 sm:px-6 sm:pt-6 md:px-8 md:pb-12 md:pt-7"
            >
              {children}
            </div>
          )}
        </main>
      </div>

      <nav
        aria-label="Primary"
        inert={mobileNavOpen || undefined}
        className="fixed inset-x-0 bottom-0 z-40 border-t border-outline bg-[color-mix(in_oklab,var(--surface)_84%,transparent)] pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        <ul
          className={cn(
            "mx-auto flex items-stretch",
            navItems.length === 1 ? "max-w-xs px-4" : "w-full",
          )}
        >
          {navItems.map((item) => {
            const active = isActivePath(pathname, item.href);
            const Icon = item.icon;
            return (
              <li key={item.href} className="min-w-0 flex-1">
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className="relative flex h-14 w-full min-w-0 flex-col items-center justify-center gap-1 px-0.5 text-center focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-primary"
                >
                  {active ? (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-5 top-0 h-[2px] rounded-b bg-primary"
                    />
                  ) : null}
                  <Icon
                    aria-hidden="true"
                    className={cn(
                      "size-[18px]",
                      active ? "text-primary" : "text-muted",
                    )}
                    strokeWidth={1.75}
                  />
                  <span
                    className={cn(
                      "max-w-full truncate text-[10.5px] leading-none",
                      active
                        ? "font-medium text-on-surface"
                        : "text-muted",
                    )}
                  >
                    {"shortLabel" in item ? item.shortLabel : item.label}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {mobileNavOpen ? (
        <div
          id="mobile-nav"
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          className="fixed inset-0 z-50 md:hidden"
        >
          <button
            type="button"
            aria-label="Close menu"
            tabIndex={-1}
            onClick={closeMobileNav}
            className="backdrop-enter absolute inset-0 bg-[color-mix(in_oklab,var(--on-surface)_26%,transparent)] backdrop-blur-sm"
          />
          <div
            ref={drawerRef}
            className="drawer-enter absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-outline bg-[color-mix(in_oklab,var(--surface)_90%,transparent)] shadow-panel backdrop-blur-xl"
          >
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-outline pl-5 pr-3">
              <Brand href={homeHref} size={28} onClick={closeMobileNav} />
              <button
                ref={closeButtonRef}
                type="button"
                onClick={closeMobileNav}
                aria-label="Close menu"
                className="grid size-9 place-items-center rounded-lg text-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <X
                  aria-hidden="true"
                  className="size-4.5"
                  strokeWidth={1.75}
                />
              </button>
            </div>

            <div className="min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain px-3 py-3">
              <SidebarNav items={drawerItems} onNavigate={closeMobileNav} />

              <div className="mt-4 border-t border-outline pt-3">
                <p className="px-2.5 pb-1.5 text-[0.68rem] font-medium text-muted">
                  Coming soon
                </p>
                <SidebarSoonNav items={SOON_NAV} />
              </div>
            </div>

            <div className="shrink-0 border-t border-outline p-3">
              <a
                href={external.href}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface"
              >
                {external.label}
                <ArrowUpRight
                  aria-hidden="true"
                  className="size-3.5 shrink-0"
                  strokeWidth={1.75}
                />
              </a>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
