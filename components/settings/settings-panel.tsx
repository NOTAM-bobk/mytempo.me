"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { LoaderCircle, RefreshCw } from "lucide-react";
import { AthleteAvatar } from "@/components/app/athlete-avatar";
import { PageHeading } from "@/components/app/page-heading";
import { SignOutButton } from "@/components/app/sign-out-button";
import { usePreferences } from "@/components/providers/preferences-provider";
import { Button } from "@/components/ui/button";
import {
  SegmentedControl,
  type SegmentedOption,
} from "@/components/ui/segmented-control";
import { useAthleteProfile } from "@/hooks/use-athlete";
import { useUnitSystem } from "@/hooks/use-unit-system";
import type { CalendarView, ThemePreference } from "@/lib/prefs";
import {
  formatDistance,
  formatElevation,
  formatPace,
  formatSpeed,
  type UnitSystem,
} from "@/lib/units";

const UNIT_OPTIONS: readonly SegmentedOption<UnitSystem>[] = [
  { value: "metric", label: "Metric" },
  { value: "imperial", label: "Imperial" },
];

const THEME_OPTIONS: readonly SegmentedOption<ThemePreference>[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

const WEEK_START_OPTIONS: readonly SegmentedOption<"1" | "0">[] = [
  { value: "1", label: "Monday" },
  { value: "0", label: "Sunday" },
];

const VIEW_OPTIONS: readonly SegmentedOption<CalendarView>[] = [
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
  { value: "agenda", label: "Agenda" },
];

function SettingRow({
  labelId,
  title,
  description,
  control,
}: {
  labelId: string;
  title: string;
  description: string;
  control: ReactNode;
}) {
  return (
    <div className="grid gap-3 px-5 py-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-8 sm:px-7">
      <div>
        <p id={labelId} className="text-[0.95rem] font-semibold text-on-surface">
          {title}
        </p>
        <p className="mt-1 max-w-md text-sm leading-relaxed text-muted">
          {description}
        </p>
      </div>
      <div className="min-w-0 sm:justify-self-end">{control}</div>
    </div>
  );
}

function PreviewStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-surface-container px-4 py-3.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="tnum mt-1 text-base font-semibold text-on-surface">
        {value}
      </dd>
    </div>
  );
}

