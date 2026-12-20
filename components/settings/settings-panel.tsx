"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Code2, ExternalLink, LoaderCircle, RefreshCw } from "lucide-react";
import { AthleteAvatar } from "@/components/app/athlete-avatar";
import { SignOutButton } from "@/components/app/sign-out-button";
import { ComingSoonSources } from "@/components/connect/coming-soon-sources";
import { usePreferences } from "@/components/providers/preferences-provider";
import {
  AddConnectionForm,
  RemoveConnectionButton,
} from "@/components/settings/connection-forms";
import { ProfileIconSettings } from "@/components/settings/profile-icon-settings";
import { AccentPicker } from "@/components/ui/accent-picker";
import { buttonClassName } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import {
  SegmentedControl,
  type SegmentedOption,
} from "@/components/ui/segmented-control";
import { ToggleSwitch } from "@/components/ui/toggle-switch";
import { useAthleteProfile } from "@/hooks/use-athlete";
import { useUnitSystem } from "@/hooks/use-unit-system";
import { getNavUnavailableReason, NAV_ITEM_META } from "@/lib/nav";
import type { CalendarView, NavItemId, ThemePreference } from "@/lib/prefs";
import type { ProviderId, ProviderStatus } from "@/lib/providers";
import type { UnitSystem } from "@/lib/units";
import { cn } from "@/lib/utils";

const SOURCE_CODE_URL = "https://github.com/NOTAM-bobk/mytempo.me";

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
    <div className="grid gap-3 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-8 sm:px-6">
      <div>
        <p id={labelId} className="text-sm font-medium text-on-surface">
          {title}
        </p>
        <p className="mt-0.5 max-w-md text-sm leading-relaxed text-muted">
          {description}
        </p>
      </div>
      <div className="min-w-0 sm:justify-self-end">{control}</div>
    </div>
  );
}

function ProviderStatusPill({ connected }: { connected: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-xs font-medium",
        connected ? "text-secondary" : "text-muted",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-1.5 rounded-full",
          connected ? "bg-secondary" : "bg-outline-strong",
        )}
      />
      {connected ? "Connected" : "Not connected"}
    </span>
  );
}

