"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  CalendarDays,
  Compass,
  HeartPulse,
  List,
  Settings,
} from "lucide-react";
import { AthleteAvatar } from "@/components/app/athlete-avatar";
import { Brand } from "@/components/ui/brand";
import { useAthleteProfile } from "@/hooks/use-athlete";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/activities", label: "Activities", icon: List },
  { href: "/fitness", label: "Fitness", icon: Activity },
  { href: "/wellness", label: "Wellness", icon: HeartPulse },
  { href: "/tools", label: "Tools", icon: Compass },
] as const;

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { data: athlete, isPending } = useAthleteProfile();
  const settingsActive = isActive(pathname, "/settings");

  return (
    <div className="min-h-dvh bg-background">
      <a href="#main" className="skip-link">
        Skip to content
      </a>

      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-outline bg-surface px-3 py-4 md:flex">
        <Brand href="/calendar" size={30} className="px-2" />

        <nav aria-label="Primary" className="mt-6 flex-1">
          <ul className="space-y-0.5">
            {NAV_ITEMS.map((item) => {
              const active = isActive(pathname, item.href);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium transition-colors duration-150",
                      active
                        ? "bg-surface-muted text-on-surface"
                        : "text-muted hover:bg-surface-muted hover:text-on-surface",
                    )}
                  >
                    <Icon
                      aria-hidden="true"
                      className={cn(
                        "size-4 shrink-0",
                        active ? "text-primary" : "text-current",
                      )}
                      strokeWidth={1.75}
                    />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="mt-4 border-t border-outline pt-3">
          <Link
            href="/settings"
            aria-current={settingsActive ? "page" : undefined}
            className={cn(
              "flex items-center gap-2.5 rounded-lg px-2 py-2 transition-colors duration-150",
              settingsActive
                ? "bg-surface-muted"
                : "hover:bg-surface-muted",
            )}
          >
            {isPending ? (
              <span className="skeleton block size-9 shrink-0 rounded-full" />
            ) : (
              <AthleteAvatar name={athlete?.name} size="md" />
            )}
            <span className="min-w-0 flex-1">
              {isPending ? (
                <>
                  <span className="skeleton block h-3.5 w-24 rounded-full" />
                  <span className="skeleton mt-2 block h-3 w-16 rounded-full" />
                </>
              ) : (
                <>
                  <span className="block truncate text-sm font-medium text-on-surface">
                    {athlete?.name ?? "Account settings"}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-muted">
                    {athlete ? "Connected" : "Profile unavailable"}
                  </span>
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
      </aside>

      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-outline bg-background px-4 md:hidden">
        <Brand href="/calendar" size={28} />
        <Link
          href="/settings"
          aria-label="Open settings"
          aria-current={settingsActive ? "page" : undefined}
          className={cn(
            "grid size-9 place-items-center rounded-full",
            settingsActive ? "ring-2 ring-primary ring-offset-2 ring-offset-background" : "",
          )}
        >
          {isPending ? (
            <span className="skeleton block size-8 rounded-full" />
          ) : (
            <AthleteAvatar name={athlete?.name} size="sm" />
          )}
        </Link>
      </header>

      <main id="main" className="md:pl-60">
        <div className="mx-auto w-full max-w-[1040px] px-5 pb-24 pt-5 sm:px-6 sm:pt-7 md:px-8 md:pb-12 md:pt-8">
          {children}
        </div>
      </main>

      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-outline bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <ul className="mx-auto grid max-w-lg grid-cols-5 px-1.5">
          {NAV_ITEMS.map((item) => {
            const active = isActive(pathname, item.href);
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-center"
                >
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
                      "text-[11px] font-medium leading-none",
                      active ? "text-on-surface" : "text-muted",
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
