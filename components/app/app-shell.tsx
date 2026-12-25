"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Bot,
  Brain,
  CalendarCheck,
  CalendarDays,
  ChevronRight,
  ClipboardList,
  Dumbbell,
  Ellipsis,
  Footprints,
  MessagesSquare,
  PanelLeftClose,
  PanelLeftOpen,
  TrendingUp,
  Trophy,
  Users,
  UsersRound,
  Workflow,
  Wrench,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { AccountMenu } from "@/components/app/account-menu";
import { AppWalkthrough } from "@/components/app/app-walkthrough";
import { NotificationWatcher } from "@/components/app/notification-watcher";
import { ScrollEdgeBlur } from "@/components/app/scroll-edge-blur";
import { CoachRequestBanner } from "@/components/coach/coach-request-banner";
import { PlannedAutomationWatcher } from "@/components/automation/planned-automation-watcher";
import { StravaAutomationWatcher } from "@/components/automation/strava-automation-watcher";
import { TopProgressBar } from "@/components/app/top-progress-bar";
import {
  formatUnreadCount,
  isActivePath,
  SidebarNav,
} from "@/components/app/sidebar-nav";
import { usePreferences } from "@/components/providers/preferences-provider";
import { Mascot } from "@/components/ui/mascot";
import { PullRefreshIndicator } from "@/components/ui/pull-refresh-indicator";
import { athleteQueryKey, useAthleteProfile } from "@/hooks/use-athlete";
import { usePullToRefresh } from "@/hooks/use-pull-to-refresh";
import {
  useUnreadActivityNotes,
  useUnreadMessageCount,
} from "@/hooks/use-unread";
import type { AccountInfo } from "@/lib/account/rules";
import { isNavItemHidden } from "@/lib/nav";
import { isNavItemId, type NavItemId } from "@/lib/prefs";
import type { ProviderStatus } from "@/lib/providers";
import { cn } from "@/lib/utils";

type CoachNavId =
  | "athletes"
  | "coach-today"
  | "coach-calendar"
  | "clubs"
  | "workout-library";

type ShellNavItem = {
  id: NavItemId | CoachNavId;
  href: string;
  label: string;
  shortLabel?: string;
  icon: LucideIcon;
  /** Extra text shown in the collapsed sidebar tooltip. */
  description?: string;
  /** Data source the page reads. Pages show a connect prompt without it. */
  requires?: "intervals" | "garmin" | "progress" | "messages";
  /** Shown in the phone bottom bar. Other items sit in the phone More sheet. */
  phoneBar?: boolean;
  /** Small tag at the end of the row, such as "Soon". */
  badge?: string;
  /** Unread count shown as a number badge on the row or icon. */
  count?: number;
  /** Match the path exactly, for section home routes like /coach. */
  exact?: boolean;
};

/**
 * Sidebar order, top to bottom: plan and log training first, then helpers.
 * The phone bottom bar takes the `phoneBar` items in this order, and the
 * phone More sheet takes the rest in this order.
 */
const SHELL_NAV: readonly ShellNavItem[] = [
  {
    id: "calendar",
    href: "/calendar",
    label: "Calendar",
    icon: CalendarDays,
    requires: "intervals",
    phoneBar: true,
  },
  {
    id: "activities",
    href: "/activities",
    label: "Activities",
    icon: Footprints,
    requires: "intervals",
    phoneBar: true,
  },
  {
    id: "planning",
    href: "/planning",
    label: "Planning",
    icon: ClipboardList,
    phoneBar: true,
  },
  {
    id: "fitness",
    href: "/fitness",
    label: "Fitness & wellness",
    shortLabel: "Fitness",
    icon: TrendingUp,
    requires: "intervals",
    phoneBar: true,
  },
  {
    id: "progress",
    href: "/progress",
    label: "Progress",
    icon: Trophy,
    description: "Compliance, Athlete Profile, Quests & Achievements",
    requires: "progress",
    phoneBar: true,
  },
  {
    id: "messages",
    href: "/messages",
    label: "Messages",
    icon: MessagesSquare,
    requires: "messages",
  },
  {
    id: "ai",
    href: "/ai",
    label: "AI Coach",
    icon: Bot,
  },
  {
    id: "brain",
    href: "/brain",
    label: "Athlete Brain",
    shortLabel: "Brain",
    icon: Brain,
    description: "Facts and notes the site, AI, and you keep about you",
  },
  {
    id: "automation",
    href: "/automation",
    label: "Automation",
    icon: Workflow,
  },
  {
    id: "tools",
    href: "/tools",
    label: "Tools",
    icon: Wrench,
    requires: "intervals",
  },
];