export function SettingsPanel({
  providers,
  aiSource,
  garminMcpNotice = null,
}: {
  providers: ProviderStatus;
  aiSource: "session" | "server" | null;
  garminMcpNotice?: { tone: "success" | "error"; message: string } | null;
}) {
  const { preferences, setPreference } = usePreferences();
  const unitSystem = useUnitSystem();
  const {
    data: athlete,
    isPending,
    isError,
    error,
    refetch,
    isFetching,
  } = useAthleteProfile(providers.intervals);
  const [retrying, setRetrying] = useState(false);

  async function retryProfile() {
    setRetrying(true);
    try {
      await refetch();
    } finally {
      setRetrying(false);
    }
  }

  function setNavItemVisible(id: NavItemId, visible: boolean) {
    const remaining = preferences.hiddenNavItems.filter((item) => item !== id);
    setPreference({
      hiddenNavItems: visible ? remaining : [...remaining, id],
    });
  }

  const bothConnected = providers.intervals && providers.garmin;
  const missingProvider: ProviderId | null = !providers.garmin
    ? "garmin"
    : !providers.intervals
      ? "intervals"
      : null;
  const athletePending = providers.intervals && isPending;

  return (
    <div className="space-y-6">
      {garminMcpNotice ? (
        <InlineAlert tone={garminMcpNotice.tone}>
          {garminMcpNotice.message}
        </InlineAlert>
      ) : null}

      <section
        aria-labelledby="profile-heading"
        className="overflow-hidden rounded-xl border border-outline bg-surface shadow-panel"
      >
        <div className="px-5 pt-5 sm:px-6 sm:pt-6">
          <h2
            id="profile-heading"
            className="text-base font-semibold text-on-surface"
          >
            Profile
          </h2>
          <p className="mt-1 text-sm text-muted">
            Make the account yours. Your profile icon stays on this device.
          </p>
        </div>
        <div className="mt-4 border-t border-outline">
          <ProfileIconSettings name={athlete?.name} />
        </div>
      </section>

      <section
        aria-labelledby="connections-heading"
        className="overflow-hidden rounded-xl border border-outline bg-surface shadow-panel"
      >
        <div className="px-5 pt-5 sm:px-6 sm:pt-6">
          <h2
            id="connections-heading"
            className="text-base font-semibold text-on-surface"
          >
            Connections
          </h2>
          <p className="mt-1 text-sm text-muted">
            Keys stay in the encrypted session cookie. Garmin MCP adds workout
            write access when the server offers it.
          </p>
        </div>

        <ul className="mt-4 divide-y divide-outline border-t border-outline">
          <li className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
            <div className="min-w-0">
              <p className="text-sm font-medium text-on-surface">intervals.icu</p>
              {!providers.intervals ? (
                <p className="mt-0.5 text-sm text-muted">
                  Calendar, activities, and fitness
                </p>
              ) : athletePending ? (
                <div aria-busy="true" aria-label="Loading intervals.icu profile">
                  <span className="skeleton mt-1 block h-3.5 w-40 rounded-md" />
                </div>
              ) : isError ? (
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <p className="text-sm text-muted">
                    {error instanceof Error
                      ? error.message
                      : "Could not load your profile."}
                  </p>
                  <button
                    type="button"
                    onClick={retryProfile}
                    disabled={retrying || isFetching}
                    className="inline-flex items-center gap-1 rounded-md text-xs font-medium text-secondary underline-offset-2 hover:underline disabled:opacity-50"
                  >
                    {retrying || isFetching ? (
                      <LoaderCircle
                        aria-hidden="true"
                        className="size-3 animate-spin"
                      />
                    ) : (
                      <RefreshCw aria-hidden="true" className="size-3" />
                    )}
                    Try again
                  </button>
                </div>
              ) : (
                <p className="mt-0.5 flex min-w-0 items-center gap-2 text-sm text-muted">
                  <AthleteAvatar name={athlete?.name} size="sm" />
                  <span className="truncate">{athlete?.name}</span>
                </p>
              )}
            </div>
            <div className="flex items-center gap-3">
              <ProviderStatusPill connected={providers.intervals} />
              {bothConnected ? (
                <RemoveConnectionButton provider="intervals" />
              ) : null}
            </div>
          </li>

          <li className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
            <div className="min-w-0">
              <p className="text-sm font-medium text-on-surface">
                Garmin Connect
              </p>
              <p className="mt-0.5 text-sm text-muted">
                Sleep, HRV, steps, and activities
              </p>
            </div>
            <div className="flex items-center gap-3">
              {providers.garmin ? (
                <Link
                  href="/insights"
                  className="rounded-md text-xs font-medium text-secondary underline-offset-2 hover:underline"
                >
                  Open Recovery
                </Link>
              ) : null}
              <ProviderStatusPill connected={providers.garmin} />
              {bothConnected ? (
                <RemoveConnectionButton provider="garmin" />
              ) : null}
            </div>
          </li>

          <li className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
            <div className="min-w-0">
              <p className="text-sm font-medium text-on-surface">
                Garmin MCP
              </p>
              <p className="mt-0.5 text-sm text-muted">
                Create workouts, or let the AI read Garmin data
              </p>
            </div>
            <div className="flex items-center gap-3">
              {providers.garminMcp ? (
                <Link
                  href="/planning"
                  className="rounded-md text-xs font-medium text-secondary underline-offset-2 hover:underline"
                >
                  Open Planning
                </Link>
              ) : null}
              <ProviderStatusPill connected={providers.garminMcp} />
              {providers.garminMcp ? (
                <RemoveConnectionButton provider="garminMcp" />
              ) : null}
            </div>
          </li>

          <li className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
            <div className="min-w-0">
              <p className="text-sm font-medium text-on-surface">
                AI assistant
              </p>
              <p className="mt-0.5 text-sm text-muted">
                Chat to plan and create workouts
              </p>
            </div>
            <div className="flex items-center gap-3">
              {providers.ai ? (
                <Link
                  href="/ai"
                  className="rounded-md text-xs font-medium text-secondary underline-offset-2 hover:underline"
                >
                  Open AI
                </Link>
              ) : null}
              {aiSource === "server" ? (
                <span className="text-xs text-muted">Set by server</span>
              ) : null}
              <ProviderStatusPill connected={providers.ai} />
              {aiSource === "session" ? (
                <RemoveConnectionButton provider="ai" />
              ) : null}
            </div>
          </li>
        </ul>

        {missingProvider ? (
          <div className="border-t border-outline bg-surface-muted/35 px-5 py-5 sm:px-6">
            <h3 className="text-sm font-semibold text-on-surface">
              {missingProvider === "garmin"
                ? "Add Garmin Connect"
                : "Add intervals.icu"}
            </h3>
            <p className="mt-0.5 text-sm text-muted">
              {missingProvider === "garmin"
                ? "Connect both accounts to compare training load with recovery."
                : "Connect both accounts to see your calendar and sessions."}
            </p>
            <AddConnectionForm provider={missingProvider} />
          </div>
        ) : null}

        {!providers.garminMcp ? (
          <div className="border-t border-outline bg-surface-muted/35 px-5 py-5 sm:px-6">
            <h3 className="text-sm font-semibold text-on-surface">
              Add Garmin MCP
            </h3>
            <p className="mt-0.5 text-sm text-muted">
              Choose Garmin Community MCP, MissingMCP, or Garmin MCP for a
              private read-only link. mytempo.me checks the server before it
              saves the connection.
            </p>
            <AddConnectionForm provider="garminMcp" />
          </div>
        ) : null}

        {!providers.ai ? (
          <div className="border-t border-outline bg-surface-muted/35 px-5 py-5 sm:px-6">
            <h3 className="text-sm font-semibold text-on-surface">
              Add AI key
            </h3>
            <p className="mt-0.5 text-sm text-muted">
              Use a key from Google AI Studio, Groq, OpenAI, or another
              provider. When the server has its own AI key, mytempo.me uses it
              by default and you do not need to add one here.
            </p>
            <AddConnectionForm provider="ai" />
          </div>
        ) : null}

        <div className="border-t border-outline bg-surface-muted/35 px-5 py-5 sm:px-6">
          <h3 className="text-sm font-semibold text-on-surface">
            Add activity
          </h3>
          <p className="mt-0.5 max-w-xl text-sm leading-relaxed text-muted">
            Upload a FIT, TCX, GPX, or ZIP file to intervals.icu, or add a
            manual session. Garmin Connect files work here too.
          </p>
          <Link
            href="/calendar?upload=1"
            className={buttonClassName({
              variant: "outline",
              size: "sm",
              className: "mt-3",
            })}
          >
            Upload or add activity
          </Link>
        </div>

        <div className="border-t border-outline bg-surface-muted/35 px-5 py-5 sm:px-6">
          <ComingSoonSources
            id="settings-coming-soon"
            listClassName="lg:grid-cols-2"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-outline px-5 py-4 sm:px-6">
          <p className="text-xs text-muted">
            Signing out removes every connection from this device.
          </p>
          <SignOutButton size="sm" variant="outline" />
        </div>
      </section>

      <section
        aria-labelledby="preferences-heading"
        className="overflow-hidden rounded-xl border border-outline bg-surface shadow-panel"
      >
        <div className="px-5 pt-5 sm:px-6 sm:pt-6">
          <h2
            id="preferences-heading"
            className="text-base font-semibold text-on-surface"
          >
            Preferences
          </h2>
        </div>

        <div className="mt-4 divide-y divide-outline border-t border-outline">
          <SettingRow
            labelId="units-label"
            title="Units"
            description="Distance, pace, elevation, and weight."
            control={
              <div className="flex flex-col items-start gap-1.5 sm:items-end">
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
                    className="rounded-md text-xs font-medium text-secondary underline-offset-4 transition-colors duration-150 hover:text-on-surface hover:underline"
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
            description="System follows your device."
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
            labelId="accent-label"
            title="Accent color"
            description="Buttons, highlights, and focus rings."
            control={
              <AccentPicker
                name="accent"
                labelledBy="accent-label"
                value={preferences.accent}
                onChange={(value) => setPreference({ accent: value })}
              />
            }
          />

          <SettingRow
            labelId="week-start-label"
            title="First day of week"
            description="First column in calendar views."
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
            description="The view that opens first."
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

          <div className="bg-surface-muted/35 px-5 py-3.5 sm:px-6">
            <h3 className="text-sm font-semibold text-on-surface">
              Calendar display
            </h3>
            <p className="mt-0.5 text-xs leading-relaxed text-muted">
              Choose what the calendar shows. These settings apply to week,
              month, and agenda views.
            </p>
          </div>

          <SettingRow
            labelId="calendar-activities-label"
            title="Completed activities"
            description="Finished sessions from intervals.icu and Garmin."
            control={
              <ToggleSwitch
                labelledBy="calendar-activities-label"
                checked={preferences.calendarShowActivities}
                onChange={(value) =>
                  setPreference({ calendarShowActivities: value })
                }
              />
            }
          />

          <SettingRow
            labelId="calendar-planned-label"
            title="Planned events"
            description="Planned workouts, races, and other events."
            control={
              <ToggleSwitch
                labelledBy="calendar-planned-label"
                checked={preferences.calendarShowPlanned}
                onChange={(value) =>
                  setPreference({ calendarShowPlanned: value })
                }
              />
            }
          />

          <SettingRow
            labelId="calendar-notes-label"
            title="Notes"
            description="Calendar notes and reminders."
            control={
              <ToggleSwitch
                labelledBy="calendar-notes-label"
                checked={preferences.calendarShowNotes}
                onChange={(value) =>
                  setPreference({ calendarShowNotes: value })
                }
              />
            }
          />

          <SettingRow
            labelId="calendar-metrics-label"
            title="Daily metrics"
            description="Sleep, HRV, resting heart rate, steps, and other daily numbers."
            control={
              <ToggleSwitch
                labelledBy="calendar-metrics-label"
                checked={preferences.calendarShowMetrics}
                onChange={(value) =>
                  setPreference({ calendarShowMetrics: value })
                }
              />
            }
          />

          <SettingRow
            labelId="calendar-inverted-label"
            title="Invert calendar"
            description="Mirror the calendar so days run right to left, and list the latest days first in Agenda."
            control={
              <ToggleSwitch
                labelledBy="calendar-inverted-label"
                checked={preferences.calendarInverted}
                onChange={(value) =>
                  setPreference({ calendarInverted: value })
                }
              />
            }
          />

          <div className="bg-surface-muted/35 px-5 py-3.5 sm:px-6">
            <h3 className="text-sm font-semibold text-on-surface">
              Progress
            </h3>
            <p className="mt-0.5 text-xs leading-relaxed text-muted">
              Turn consistent training and recovery into XP, badges, quests,
              and a private athlete profile. Everything stays on this device.
            </p>
          </div>

          <SettingRow
            labelId="progress-enabled-label"
            title="Enable Progress & Achievements"
            description="Show Progress in the sidebar and track weekly compliance, XP, badges, and quests. History stays on this device when off."
            control={
              <ToggleSwitch
                labelledBy="progress-enabled-label"
                checked={preferences.progressEnabled}
                onChange={(value) =>
                  setPreference({ progressEnabled: value })
                }
              />
            }
          />

          <SettingRow
            labelId="progress-inline-label"
            title="Inline calendar badges"
            description="Show a small weekly score pill in the calendar toolbar."
            control={
              <ToggleSwitch
                labelledBy="progress-inline-label"
                checked={preferences.progressInlineBadges}
                disabled={!preferences.progressEnabled}
                onChange={(value) =>
                  setPreference({ progressInlineBadges: value })
                }
              />
            }
          />

          <div className="bg-surface-muted/35 px-5 py-3.5 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-on-surface">
                Sidebar navigation
              </h3>
              {preferences.hiddenNavItems.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setPreference({ hiddenNavItems: [] })}
                  className="rounded-md text-xs font-medium text-secondary underline-offset-4 transition-colors duration-150 hover:text-on-surface hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  Show all
                </button>
              ) : null}
            </div>
            <p className="mt-0.5 text-xs leading-relaxed text-muted">
              Choose which pages appear in the sidebar, mobile menu, and bottom
              bar. Hidden pages still open from direct links.
            </p>
          </div>

          {NAV_ITEM_META.map((item) => {
            const unavailable = getNavUnavailableReason(
              item.id,
              providers,
              preferences,
            );
            return (
              <SettingRow
                key={item.id}
                labelId={`nav-${item.id}-label`}
                title={item.label}
                description={unavailable ?? item.description}
                control={
                  <ToggleSwitch
                    labelledBy={`nav-${item.id}-label`}
                    checked={!preferences.hiddenNavItems.includes(item.id)}
                    disabled={unavailable !== null}
                    onChange={(value) => setNavItemVisible(item.id, value)}
                  />
                }
              />
            );
          })}

          <div className="bg-surface-muted/35 px-5 py-3.5 sm:px-6">
            <h3 className="text-sm font-semibold text-on-surface">
              Offline and privacy
            </h3>
          </div>

          <SettingRow
            labelId="offline-snapshot-label"
            title="Offline snapshot"
            description="Save a read-only copy of your latest calendar and fitness summary on this device. When you are offline, the app shows this snapshot. It is off by default, and signing out clears it."
            control={
              <ToggleSwitch
                labelledBy="offline-snapshot-label"
                checked={preferences.offlineSnapshot}
                onChange={(value) =>
                  setPreference({ offlineSnapshot: value })
                }
              />
            }
          />
        </div>
      </section>

      <p className="px-1 text-xs leading-relaxed text-muted">
        Preferences and your profile icon stay on this device.{" "}
        <Link
          href="/privacy"
          className="font-medium text-on-surface underline decoration-outline-strong underline-offset-4 hover:decoration-primary"
        >
          Privacy note
        </Link>
      </p>

      <section
        aria-labelledby="source-code-heading"
        className="rounded-xl border border-outline bg-surface p-5 shadow-panel sm:flex sm:items-center sm:justify-between sm:gap-6 sm:px-6"
      >
        <div className="min-w-0">
          <h2
            id="source-code-heading"
            className="text-base font-semibold text-on-surface"
          >
            Source code
          </h2>
          <p className="mt-1 max-w-xl text-sm leading-relaxed text-muted">
            mytempo.me is open source. Browse the code, report an issue, or run
            your own copy from GitHub.
          </p>
        </div>
        <a
          href={SOURCE_CODE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClassName({
            variant: "outline",
            className: "mt-3.5 w-fit shrink-0 sm:mt-0",
          })}
        >
          <Code2 aria-hidden="true" className="size-4" strokeWidth={1.75} />
          View source code
          <ExternalLink
            aria-hidden="true"
            className="size-3.5"
            strokeWidth={1.75}
          />
        </a>
      </section>
    </div>
  );
}
