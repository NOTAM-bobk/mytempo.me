"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  ArrowUpRight,
  CalendarDays,
  Compass,
  HeartPulse,
  List,
  Settings,
} from "lucide-react";
import { LayoutGroup, motion } from "motion/react";
import { AthleteAvatar } from "@/components/app/athlete-avatar";
import ClickSpark from "@/components/reactbits/click-spark";
import { isActivePath, ProximityNav } from "@/components/app/proximity-nav";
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

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { data: athlete, isPending } = useAthleteProfile();
  const settingsActive = isActivePath(pathname, "/settings");

  return (
    <ClickSpark
      className="min-h-dvh bg-background"
      sparkColor={["#2bb8a6", "#ff8a5c"]}
      sparkCount={6}
      sparkSize={7}
      sparkRadius={22}
      sparkWidth={1.5}
      duration={440}
      randomness={0.3}
    >
      <a href="#main" className="skip-link">
        Skip to content
      </a>

      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-outline bg-surface px-3.5 py-5 md:flex">
        <Brand href="/calendar" size={32} className="px-2" />

        <div className="mt-7 min-h-0 flex-1 overflow-y-auto">
          <p className="px-3 pb-2 text-xs font-medium text-faint">Training</p>
          <ProximityNav items={NAV_ITEMS} />
        </div>

        <div className="mt-4 space-y-3">
          <a
            href="https://intervals.icu"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-medium text-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface"
          >
            Open intervals.icu
            <ArrowUpRight
              aria-hidden="true"
              className="size-3.5 shrink-0"
              strokeWidth={1.8}
            />
          </a>
          <div className="border-t border-outline pt-3">
            <Link
              href="/settings"
              aria-current={settingsActive ? "page" : undefined}
              className={cn(
                "flex items-center gap-2.5 rounded-xl border px-2.5 py-2 transition-colors duration-150",
                settingsActive
                  ? "border-outline bg-surface-muted"
                  : "border-transparent hover:bg-surface-muted",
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
                    <span className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-muted">
                      <span
                        aria-hidden="true"
                        className={cn(
                          "size-1.5 rounded-full",
                          athlete ? "bg-secondary" : "bg-outline-strong",
                        )}
                      />
                      {athlete ? "Connected" : "Profile unavailable"}
                    </span>
                  </>
                )}
              </span>
              <Settings
                aria-hidden="true"
                className="size-4 shrink-0 text-muted"
                strokeWidth={1.8}
              />
            </Link>
          </div>
        </div>
      </aside>

      <header className="glass-bar sticky top-0 z-30 flex h-14 items-center justify-between border-b border-outline px-4 md:hidden">
        <Brand href="/calendar" size={28} />
        <Link
          href="/settings"
          aria-label="Open settings"
          aria-current={settingsActive ? "page" : undefined}
          className={cn(
            "grid size-9 place-items-center rounded-full",
            settingsActive
              ? "ring-2 ring-primary ring-offset-2 ring-offset-background"
              : "",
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
        <div className="mx-auto w-full max-w-[1120px] px-4 pb-28 pt-5 sm:px-6 sm:pt-7 md:px-8 md:pb-14 md:pt-8">
          <div key={pathname} className="page-enter">
            {children}
          </div>
        </div>
      </main>

      <LayoutGroup id="primary-mobile">
        <nav
          aria-label="Primary"
          className="fixed inset-x-3 bottom-3 z-40 pb-[env(safe-area-inset-bottom)] md:hidden"
        >
          <ul className="glass-bar mx-auto grid max-w-lg grid-cols-5 gap-0.5 rounded-2xl border border-outline p-1.5 shadow-lift">
            {NAV_ITEMS.map((item) => {
              const active = isActivePath(pathname, item.href);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className="relative flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    {active ? (
                      <motion.span
                        aria-hidden="true"
                        layoutId="primary-mobile-pill"
                        className="absolute inset-0 rounded-xl bg-primary-container/80"
                        transition={{ type: "spring", stiffness: 460, damping: 36 }}
                      />
                    ) : null}
                    <Icon
                      aria-hidden="true"
                      className={cn(
                        "relative z-10 size-[18px]",
                        active ? "text-primary" : "text-muted",
                      )}
                      strokeWidth={1.8}
                    />
                    <span
                      className={cn(
                        "relative z-10 text-[11px] font-medium leading-none",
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
      </LayoutGroup>
    </ClickSpark>
  );
}
