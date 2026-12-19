"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  ArrowUpRight,
  BatteryCharging,
  Bot,
  CalendarClock,
  CalendarDays,
  Compass,
  HeartPulse,
  List,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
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
  { href: "/fitness", label: "Fitness", icon: Activity },
  { href: "/wellness", label: "Wellness", icon: HeartPulse },
  { href: "/tools", label: "Tools", icon: Compass },
] as const;

const GARMIN_NAV = [
  { href: "/insights", label: "Recovery", icon: BatteryCharging },
] as const;

const SOON_NAV = [
  { href: "/messages", label: "Messaging", icon: MessageSquare },
  { href: "/planning", label: "Planning", icon: CalendarClock },
  { href: "/ai", label: "AI", icon: Bot },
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
  const navItems = [
    ...(providers.intervals ? INTERVALS_NAV : []),
    ...(providers.garmin ? GARMIN_NAV : []),
  ];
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

  return (
    <div className="min-h-dvh bg-background">
      <a href="#main" className="skip-link">
        Skip to content
      </a>

      <aside
        id="app-sidebar"
        aria-label="Sidebar"
        className={cn(
          "fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-outline bg-surface md:flex",
          collapsed ? "w-16" : "w-56",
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
          <SidebarNav items={navItems} collapsed={collapsed} />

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
                ? "h-9 justify-center"
                : "justify-between gap-2 px-2.5 py-2",
            )}
          >
            {collapsed ? null : external.label}
            <ArrowUpRight
              aria-hidden="true"
              className="size-3.5 shrink-0"
              strokeWidth={1.75}
            />
          </a>
        </div>
      </aside>

      <div
        className={cn(
          "flex min-h-dvh flex-col",
          collapsed ? "md:pl-16" : "md:pl-56",
        )}
      >
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-outline bg-surface px-4 md:px-6">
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
                  className="size-4"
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
            <Brand href={homeHref} size={26} className="md:hidden" />
          </div>

          <AccountMenu
            providers={providers}
            athleteName={athlete?.name}
            pending={accountPending}
          />
        </header>

        <main id="main" className="flex-1">
          <div className="mx-auto w-full max-w-[1160px] px-4 pb-24 pt-5 sm:px-6 sm:pt-6 md:px-8 md:pb-12 md:pt-7">
            <div key={pathname} className="page-enter">
              {children}
            </div>
          </div>
        </main>
      </div>

      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-outline bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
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
                    {item.label}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
