"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import {
  Bell,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Settings,
} from "lucide-react";
import { CopyPublicIdButton } from "@/components/account/copy-public-id";
import { AccountNotifications } from "@/components/app/account-notifications";
import { AthleteAvatar } from "@/components/app/athlete-avatar";
import { formatUnreadCount } from "@/components/app/sidebar-nav";
import { SignOutButton } from "@/components/app/sign-out-button";
import { usePreferences } from "@/components/providers/preferences-provider";
import {
  SegmentedControl,
  type SegmentedOption,
} from "@/components/ui/segmented-control";
import { useEquippedBadge } from "@/hooks/use-progress-state";
import {
  useUnreadActivityNotes,
  useUnreadMessageCount,
} from "@/hooks/use-unread";
import { useUnitSystem } from "@/hooks/use-unit-system";
import { writeAccountModeCookie } from "@/lib/account-mode";
import type { AccountInfo } from "@/lib/account/rules";
import type { AccountMode, ThemePreference } from "@/lib/prefs";
import { getBadgeRingTier } from "@/lib/progress/shop";
import type { ProviderStatus } from "@/lib/providers";
import type { UnitSystem } from "@/lib/units";
import { cn } from "@/lib/utils";

const THEME_OPTIONS: readonly SegmentedOption<ThemePreference>[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

const UNIT_OPTIONS: readonly SegmentedOption<UnitSystem>[] = [
  { value: "metric", label: "Metric" },
  { value: "imperial", label: "Imperial" },
];

const ACCOUNT_MODE_OPTIONS: readonly SegmentedOption<AccountMode>[] = [
  { value: "athlete", label: "Athlete" },
  { value: "coach", label: "Coach" },
];

/**
 * Account button in the sidebar footer (or the phone More sheet). The menu
 * opens upward in the sidebar and drops inline in the sheet. It holds the
 * profile, units and theme controls, and sign out.
 */
export function AccountMenu({
  providers,
  athleteName,
  pending,
  account = null,
  placement = "sidebar",
  collapsed = false,
  demo = false,
  onNavigate,
}: {
  providers: ProviderStatus;
  athleteName?: string;
  pending: boolean;
  account?: AccountInfo | null;
  /** Sidebar footer drop-up, or inline panel in the phone More sheet. */
  placement?: "sidebar" | "sheet";
  /** Icon-only sidebar button when the sidebar is collapsed. */
  collapsed?: boolean;
  /** Sample data is read only, so account note requests stay off. */
  demo?: boolean;
  /** Runs before a menu link leaves the page, such as closing the sheet. */
  onNavigate?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"menu" | "notifications">("menu");
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const notificationsButtonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const themeLabelId = `${panelId}-theme`;
  const unitsLabelId = `${panelId}-units`;
  const modeLabelId = `${panelId}-mode`;
  const { preferences, setPreference } = usePreferences();
  const unitSystem = useUnitSystem(providers.intervals);
  const { badgeId, badge } = useEquippedBadge();
  const unreadMessages = useUnreadMessageCount({
    intervals: Boolean(providers.intervals) || demo,
    mytempo: Boolean(account) || demo,
  });
  const { count: unreadNotes } = useUnreadActivityNotes(
    Boolean(account) && !demo,
  );
  const notificationCount = unreadMessages + unreadNotes;
  const inSheet = placement === "sheet";
  const iconOnly = collapsed && !inSheet;

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: PointerEvent) => {
      const root = rootRef.current;
      if (root && !root.contains(event.target as Node)) {
        setOpen(false);
        setView("menu");
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      setView("menu");
      buttonRef.current?.focus();
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const isIntervals = providers.intervals;
  const hasName = Boolean(athleteName);
  const hasConnection = isIntervals || providers.garmin || providers.strava;
  const accountName = account
    ? account.displayName || "Zone2 account"
    : isIntervals
      ? pending && !hasName
        ? ""
        : (athleteName ?? "Account")
      : providers.garmin
        ? "Garmin Connect"
        : "Strava account";
  // The email stays out of the menu; only connection state shows under the
  // name.
  const accountMeta = account
    ? hasConnection
      ? "Connected"
      : null
    : isIntervals
      ? hasName
        ? "Connected"
        : pending
          ? ""
          : "Profile unavailable"
      : "Connected";
  const metaConnected = account ? hasConnection : accountMeta === "Connected";
  const avatarName = account
    ? accountName
    : isIntervals
      ? accountName
      : providers.garmin
        ? "Garmin"
        : "Strava";
  const avatarSeed = account?.publicId ?? avatarName;
  const triggerLabel = `Account menu${accountName ? `: ${accountName}` : ""}`;

  function closeAndNavigate() {
    setOpen(false);
    setView("menu");
    onNavigate?.();
  }

  function toggleOpen() {
    if (open) {
      setOpen(false);
      setView("menu");
    } else {
      setOpen(true);
    }
  }

  function handleBackToMenu() {
    setView("menu");
    window.requestAnimationFrame(() => notificationsButtonRef.current?.focus());
  }

  // Switching mode reloads on that mode's home, so the coach starts on the
  // Today page and the athlete gets their own calendar.
  function handleAccountModeChange(accountMode: AccountMode) {
    if (accountMode === preferences.accountMode) return;
    setPreference({ accountMode });
    writeAccountModeCookie(accountMode);
    window.location.assign(accountMode === "coach" ? "/coach" : "/calendar");
  }

  const panelFrameClass = cn(
    "menu-enter rounded-2xl surface-3d",
    inSheet
      ? "mt-2 w-full overflow-hidden"
      : cn(
          "absolute z-50 max-h-[calc(100dvh-5.5rem)] overflow-y-auto overflow-x-hidden",
          iconOnly
            ? "bottom-0 left-[calc(100%+0.5rem)]"
            : "bottom-[calc(100%+0.375rem)] left-0",
        ),
  );

  const panel = (
    <div
      id={panelId}
      className={cn(
        panelFrameClass,
        inSheet ? null : "w-[17.5rem] max-w-[calc(100vw-2rem)]",
      )}
    >
      <div className="flex items-center gap-3 px-3.5 py-3">
        {pending ? (
          <span className="skeleton block size-9 shrink-0 rounded-full" />
        ) : (
          <AthleteAvatar
            name={avatarName}
            seed={avatarSeed}
            size="md"
            badgeId={badgeId}
          />
        )}
        <div className="min-w-0">
          {pending ? (
            <>
              <span className="skeleton block h-3.5 w-28 rounded-full" />
              <span className="skeleton mt-2 block h-2.5 w-16 rounded-full" />
            </>
          ) : (
            <>
              <p className="truncate text-sm font-medium text-on-surface">
                {accountName}
              </p>
              {accountMeta ? (
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                  <span
                    aria-hidden="true"
                    className={cn(
                      "size-1.5 shrink-0 rounded-full",
                      metaConnected ? "bg-secondary" : "bg-outline-strong",
                    )}
                  />
                  <span className="truncate">{accountMeta}</span>
                </p>
              ) : null}
              {badge ? (
                <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-surface-muted px-2 py-0.5 text-[0.65rem] font-semibold text-muted">
                  <span
                    aria-hidden="true"
                    className="size-1.5 rounded-full"
                    style={{ backgroundColor: badge.color }}
                  />
                  {badge.name} · {getBadgeRingTier(badge.costXp).name}
                </p>
              ) : null}
            </>
          )}
        </div>
      </div>

      {account ? (
        <div className="border-t border-outline px-3.5 py-3">
          <p className="text-[0.7rem] font-medium text-muted">
            Public ID
          </p>
          <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg border border-outline bg-surface-muted/50 py-1 pl-2.5 pr-1">
            <code className="truncate font-mono text-sm font-semibold tracking-wide text-on-surface">
              {account.publicId}
            </code>
            <CopyPublicIdButton publicId={account.publicId} />
          </div>
        </div>
      ) : null}

      <div className="border-t border-outline px-1.5 py-1.5">
        <button
          ref={notificationsButtonRef}
          type="button"
          onClick={() => setView("notifications")}
          className="flex h-9 w-full items-center gap-2.5 rounded-lg px-2 text-[0.8125rem] font-medium text-on-surface transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <Bell
            aria-hidden="true"
            className="size-4 shrink-0 text-muted"
            strokeWidth={1.75}
          />
          <span className="min-w-0 flex-1 text-left">Notifications</span>
          {notificationCount > 0 ? (
            <span className="tnum rounded-full bg-primary px-1.5 py-0.5 text-[0.62rem] font-semibold leading-none text-on-primary">
              {formatUnreadCount(notificationCount)}
              <span className="sr-only">
                {" "}
                {notificationCount === 1 ? "unread item" : "unread items"}
              </span>
            </span>
          ) : null}
          <ChevronRight
            aria-hidden="true"
            className="size-3.5 shrink-0 text-muted"
            strokeWidth={1.75}
          />
        </button>
        <Link
          href="/settings"
          onClick={closeAndNavigate}
          className="flex h-9 items-center gap-2.5 rounded-lg px-2 text-[0.8125rem] font-medium text-on-surface transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <Settings
            aria-hidden="true"
            className="size-4 shrink-0 text-muted"
            strokeWidth={1.75}
          />
          Settings
        </Link>
      </div>

      <div className="space-y-3 border-t border-outline px-3.5 py-3">
        <div className="flex items-center justify-between gap-3">
          <span id={modeLabelId} className="text-xs font-medium text-muted">
            Account
          </span>
          <SegmentedControl
            name="account-mode"
            labelledBy={modeLabelId}
            value={preferences.accountMode}
            options={ACCOUNT_MODE_OPTIONS}
            onChange={handleAccountModeChange}
          />
        </div>
        <div className="flex items-center justify-between gap-3">
          <span id={unitsLabelId} className="text-xs font-medium text-muted">
            Units
          </span>
          <SegmentedControl
            name="account-units"
            labelledBy={unitsLabelId}
            value={unitSystem}
            options={UNIT_OPTIONS}
            onChange={(units) => setPreference({ units })}
          />
        </div>
        <div className="flex items-center justify-between gap-3">
          <span id={themeLabelId} className="text-xs font-medium text-muted">
            Theme
          </span>
          <SegmentedControl
            name="account-theme"
            labelledBy={themeLabelId}
            value={preferences.theme}
            options={THEME_OPTIONS}
            onChange={(theme) => setPreference({ theme })}
          />
        </div>
      </div>

      <div className="border-t border-outline px-1.5 py-1.5">
        <SignOutButton
          variant="ghost"
          size="md"
          className="w-full gap-0"
          buttonClassName="w-full justify-start px-2"
        />
      </div>
    </div>
  );

  return (
    <div ref={rootRef} className="relative min-w-0">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-haspopup="true"
        aria-label={triggerLabel}
        title={iconOnly ? accountName || "Account menu" : undefined}
        onClick={toggleOpen}
        className={cn(
          "flex w-full items-center gap-2.5 overflow-hidden rounded-xl px-2 text-left transition-colors duration-150 hover:bg-[var(--chip)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
          iconOnly ? "h-11" : inSheet ? "py-2" : "min-h-11 py-1.5",
          open && "bg-[var(--chip)]",
        )}
      >
        <span className="relative inline-flex shrink-0">
          {pending ? (
            <span className="skeleton block size-8 shrink-0 rounded-full" />
          ) : (
            <AthleteAvatar
              name={avatarName}
              seed={avatarSeed}
              size="sm"
              badgeId={badgeId}
            />
          )}
        </span>
        <>
          <span
            aria-hidden={iconOnly || undefined}
            className={cn(
              "min-w-0 flex-1 overflow-hidden whitespace-nowrap transition-opacity duration-200 ease-out motion-reduce:transition-none",
              iconOnly ? "opacity-0" : "opacity-100",
            )}
          >
            {pending ? (
                <>
                  <span className="skeleton block h-3.5 w-24 rounded-full" />
                  <span className="skeleton mt-1.5 block h-2.5 w-14 rounded-full" />
                </>
              ) : (
                <>
                  <span className="block truncate text-[0.8125rem] font-medium leading-tight text-on-surface">
                    {accountName}
                  </span>
                  {accountMeta ? (
                    <span className="mt-0.5 flex items-center gap-1.5 text-[0.7rem] leading-none text-muted">
                      <span
                        aria-hidden="true"
                        className={cn(
                          "size-1.5 shrink-0 rounded-full",
                          metaConnected ? "bg-secondary" : "bg-outline-strong",
                        )}
                      />
                      <span className="min-w-0 truncate">{accountMeta}</span>
                    </span>
                  ) : null}
                </>
              )}
            </span>
          {iconOnly ? null : inSheet ? (
            <ChevronDown
              aria-hidden="true"
              className={cn(
                "size-4 shrink-0 text-muted transition-transform duration-150",
                open && "rotate-180",
              )}
              strokeWidth={1.75}
            />
          ) : (
            <ChevronUp
              aria-hidden="true"
              className={cn(
                "size-4 shrink-0 text-muted transition-transform duration-150",
                open && "rotate-180",
              )}
              strokeWidth={1.75}
            />
          )}
        </>
      </button>

      {open ? (
        view === "notifications" ? (
          <div
            id={panelId}
            className={cn(
              panelFrameClass,
              inSheet ? null : "w-[20rem] max-w-[calc(100vw-2rem)]",
            )}
          >
            <AccountNotifications
              intervalsConnected={Boolean(providers.intervals)}
              onBack={handleBackToMenu}
              onNavigate={closeAndNavigate}
            />
          </div>
        ) : (
          panel
        )
      ) : null}
    </div>
  );
}