export function SettingsPanel() {
  const { preferences, setPreference } = usePreferences();
  const unitSystem = useUnitSystem();
  const {
    data: athlete,
    isPending,
    isError,
    error,
    refetch,
    isFetching,
  } = useAthleteProfile();
  const [retrying, setRetrying] = useState(false);

  async function retryProfile() {
    setRetrying(true);
    try {
      await refetch();
    } finally {
      setRetrying(false);
    }
  }

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeading
        title="Settings"
        description="Your account and the preferences saved on this device."
      />

      <section
        aria-labelledby="account-heading"
        className="rounded-[2rem] border border-outline bg-surface p-5 sm:p-7"
      >
        <h2
          id="account-heading"
          className="display-title text-[1.45rem] text-on-surface"
        >
          Account
        </h2>

        {isPending ? (
          <div
            aria-busy="true"
            aria-label="Loading your account"
            className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between"
          >
            <span className="sr-only">Loading your account...</span>
            <div aria-hidden="true" className="flex items-center gap-4">
              <span className="skeleton block size-14 rounded-full" />
              <div>
                <span className="skeleton block h-4 w-40 rounded-full" />
                <span className="skeleton mt-2 block h-3.5 w-52 rounded-full" />
              </div>
            </div>
            <span
              aria-hidden="true"
              className="skeleton block h-11 w-28 rounded-full"
            />
          </div>
        ) : isError ? (
          <div className="mt-5">
            <p className="text-sm leading-relaxed text-muted">
              {error instanceof Error
                ? error.message
                : "Could not load your profile."}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button onClick={retryProfile} disabled={retrying || isFetching}>
                {retrying || isFetching ? (
                  <LoaderCircle
                    aria-hidden="true"
                    className="size-4 animate-spin"
                  />
                ) : (
                  <RefreshCw aria-hidden="true" className="size-4" />
                )}
                Try again
              </Button>
              <SignOutButton />
            </div>
          </div>
        ) : (
          <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-4">
              <AthleteAvatar name={athlete.name} size="lg" />
              <div className="min-w-0">
                <p className="truncate text-lg font-semibold text-on-surface">
                  {athlete.name}
                </p>
                <p className="mt-0.5 text-sm text-muted">
                  <span className="tnum">{athlete.id}</span> · Connected via
                  intervals.icu
                </p>
              </div>
            </div>
            <SignOutButton className="shrink-0" />
          </div>
        )}
      </section>

      <section
        aria-labelledby="preferences-heading"
        className="rounded-[2rem] border border-outline bg-surface"
      >
        <div className="px-5 pt-5 sm:px-7 sm:pt-7">
          <h2
            id="preferences-heading"
            className="display-title text-[1.45rem] text-on-surface"
          >
            Preferences
          </h2>
          <p className="mt-1 text-sm text-muted">
            Saved in this browser only. Changes apply immediately.
          </p>
        </div>

        <div className="mt-5 divide-y divide-outline border-t border-outline">
          <SettingRow
            labelId="units-label"
            title="Units"
            description="For distance, pace, elevation, and weight. Starts from your intervals.icu profile until you choose."
            control={
              <div className="flex flex-col items-start gap-2 sm:items-end">
                <SegmentedControl
                  name="units"
                  labelledBy="units-label"
                  value={unitSystem}
                  options={UNIT_OPTIONS}
                  onChange={(value) => setPreference({ units: value })}
                />
                {preferences.units !== null ? (
                  <button
                    type="button"
                    onClick={() => setPreference({ units: null })}
                    className="rounded-md text-xs font-medium text-muted underline decoration-outline-strong underline-offset-4 transition-colors hover:text-on-surface hover:decoration-primary"
                  >
                    Use profile default
                  </button>
                ) : (
                  <span className="text-xs text-muted">Profile default</span>
                )}
              </div>
            }
          />

          <SettingRow
            labelId="theme-label"
            title="Theme"
            description="System follows your device's light or dark setting."
            control={
              <SegmentedControl
                name="theme"
                labelledBy="theme-label"
                value={preferences.theme}
                options={THEME_OPTIONS}
                onChange={(value) => setPreference({ theme: value })}
              />
            }
          />

          <SettingRow
            labelId="week-start-label"
            title="First day of week"
            description="Sets the first column in calendar views."
            control={
              <SegmentedControl
                name="firstDayOfWeek"
                labelledBy="week-start-label"
                value={preferences.firstDayOfWeek === 1 ? "1" : "0"}
                options={WEEK_START_OPTIONS}
                onChange={(value) =>
                  setPreference({ firstDayOfWeek: value === "1" ? 1 : 0 })
                }
              />
            }
          />

          <SettingRow
            labelId="calendar-view-label"
            title="Default calendar view"
            description="Week works best on a phone. Month gives a wider picture."
            control={
              <SegmentedControl
                name="defaultCalendarView"
                labelledBy="calendar-view-label"
                value={preferences.defaultCalendarView}
                options={VIEW_OPTIONS}
                onChange={(value) =>
                  setPreference({ defaultCalendarView: value })
                }
              />
            }
          />
        </div>
      </section>

      <section
        aria-labelledby="preview-heading"
        className="rounded-[2rem] border border-outline bg-surface p-5 sm:p-7"
      >
        <div className="flex items-center justify-between gap-4">
          <h2
            id="preview-heading"
            className="display-title text-[1.45rem] text-on-surface"
          >
            Unit preview
          </h2>
          <span className="rounded-full bg-surface-container px-3 py-1 text-xs font-semibold text-muted">
            {unitSystem === "metric" ? "Metric" : "Imperial"}
          </span>
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
          <PreviewStat
            label="10 km run"
            value={formatDistance(10_000, unitSystem)}
          />
          <PreviewStat
            label="Run pace"
            value={formatPace(272, unitSystem)}
          />
          <PreviewStat
            label="500 m climb"
            value={formatElevation(500, unitSystem)}
          />
          <PreviewStat
            label="30 km/h ride"
            value={formatSpeed(8.333_333, unitSystem)}
          />
        </dl>
        <p className="mt-4 text-xs leading-relaxed text-muted">
          Examples show how values will appear across the app. Numbers from
          intervals.icu stay metric until they reach your screen.
        </p>
      </section>

      <p className="px-1 text-xs leading-relaxed text-muted">
        Preferences stay on this device and are never sent to a server. Your
        API key is held only in the encrypted session cookie.{" "}
        <Link
          href="/privacy"
          className="font-medium text-on-surface underline decoration-outline-strong underline-offset-4 hover:decoration-primary"
        >
          Read the privacy note
        </Link>
      </p>
    </div>
  );
}
