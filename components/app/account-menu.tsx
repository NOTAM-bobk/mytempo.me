"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, Settings } from "lucide-react";
import { CopyPublicIdButton } from "@/components/account/copy-public-id";
import { AthleteAvatar } from "@/components/app/athlete-avatar";
import { SignOutButton } from "@/components/app/sign-out-button";
import { StreakBadge } from "@/components/app/streak-indicator";
import { usePreferences } from "@/components/providers/preferences-provider";
import { AccentPicker } from "@/components/ui/accent-picker";
import {
  SegmentedControl,
  type SegmentedOption,
} from "@/components/ui/segmented-control";
import {
  useActivityStreak,
  useEquippedBadge,
} from "@/hooks/use-progress-state";
import { useUnitSystem } from "@/hooks/use-unit-system";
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
 * Account button in the top bar. It opens a dropdown with the profile,
 * settings link, theme and accent controls, and sign out.
 */
export function AccountMenu({
  providers,
  athleteName,
  pending,
  account = null,
  showStreak = false,
}: {
  providers: ProviderStatus;
  athleteName?: string;
  pending: boolean;
  account?: AccountInfo | null;
  /** Show the streak number on the avatar when Progress and streaks are on. */
  showStreak?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const themeLabelId = `${panelId}-theme`;
  const accentLabelId = `${panelId}-accent`;
  const unitsLabelId = `${panelId}-units`;
  const modeLabelId = `${panelId}-mode`;
  const { preferences, setPreference } = usePreferences();
  const unitSystem = useUnitSystem(providers.intervals);
  const { badgeId, badge } = useEquippedBadge();
  const streakView = useActivityStreak();
  const streakOn = showStreak && preferences.streakEnabled && !pending;
  const streakDays = streakOn ? streakView.streak.current : 0;

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: PointerEvent) => {
      const root = rootRef.current;
      if (root && !root.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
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
  const accountMeta = account
    ? account.email
    : isIntervals
      ? hasName
        ? "Connected"
        : pending
          ? ""
          : "Profile unavailable"
      : "Connected";
  const metaConnected = account ? hasConnection : accountMeta === "Connected";
  const avatarName = account
    ? accountName || account.email
    : isIntervals
      ? accountName
      : providers.garmin
        ? "Garmin"
        : "Strava";
  const streakLabel =
    streakOn && streakView.ready && streakDays > 0
      ? `. Activity streak: ${streakDays} ${streakDays === 1 ? "day" : "days"}`
      : "";

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-haspopup="true"
        aria-label={`Account menu${streakLabel}`}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          "flex h-10 items-center gap-2 rounded-lg pl-1 pr-1 text-left transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:pr-1.5",
          open && "bg-surface-muted",
        )}
      >
        <span className="relative inline-flex shrink-0">
          {pending ? (
            <span className="skeleton block size-8 shrink-0 rounded-full" />
          ) : (
            <AthleteAvatar name={avatarName} size="sm" badgeId={badgeId} />
          )}
          {streakDays > 0 ? <StreakBadge /> : null}
        </span>
        <span className="hidden min-w-0 sm:block">
          {pending ? (
            <>
              <span className="skeleton block h-3.5 w-24 rounded-full" />
              <span className="skeleton mt-1.5 block h-2.5 w-14 rounded-full" />
            </>
          ) : (
            <>
              <span className="block max-w-[9rem] truncate text-[0.8125rem] font-medium leading-tight text-on-surface">
                {accountName}
              </span>
              {accountMeta ? (
                <span className="mt-0.5 flex items-center gap-1.5 text-[0.7rem] leading-none text-muted">
                  <span
                    aria-hidden="true"
                    className={cn(
                      "size-1.5 rounded-full",
                      metaConnected ? "bg-secondary" : "bg-outline-strong",
                    )}
                  />
                  <span className="max-w-[8rem] truncate">{accountMeta}</span>
                </span>
              ) : null}
            </>
          )}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "hidden size-4 shrink-0 text-muted transition-transform duration-150 sm:block",
            open && "rotate-180",
          )}
          strokeWidth={1.75}
        />
      </button>

      {open ? (
        <div
          id={panelId}
          className="menu-enter absolute right-0 top-[calc(100%+0.375rem)] z-50 w-[17.5rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-outline bg-surface shadow-panel"
        >
          <div className="flex items-center gap-3 px-3.5 py-3">
            {pending ? (
              <span className="skeleton block size-9 shrink-0 rounded-full" />
            ) : (
              <AthleteAvatar name={avatarName} size="md" badgeId={badgeId} />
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
              <p className="text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-muted">
                Public ID
              </p>
              <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg border border-outline bg-surface-muted/50 py-1 pl-2.5 pr-1">
                <code className="truncate font-mono text-sm font-semibold tracking-wide text-on-surface">
                  {account.publicId}
                </code>
                <CopyPublicIdButton publicId={account.publicId} />
              </div>
              <p className="mt-1.5 text-[0.68rem] leading-snug text-muted">
                Share this ID so people can find you in Messages.
              </p>
            </div>
          ) : null}

          <div className="border-t border-outline px-1.5 py-1.5">
            <Link
              href="/settings"
              onClick={() => setOpen(false)}
              className="flex h-9 items-center gap-2.5 rounded-lg px-2 text-[0.8125rem] font-medium text-on-surface transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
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
                onChange={(accountMode) => setPreference({ accountMode })}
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
            <div className="flex items-center justify-between gap-3">
              <span
                id={accentLabelId}
                className="text-xs font-medium text-muted"
              >
                Accent
              </span>
              <AccentPicker
                name="account-accent"
                labelledBy={accentLabelId}
                value={preferences.accent}
                onChange={(accent) => setPreference({ accent })}
                className="-mr-1.5"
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
      ) : null}
    </div>
  );
}
