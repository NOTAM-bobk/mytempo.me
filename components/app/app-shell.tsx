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

      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[248px] flex-col border-r border-outline bg-surface/80 px-4 py-5 backdrop-blur-xl md:flex">
        <Brand href="/calendar" size={34} className="px-2" />

        <nav aria-label="Primary" className="mt-8 flex-1">
          <ul className="space-y-1.5">
            {NAV_ITEMS.map((item) => {
              const active = isActive(pathname, item.href);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group flex items-center gap-3 rounded-2xl px-3 py-2.5 text-[0.94rem] font-medium transition-colors duration-150",
                      active
                        ? "bg-primary-container text-on-primary-container"
                        : "text-muted hover:bg-surface-container hover:text-on-surface",
                    )}
                  >
                    <span
                      className={cn(
                        "grid size-8 place-items-center rounded-xl transition-colors duration-150",
                        active
                          ? "bg-primary text-on-primary"
                          : "bg-surface-container text-muted group-hover:text-on-surface",
                      )}
                    >
                      <Icon
                        aria-hidden="true"
                        className="size-[1.1rem]"
                        strokeWidth={active ? 2.2 : 1.8}
                      />
                    </span>
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="mt-4 border-t border-outline pt-4">
          <Link
            href="/settings"
            aria-current={settingsActive ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-2xl px-2.5 py-2.5 transition-colors duration-150",
              settingsActive
                ? "bg-primary-container/70"
                : "hover:bg-surface-container",
            )}
          >
            {isPending ? (
              <span className="skeleton block size-10 shrink-0 rounded-full" />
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
                  <span className="block truncate text-sm font-semibold text-on-surface">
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
            />
          </Link>
        </div>
      </aside>

      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-outline bg-surface/80 px-4 backdrop-blur-xl md:hidden">
        <Brand href="/calendar" size={30} />
        <Link
          href="/settings"
          aria-label="Open settings"
          aria-current={settingsActive ? "page" : undefined}
          className={cn(
            "grid size-10 place-items-center rounded-full transition-colors",
            settingsActive
              ? "ring-2 ring-primary ring-offset-2 ring-offset-surface"
              : "hover:bg-surface-container",
          )}
        >
          {isPending ? (
            <span className="skeleton block size-8 rounded-full" />
          ) : (
            <AthleteAvatar name={athlete?.name} size="sm" />
          )}
        </Link>
      </header>

      <main id="main" className="md:pl-[248px]">
        <div className="mx-auto w-full max-w-[1120px] px-4 pb-28 pt-5 sm:px-6 sm:pt-7 md:px-8 md:pb-12 md:pt-8">
          {children}
        </div>
      </main>

      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-outline bg-surface/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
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
                  className="group flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-2xl px-1 py-2 text-center"
                >
                  <span
                    className={cn(
                      "grid h-7 w-12 place-items-center rounded-full transition-colors duration-150",
                      active
                        ? "bg-primary-container text-on-primary-container"
                        : "text-muted group-hover:text-on-surface",
                    )}
                  >
                    <Icon
                      aria-hidden="true"
                      className="size-[1.15rem]"
                      strokeWidth={active ? 2.2 : 1.8}
                    />
                  </span>
                  <span
                    className={cn(
                      "text-[0.68rem] font-semibold leading-none",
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