/**
 * Coach mode sidebar: Today's overview first, then the calendar, athletes,
 * clubs (coming soon), the coach workout library, and messages. The phone
 * bar keeps the four daily pages; workouts and clubs sit in More.
 */
const COACH_NAV: readonly ShellNavItem[] = [
  {
    id: "coach-today",
    href: "/coach",
    label: "Today",
    icon: CalendarCheck,
    phoneBar: true,
    exact: true,
  },
  {
    id: "coach-calendar",
    href: "/coach/calendar",
    label: "Calendar",
    icon: CalendarDays,
    phoneBar: true,
  },
  {
    id: "athletes",
    href: "/athletes",
    label: "Athletes",
    icon: Users,
    phoneBar: true,
  },
  {
    id: "clubs",
    href: "/clubs",
    label: "Clubs",
    icon: UsersRound,
    badge: "Paid",
  },
  {
    id: "workout-library",
    href: "/workout-library",
    label: "Workout library",
    shortLabel: "Workouts",
    icon: Dumbbell,
  },
  {
    id: "messages",
    href: "/messages",
    label: "Messages",
    icon: MessagesSquare,
    requires: "messages",
    phoneBar: true,
  },
];

export function AppShell({
  children,
  providers,
  stravaSession = null,
  demo = false,
  account = null,
}: {
  children: React.ReactNode;
  providers: ProviderStatus;
  stravaSession?: { athleteId: string; connectedAt: number } | null;
  demo?: boolean;
  account?: AccountInfo | null;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { preferences, setPreference } = usePreferences();
  const collapsed = preferences.sidebarCollapsed;
  const { data: athlete, isPending } = useAthleteProfile(providers.intervals);
  const isCoachMode = preferences.accountMode === "coach";
  const unreadMessages = useUnreadMessageCount({
    intervals: Boolean(providers.intervals) || demo,
    mytempo: Boolean(account) || demo,
  });
  const { count: unreadNotes } = useUnreadActivityNotes(
    Boolean(account) && !demo,
  );
  const homeHref = isCoachMode
    ? "/coach"
    : providers.intervals
      ? "/calendar"
      : providers.garmin
        ? "/fitness"
        : providers.strava
          ? "/automation"
          : account
            ? "/settings"
            : "/automation";
  // The More sheet holds the pages that are not in the phone tab bar.
  // It closes on link click, Escape, backdrop click, or a resize to desktop.
  const [moreOpen, setMoreOpen] = useState(false);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const restoreMoreFocusRef = useRef(false);
  const sidebarScrollRef = useRef<HTMLDivElement>(null);

  // Pulling down inside the sidebar (or the phone More sheet) refreshes what
  // the sidebar shows: the athlete profile and the account data from the
  // server. Other pages keep their own data and are not reloaded.
  function handleSidebarRefresh() {
    const tasks: Array<Promise<unknown>> = [];
    if (providers.intervals) {
      tasks.push(queryClient.invalidateQueries({ queryKey: athleteQueryKey }));
    }
    router.refresh();
    return Promise.all(tasks);
  }

  const sidebarPull = usePullToRefresh(sidebarScrollRef, handleSidebarRefresh);
  const sheetPull = usePullToRefresh(sheetRef, handleSidebarRefresh, moreOpen);

  const showNavItem = (id: ShellNavItem["id"]) =>
    isNavItemId(id) ? !isNavItemHidden(preferences, id) : true;
  // Every page shows for every connection type. Pages whose data source is
  // missing open to a connect prompt instead of hiding from the sidebar.
  const isShellNavAvailable = (item: ShellNavItem) =>
    item.requires === "progress" ? preferences.progressEnabled : true;
  const sidebarItems = (isCoachMode ? COACH_NAV : SHELL_NAV)
    .filter((item) => isShellNavAvailable(item) && showNavItem(item.id))
    .map((item) => ({
      ...item,
      tourId: item.id,
      count:
        item.id === "messages"
          ? unreadMessages
          : item.id === "activities"
            ? unreadNotes
            : 0,
    }));
  const navItems = sidebarItems.filter((item) => item.phoneBar);
  const moreItems = sidebarItems.filter((item) => !item.phoneBar);
  const moreUnread = moreItems.reduce((sum, item) => sum + (item.count ?? 0), 0);
  const isItemActive = (item: ShellNavItem) =>
    item.exact ? pathname === item.href : isActivePath(pathname, item.href);
  const moreActive = moreItems.some(isItemActive);
  // Keep More always reachable, even when every other phone tab is hidden.
  const tabCount = navItems.length + 1;
  const accountPending = providers.intervals && isPending;

  useEffect(() => {
    if (!moreOpen) return;
    closeButtonRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusableSelector =
      'a[href], button:not([disabled]):not([tabindex="-1"]), [tabindex]:not([tabindex="-1"])';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        restoreMoreFocusRef.current = true;
        setMoreOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const container = sheetRef.current;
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
    const desktop = window.matchMedia("(min-width: 768px)");
    const onDesktop = (event: MediaQueryListEvent) => {
      if (event.matches) setMoreOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    desktop.addEventListener("change", onDesktop);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      desktop.removeEventListener("change", onDesktop);
      document.body.style.overflow = previousOverflow;
    };
  }, [moreOpen]);

  // The More tab sits in an inert bar while the sheet is open, so focus
  // returns only after the sheet closes and the page is interactive again.
  useEffect(() => {
    if (moreOpen || !restoreMoreFocusRef.current) return;
    restoreMoreFocusRef.current = false;
    moreButtonRef.current?.focus();
  }, [moreOpen]);

  function closeMore() {
    restoreMoreFocusRef.current = true;
    setMoreOpen(false);
  }

  const isCalendar = pathname === "/calendar";
  const isAi = pathname === "/ai";
  const isMessages = pathname === "/messages";
  const isBrain = pathname === "/brain";

  return (
    <div className="stage-glow min-h-dvh">
      <TopProgressBar />
      <NotificationWatcher
        enabled={providers.intervals || providers.garmin}
      />
      {providers.intervals && !demo ? (
        <PlannedAutomationWatcher intervalsConnected />
      ) : null}
      {providers.strava && stravaSession ? (
        <StravaAutomationWatcher
          athleteId={stravaSession.athleteId}
          connectedAt={stravaSession.connectedAt}
          intervalsConnected={providers.intervals}
          aiAvailable={providers.ai}
        />
      ) : null}
      <a
        href="#main"
        className="skip-link"
        inert={moreOpen || undefined}
      >
        Skip to content
      </a>

      <aside
        id="app-sidebar"
        aria-label="Sidebar"
        inert={moreOpen || undefined}
        className={cn(
          "surface-3d fixed inset-y-2 left-2 z-40 hidden flex-col overflow-visible rounded-3xl transition-[width] duration-200 ease-out motion-reduce:transition-none md:flex",
          collapsed ? "w-16" : "w-56",
        )}
      >
        <div
          className={cn(
            "flex shrink-0 items-center gap-2 pb-2 pt-3",
            collapsed ? "flex-col items-center justify-center px-0" : "pl-3 pr-3.5",
          )}
        >
          {collapsed ? (
            <Link
              href={homeHref}
              aria-label="zone2.fyi home"
              title="zone2.fyi home"
              className="mx-auto inline-flex size-12 shrink-0 items-center justify-center rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <Mascot
                bare
                pose="run"
                size={48}
                className="pointer-events-none block shrink-0 opacity-95"
              />
            </Link>
          ) : (
            <>
              {!isCoachMode ? (
                <Mascot
                  bare
                  pose="run"
                  size={48}
                  className="pointer-events-none shrink-0 -rotate-6 opacity-90"
                />
              ) : null}
              <div className="relative z-10 flex min-w-0 flex-1 items-center justify-end gap-2">
                <Link
                  href={homeHref}
                  aria-label="zone2.fyi home"
                  className="inline-flex shrink-0 items-center rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
                >
                  <span className="wordmark whitespace-nowrap text-[1.15rem] leading-none text-on-surface">
                    zone2.fyi
                  </span>
                </Link>
                {isCoachMode ? (
                  <span
                    title="Coach mode"
                    className="inline-flex h-6 shrink-0 items-center rounded-full bg-primary-container px-2.5 text-[0.7rem] font-semibold leading-none text-on-primary-container"
                  >
                    Coach
                  </span>
                ) : null}
              </div>
            </>
          )}
        </div>

        <div
          ref={sidebarScrollRef}
          className="relative z-10 min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-1.5 pb-3 pt-2"
        >
          <PullRefreshIndicator
            phase={sidebarPull.phase}
            distance={sidebarPull.distance}
            compact={collapsed}
          />
          <span role="status" className="sr-only">
            {sidebarPull.phase === "refreshing" ? "Refreshing sidebar" : ""}
          </span>
          <SidebarNav items={sidebarItems} collapsed={collapsed} />
        </div>

        <div className="shrink-0 border-t border-[var(--bevel-ring)] p-1">
          <div className="flex flex-col gap-1">
            <AccountMenu
              providers={providers}
              athleteName={athlete?.name}
              pending={accountPending}
              account={account}
              collapsed={collapsed}
              demo={demo}
            />
            <button
              type="button"
              onClick={() => setPreference({ sidebarCollapsed: !collapsed })}
              aria-label={collapsed ? "Open sidebar" : "Close sidebar"}
              aria-expanded={!collapsed}
              aria-controls="app-sidebar"
              title={collapsed ? "Open sidebar" : "Close sidebar"}
              className={cn(
                "flex h-11 w-full items-center gap-2 overflow-hidden rounded-xl text-sm font-medium text-muted transition-colors duration-150 hover:bg-[var(--chip)] hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                collapsed ? "justify-center px-0" : "px-3.5",
              )}
            >
              {collapsed ? (
                <PanelLeftOpen
                  aria-hidden="true"
                  className="size-5 shrink-0"
                  strokeWidth={1.75}
                />
              ) : (
                <PanelLeftClose
                  aria-hidden="true"
                  className="size-5 shrink-0"
                  strokeWidth={1.75}
                />
              )}
              {collapsed ? null : (
                <span className="min-w-0 whitespace-nowrap text-left">
                  Close sidebar
                </span>
              )}
            </button>
          </div>
        </div>
      </aside>

      <div
        inert={moreOpen || undefined}
        className={cn(
          "flex min-h-dvh flex-col transition-[padding-left] duration-200 ease-out",
          collapsed ? "md:pl-[5rem]" : "md:pl-[15rem]",
        )}
      >
        <main
          id="main"
          tabIndex={-1}
          className={cn(
            "flex-1 pt-[env(safe-area-inset-top)]",
            (isCalendar || isAi || isMessages || isBrain) &&
              "flex min-h-0 flex-col",
          )}
        >
          <CoachRequestBanner enabled={Boolean(account) && !demo} />
          {isCalendar ? (
            <div
              key={pathname}
              className="page-enter flex h-[calc(100dvh-4.5rem-env(safe-area-inset-bottom)-env(safe-area-inset-top))] flex-col md:mx-2 md:my-2 md:h-[calc(100dvh-1rem-env(safe-area-inset-top))] md:overflow-hidden md:rounded-3xl md:bg-surface"
            >
              {children}
            </div>
          ) : isAi || isMessages || isBrain ? (
            <div
              key={pathname}
              className="page-enter flex h-[calc(100dvh-4.5rem-env(safe-area-inset-bottom)-env(safe-area-inset-top))] min-h-0 flex-col overflow-hidden md:mx-2 md:my-2 md:h-[calc(100dvh-1rem-env(safe-area-inset-top))] md:rounded-3xl md:bg-surface md:shadow-panel"
            >
              {children}
            </div>
          ) : (
            <>
              <ScrollEdgeBlur key={pathname} />
              <div
                key={pathname}
                className="page-enter mx-auto w-full max-w-[1160px] px-4 pb-24 pt-5 sm:px-6 sm:pt-6 md:px-8 md:pb-12 md:pt-7"
              >
                {children}
              </div>
            </>
          )}
        </main>
      </div>

      <nav
          aria-label="Primary"
          inert={moreOpen || undefined}
          className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] md:hidden"
        >
          <ul
            className={cn(
              "tabbar-3d mx-auto flex items-stretch rounded-[1.75rem] backdrop-blur-xl",
              tabCount === 1 ? "max-w-xs px-4" : "w-full",
            )}
          >
            {navItems.map((item) => {
              const active = isItemActive(item);
              const Icon = item.icon;
              return (
                <li key={item.href} className="min-w-0 flex-1">
                  <Link
                    href={item.href}
                    data-tour={`phone-nav-${item.id}`}
                    aria-current={active ? "page" : undefined}
                    className="group relative flex h-16 w-full min-w-0 flex-col items-center justify-center gap-1 px-0 text-center focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    {active ? (
                      <span
                        aria-hidden="true"
                        className="chip-3d absolute inset-x-1.5 inset-y-1.5 rounded-[1.25rem]"
                      />
                    ) : null}
                    <span className="relative grid shrink-0 place-items-center">
                      <Icon
                        aria-hidden="true"
                        className={cn(
                          "size-5 shrink-0",
                          active ? "text-primary" : "text-muted",
                        )}
                        strokeWidth={active ? 2 : 1.75}
                      />
                      {item.count && item.count > 0 ? (
                        <span
                          aria-hidden="true"
                          className="tnum absolute -right-2.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[0.6rem] font-semibold leading-none text-on-primary ring-2 ring-[var(--surface)]"
                        >
                          {formatUnreadCount(item.count)}
                        </span>
                      ) : null}
                    </span>
                    <span
                      className={cn(
                        "relative max-w-full truncate text-[11px] leading-none max-[339px]:sr-only",
                        active
                          ? "font-medium text-on-surface"
                          : "text-muted",
                      )}
                    >
                      {"shortLabel" in item ? item.shortLabel : item.label}
                    </span>
                    {item.count && item.count > 0 ? (
                      <span className="sr-only">
                        , {formatUnreadCount(item.count)} unread
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
            <li className="min-w-0 flex-1">
                <button
                  ref={moreButtonRef}
                  type="button"
                  data-tour="phone-more"
                  onClick={() => setMoreOpen(true)}
                  aria-haspopup="dialog"
                  aria-expanded={moreOpen}
                  aria-controls="mobile-more"
                  className="group relative flex h-16 w-full min-w-0 flex-col items-center justify-center gap-1 px-0 text-center focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring"
                >
                  {moreActive ? (
                    <span
                      aria-hidden="true"
                      className="chip-3d absolute inset-x-1.5 inset-y-1.5 rounded-[1.25rem]"
                    />
                  ) : null}
                  <span className="relative grid shrink-0 place-items-center">
                    <Ellipsis
                      aria-hidden="true"
                      className={cn(
                        "size-5 shrink-0",
                        moreActive ? "text-primary" : "text-muted",
                      )}
                      strokeWidth={moreActive ? 2 : 1.75}
                    />
                    {moreUnread > 0 ? (
                      <span
                        aria-hidden="true"
                        className="tnum absolute -right-2.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[0.6rem] font-semibold leading-none text-on-primary ring-2 ring-[var(--surface)]"
                      >
                        {formatUnreadCount(moreUnread)}
                      </span>
                    ) : null}
                  </span>
                  <span
                    className={cn(
                      "relative max-w-full truncate text-[11px] leading-none max-[339px]:sr-only",
                      moreActive
                        ? "font-medium text-on-surface"
                        : "text-muted",
                    )}
                  >
                    More
                  </span>
                  {moreUnread > 0 ? (
                    <span className="sr-only">, {moreUnread} unread</span>
                  ) : null}
                </button>
              </li>
          </ul>
      </nav>

      {moreOpen ? (
        <div
          id="mobile-more"
          role="dialog"
          aria-modal="true"
          aria-label="More pages"
          className="fixed inset-0 z-50 md:hidden"
        >
          <button
            type="button"
            aria-label="Close menu"
            tabIndex={-1}
            onClick={closeMore}
            className="backdrop-enter absolute inset-0 bg-[color-mix(in_oklab,var(--on-surface)_26%,transparent)] backdrop-blur-sm"
          />
          <div
            ref={sheetRef}
            className="sheet-panel surface-3d absolute inset-x-0 bottom-0 max-h-[calc(100dvh-1rem)] overflow-y-auto overscroll-contain rounded-t-3xl px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-2 shadow-panel"
          >
            <PullRefreshIndicator
              phase={sheetPull.phase}
              distance={sheetPull.distance}
            />
            <span role="status" className="sr-only">
              {sheetPull.phase === "refreshing" ? "Refreshing menu" : ""}
            </span>
            <div
              aria-hidden="true"
              className="mx-auto mb-1 h-1 w-10 rounded-full bg-outline"
            />
            <div className="flex items-center justify-between pb-1">
              <h2 className="text-sm font-semibold text-on-surface">More</h2>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={closeMore}
                aria-label="Close menu"
                className="chip-3d grid size-9 place-items-center text-muted transition-colors duration-150 hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <X
                  aria-hidden="true"
                  className="size-4.5"
                  strokeWidth={1.75}
                />
              </button>
            </div>
            <div
              className={cn(
                "pb-2",
                moreItems.length > 0 && "border-b border-outline",
              )}
            >
              <AccountMenu
                providers={providers}
                athleteName={athlete?.name}
                pending={accountPending}
                account={account}
                placement="sheet"
                demo={demo}
                onNavigate={closeMore}
              />
            </div>
            <nav aria-label="More pages" className="pt-1">
              <ul role="list" className="flex list-none flex-col gap-0.5">
                {moreItems.map((item) => {
                  const active = isItemActive(item);
                  const Icon = item.icon;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={closeMore}
                        aria-current={active ? "page" : undefined}
                        className="flex h-12 items-center gap-3 rounded-xl px-3 text-sm font-medium text-on-surface transition-colors duration-150 hover:bg-[var(--chip)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      >
                        <Icon
                          aria-hidden="true"
                          className={cn(
                            "size-5 shrink-0",
                            active ? "text-primary" : "text-muted",
                          )}
                          strokeWidth={active ? 2 : 1.75}
                        />
                        <span className="min-w-0 flex-1 truncate">
                          {item.label}
                        </span>
                        {item.count && item.count > 0 ? (
                          <span
                            aria-hidden="true"
                            className="tnum grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-primary px-1.5 text-[0.65rem] font-semibold leading-none text-on-primary"
                          >
                            {formatUnreadCount(item.count)}
                          </span>
                        ) : null}
                        {item.count && item.count > 0 ? (
                          <span className="sr-only">
                            , {formatUnreadCount(item.count)} unread
                          </span>
                        ) : null}
                        <ChevronRight
                          aria-hidden="true"
                          className="size-4 shrink-0 text-muted"
                          strokeWidth={1.75}
                        />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
          </div>
        </div>
      ) : null}

      <AppWalkthrough />
    </div>
  );
}
