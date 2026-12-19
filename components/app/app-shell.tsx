"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  ArrowUpRight,
  BatteryCharging,
  CalendarDays,
  Compass,
  HeartPulse,
  List,
  Settings,
} from "lucide-react";
import { AthleteAvatar } from "@/components/app/athlete-avatar";
import { isActivePath, SidebarNav } from "@/components/app/sidebar-nav";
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

export function AppShell({
  children,
  providers,
}: {
  children: React.ReactNode;
  providers: ProviderStatus;
}) {
  const pathname = usePathname();
  const { data: athlete, isPending } = useAthleteProfile(providers.intervals);
  const settingsActive = isActivePath(pathname, "/settings");
  const homeHref = providers.intervals ? "/calendar" : "/insights";
  const navItems = [
    ...(providers.intervals ? INTERVALS_NAV : []),
    ...(providers.garmin ? GARMIN_NAV : []),
  ];
  const accountPending = providers.intervals && isPending;
  const accountName = providers.intervals
    ? athlete?.name ?? "Account settings"
    : "Garmin Connect";
  const accountMeta = providers.intervals
    ? athlete
      ? "Connected"
      : accountPending
        ? ""
        : "Profile unavailable"
    : "Connected";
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

      <aside className="fixed inset-y-0 left-0 z-40 hidden w-56 flex-col border-r border-outline bg-surface px-3 py-4 md:flex">
        <Brand href={homeHref} size={28} className="px-2" />

        <div className="mt-6 min-h-0 flex-1 overflow-y-auto">
          <SidebarNav items={navItems} />
        </div>

        <div className="mt-4 space-y-2.5">
          <a
            href={external.href}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface"
          >
            {external.label}
            <ArrowUpRight
              aria-hidden="true"
              className="size-3.5 shrink-0"
              strokeWidth={1.75}
            />
          </a>
          <div className="border-t border-outline pt-2.5">
            <Link
              href="/settings"
              aria-current={settingsActive ? "page" : undefined}
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-2 py-2 transition-colors duration-150",
                settingsActive
                  ? "bg-surface-muted"
                  : "hover:bg-surface-muted/60",
              )}
            >
              {accountPending ? (
                <span className="skeleton block size-8 shrink-0 rounded-full" />
              ) : (
                <AthleteAvatar
                  name={providers.intervals ? athlete?.name : "Garmin"}
                  size="sm"
                />
              )}
              <span className="min-w-0 flex-1">
                {accountPending ? (
                  <>
                    <span className="skeleton block h-3.5 w-24 rounded-full" />
                    <span className="skeleton mt-2 block h-3 w-16 rounded-full" />
                  </>
                ) : (
                  <>
                    <span className="block truncate text-[0.8125rem] font-medium text-on-surface">
                      {accountName}
                    </span>
                    {accountMeta ? (
                      <span className="mt-0.5 flex items-center gap-1.5 truncate text-[0.7rem] text-muted">
                        <span
                          aria-hidden="true"
                          className={cn(
                            "size-1.5 rounded-full",
                            accountMeta === "Connected"
                              ? "bg-secondary"
                              : "bg-outline-strong",
                          )}
                        />
                        {accountMeta}
                      </span>
                    ) : null}
                  </>
                )}
              </span>
              <Settings
                aria-hidden="true"
                className="size-4 shrink-0 text-muted"
                strokeWidth={1.75}
              />
            </Link>
          </div>
        </div>
      </aside>

      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-outline bg-surface px-4 md:hidden">
        <Brand href={homeHref} size={26} />
        <Link
          href="/settings"
          aria-label="Open settings"
          aria-current={settingsActive ? "page" : undefined}
          className={cn(
            "grid size-9 place-items-center rounded-full",
            settingsActive
              ? "ring-2 ring-primary ring-offset-2 ring-offset-surface"
              : "",
          )}
        >
          {accountPending ? (
            <span className="skeleton block size-8 rounded-full" />
          ) : (
            <AthleteAvatar
              name={providers.intervals ? athlete?.name : "Garmin"}
              size="sm"
            />
          )}
        </Link>
      </header>

      <main id="main" className="md:pl-56">
        <div className="mx-auto w-full max-w-[1160px] px-4 pb-24 pt-5 sm:px-6 sm:pt-6 md:px-8 md:pb-12 md:pt-7">
          <div key={pathname} className="page-enter">
            {children}
          </div>
        </div>
      </main>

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
