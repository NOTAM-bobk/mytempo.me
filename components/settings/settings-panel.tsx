"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Activity,
  ArrowRight,
  Bell,
  CircleUserRound,
  LifeBuoy,
  Palette,
  Search,
  ShieldCheck,
  Trophy,
  X,
  CalendarDays,
  ChevronDown,
  Code2,
  ExternalLink,
  Footprints,
  HeartPulse,
  Link2,
  ListChecks,
  ListTodo,
  LoaderCircle,
  RefreshCw,
  Server,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { SettingsAccountSection } from "@/components/account/settings-account-section";
import { AthleteAvatar } from "@/components/app/athlete-avatar";
import { SignOutButton } from "@/components/app/sign-out-button";
import { ComingSoonSources } from "@/components/connect/coming-soon-sources";
import { usePreferences } from "@/components/providers/preferences-provider";
import { AppSupportSettings } from "@/components/settings/app-support-settings";
import { ConnectionKeySettings } from "@/components/settings/connection-key-settings";
import {
  AddConnectionForm,
  RemoveConnectionButton,
} from "@/components/settings/connection-forms";
import {
  GoogleCalendarConnectionSettings,
  GoogleTasksConnectionSettings,
} from "@/components/settings/google-connection-settings";
import { HrZonesSettings } from "@/components/settings/hr-zones-settings";
import { ImportCalendarSettings } from "@/components/settings/import-calendar-settings";
import { NotificationSettings } from "@/components/settings/notification-settings";
import { ProfileIconSettings } from "@/components/settings/profile-icon-settings";
import { ResetSettingsControl } from "@/components/settings/reset-settings-control";
import { SettingRow } from "@/components/settings/setting-row";
import { useSettingsModal } from "@/components/settings/settings-modal";
import { SettingsGroup } from "@/components/settings/collapsible-section";
import { AccentPicker } from "@/components/ui/accent-picker";
import { BackgroundPicker } from "@/components/ui/background-picker";
import { buttonClassName } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import {
  SegmentedControl,
  type SegmentedOption,
} from "@/components/ui/segmented-control";
import { ToggleSwitch } from "@/components/ui/toggle-switch";
import { useAthleteProfile } from "@/hooks/use-athlete";
import { useUnitSystem } from "@/hooks/use-unit-system";
import type { AccountInfo } from "@/lib/account/rules";
import { getNavUnavailableReason, NAV_ITEM_META } from "@/lib/nav";
import type { CalendarView, NavItemId, ThemePreference } from "@/lib/prefs";
import type { ProviderId, ProviderStatus } from "@/lib/providers";
import type { UnitSystem } from "@/lib/units";
import { cn } from "@/lib/utils";

const SOURCE_CODE_URL = "https://github.com/NOTAM-bobk/mytempo.me";

type ConnectionMeta = {
  id: ProviderId;
  name: string;
  summary: string;
  icon: LucideIcon;
  iconClass: string;
};

const CONNECTIONS: readonly ConnectionMeta[] = [
  {
    id: "intervals",
    name: "intervals.icu",
    summary: "Calendar, activities, and fitness",
    icon: Activity,
    iconClass: "bg-data-soft text-data",
  },
  {
    id: "garmin",
    name: "Garmin Connect",
    summary: "Sleep, HRV, steps, and activities",
    icon: HeartPulse,
    iconClass: "bg-secondary-container text-on-secondary-container",
  },
  {
    id: "strava",
    name: "Strava",
    summary: "Rename activities, write descriptions, and assign shoes",
    icon: Footprints,
    iconClass: "bg-tertiary-container text-on-tertiary-container",
  },
  {
    id: "garminMcp",
    name: "Garmin MCP",
    summary: "Create workouts, or let the AI read Garmin data",
    icon: Server,
    iconClass: "bg-primary-container text-on-primary-container",
  },
  {
    id: "todoist",
    name: "Todoist",
    summary: "Show tasks with a due date on your calendar",
    icon: ListTodo,
    iconClass: "bg-secondary-container text-on-secondary-container",
  },
  {
    id: "googleTasks",
    name: "Google Tasks",
    summary: "Add Google Tasks and show them on your calendar",
    icon: ListChecks,
    iconClass: "bg-secondary-container text-on-secondary-container",
  },
  {
    id: "googleCalendar",
    name: "Google Calendar",
    summary: "Google events and planned training copies",
    icon: CalendarDays,
    iconClass: "bg-data-soft text-data",
  },
  {
    id: "ai",
    name: "AI Coach",
    summary: "Chat to plan and create workouts",
    icon: Sparkles,
    iconClass: "bg-tertiary-container text-on-tertiary-container",
  },
];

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


type SectionId =
  | "account"
  | "connections"
  | "notifications"
  | "appearance"
  | "calendar"
  | "progress"
  | "zones"
  | "offline"
  | "help"
  | "about";

type NavEntry = {
  id: SectionId;
  label: string;
  icon: LucideIcon;
  /** Extra words the settings search matches. */
  keywords: string;
};

const NAV_GROUPS: readonly { label: string; items: readonly NavEntry[] }[] = [
  {
    label: "Account",
    items: [
      {
        id: "account",
        label: "Account",
        icon: CircleUserRound,
        keywords:
          "profile picture icon avatar display name email public id messages backend sync delete sign out reset default defaults restore",
      },
      {
        id: "connections",
        label: "Connections",
        icon: Link2,
        keywords:
          "intervals.icu garmin connect strava mcp todoist google tasks calendar ai coach key token upload add activity sources wearable",
      },
      {
        id: "notifications",
        label: "Notifications",
        icon: Bell,
        keywords: "browser alerts reminders planned sessions new activities notes",
      },
    ],
  },
  {
    label: "Preferences",
    items: [
      {
        id: "appearance",
        label: "Appearance",
        icon: Palette,
        keywords:
          "units metric imperial theme dark light system accent color background tint",
      },
      {
        id: "calendar",
        label: "Calendar",
        icon: CalendarDays,
        keywords:
          "schedule first day week monday sunday default view agenda month show completed planned events notes daily metrics invert import ics",
      },
      {
        id: "progress",
        label: "Progress & sidebar",
        icon: Trophy,
        keywords:
          "xp badges quests achievements streak inline sidebar navigation menu pages bottom bar",
      },
      {
        id: "zones",
        label: "Training zones",
        icon: HeartPulse,
        keywords: "heart rate hr zones bpm sport",
      },
      {
        id: "offline",
        label: "Offline & privacy",
        icon: ShieldCheck,
        keywords: "offline snapshot privacy data device",
      },
    ],
  },
  {
    label: "Other",
    items: [
      {
        id: "help",
        label: "Updates & support",
        icon: LifeBuoy,
        keywords: "update version new build support help contact issue bug feature",
      },
      {
        id: "about",
        label: "About",
        icon: Code2,
        keywords: "source code github open source",
      },
    ],
  },
];

const ALL_NAV: readonly NavEntry[] = NAV_GROUPS.flatMap((group) => group.items);

/** Old in-page anchors that other screens still link to. */
const HASH_SECTIONS: Record<string, SectionId> = {
  "connections-heading": "connections",
  "account-heading": "account",
  "hr-zones-heading": "zones",
};

function matchesQuery(entry: NavEntry, query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const haystack = `${entry.label} ${entry.keywords}`.toLowerCase();
  return q.split(/\s+/).every((word) => haystack.includes(word));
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
  stravaNotice = null,
  stravaConfigured = false,
  stravaAthleteName = null,
  googleConfigured = false,
  googleTasksNotice = null,
  googleCalendarNotice = null,
  account = null,
  welcome = false,
  keyStorage = "account",
  hasSavedKeys = false,
  readOnly = false,
}: {
  providers: ProviderStatus;
  aiSource: "session" | "server" | null;
  garminMcpNotice?: { tone: "success" | "error"; message: string } | null;
  stravaNotice?: { tone: "success" | "error"; message: string } | null;
  stravaConfigured?: boolean;
  stravaAthleteName?: string | null;
  googleConfigured?: boolean;
  googleTasksNotice?: { tone: "success" | "error"; message: string } | null;
  googleCalendarNotice?: { tone: "success" | "error"; message: string } | null;
  account?: AccountInfo | null;
  welcome?: boolean;
  keyStorage?: "account" | "local";
  hasSavedKeys?: boolean;
  /** Demo sessions are read-only, so the update action is off. */
  readOnly?: boolean;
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
  const [openConnection, setOpenConnection] = useState<ProviderId | null>(
    null,
  );
  const modal = useSettingsModal();
  const hasNotice = Boolean(
    garminMcpNotice || stravaNotice || googleTasksNotice || googleCalendarNotice,
  );
  const [section, setSection] = useState<SectionId>(
    hasNotice ? "connections" : "account",
  );
  const [query, setQuery] = useState("");
  const contentRef = useRef<HTMLDivElement>(null);

  // Links like /settings#connections-heading open the matching section. The
  // address hash can land just after the popup mounts, so check again on the
  // next frame, shortly after, and whenever the hash changes.
  useEffect(() => {
    function applyHash() {
      const hash = window.location.hash.replace(/^#/, "");
      if (!hash) return;
      const target =
        HASH_SECTIONS[hash] ?? ALL_NAV.find((entry) => entry.id === hash)?.id;
      if (target) setSection(target);
    }
    applyHash();
    const frame = window.requestAnimationFrame(applyHash);
    const timer = window.setTimeout(applyHash, 150);
    window.addEventListener("hashchange", applyHash);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      window.removeEventListener("hashchange", applyHash);
    };
  }, []);

  function selectSection(id: SectionId) {
    setSection(id);
    contentRef.current?.scrollTo({ top: 0 });
  }

  function handleSearch(value: string) {
    setQuery(value);
    const matches = ALL_NAV.filter((entry) => matchesQuery(entry, value));
    const first = matches[0];
    if (first && !matches.some((entry) => entry.id === section)) {
      selectSection(first.id);
    }
  }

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

  function toggleConnection(id: ProviderId) {
    setOpenConnection((current) => (current === id ? null : id));
  }

  const hasAccount = Boolean(account);
  // A zone2 account stays signed in after its last wearable is removed.
  const canRemoveIntervals = hasAccount || providers.garmin || providers.strava;
  const canRemoveGarmin = hasAccount || providers.intervals || providers.strava;
  const canRemoveStrava = hasAccount || providers.intervals || providers.garmin;
  const athletePending = providers.intervals && isPending;
  const accountGate = (
    <InlineAlert tone="info" className="mt-3">
      <p>
        Create a zone2 account to connect a wearable. Wearable keys stay in the
        encrypted session cookie for this browser (background automation keeps
        an encrypted copy with your rules), and your account keeps Progress,
        Athlete Brain, Automation, settings, and calendar events safe in the
        backend.
      </p>
      <Link
        href="/"
        className="mt-2 inline-flex font-medium text-on-surface underline decoration-outline-strong underline-offset-4 hover:decoration-primary"
      >
        Create an account or sign in
      </Link>
    </InlineAlert>
  );

  function renderConnectionBody(id: ProviderId) {
    if (id === "intervals") {
      if (!providers.intervals) {
        return (
          <>
            <p className="max-w-xl text-sm leading-relaxed text-muted">
              Enter your intervals.icu API key and athlete ID to load your
              calendar, activities, and fitness. Both are on the Developer
              Settings page.
            </p>
            {account ? <AddConnectionForm provider="intervals" /> : accountGate}
          </>
        );
      }
      return (
        <>
          <p className="text-xs font-medium text-muted">
            Connected account
          </p>
          {athletePending ? (
            <div
              aria-busy="true"
              aria-label="Loading intervals.icu profile"
              className="mt-2 flex items-center gap-2.5"
            >
              <span className="skeleton block size-8 shrink-0 rounded-full" />
              <span className="skeleton block h-4 w-36 rounded-md" />
            </div>
          ) : isError ? (
            <div className="mt-2 flex flex-wrap items-center gap-2">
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
            <div className="mt-2 flex min-w-0 items-center gap-2.5">
              <AthleteAvatar name={athlete?.name} size="sm" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-on-surface">
                  {athlete?.name ?? "Connected intervals.icu account"}
                </span>
                <span className="block truncate text-xs text-muted">
                  {athlete?.id
                    ? `Athlete ID ${athlete.id}`
                    : "Calendar, activities, and fitness"}
                </span>
              </span>
            </div>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Link
              href="/calendar"
              className={buttonClassName({ variant: "outline", size: "sm" })}
            >
              Open calendar
            </Link>
            {canRemoveIntervals ? (
              <RemoveConnectionButton provider="intervals" />
            ) : null}
          </div>
          {!canRemoveIntervals ? (
            <p className="mt-2 text-xs leading-relaxed text-muted">
              Create a zone2 account or connect another provider to be able to
              remove this connection.
            </p>
          ) : null}
        </>
      );
    }

    if (id === "garmin") {
      if (!providers.garmin) {
        return (
          <>
            <p className="max-w-xl text-sm leading-relaxed text-muted">
              Enter your Garmin Personal API key to load sleep, HRV, steps,
              and activities. You can create a key in Garmin Connect under
              Personal API Tokens.
            </p>
            {account ? <AddConnectionForm provider="garmin" /> : accountGate}
          </>
        );
      }
      return (
        <>
          <p className="max-w-xl text-sm leading-relaxed text-muted">
            Garmin Connect is connected. Recovery, sleep, HRV, steps,
            activities, streams, charts, and maps are ready in Fitness &
            wellness.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Link
              href="/fitness"
              className={buttonClassName({ variant: "outline", size: "sm" })}
            >
              Open Fitness & wellness
            </Link>
            {canRemoveGarmin ? (
              <RemoveConnectionButton provider="garmin" />
            ) : null}
          </div>
          {!canRemoveGarmin ? (
            <p className="mt-2 text-xs leading-relaxed text-muted">
              Create a zone2 account or connect another provider to be able to
              remove this connection.
            </p>
          ) : null}
        </>
      );
    }

    if (id === "strava") {
      if (!providers.strava) {
        return (
          <>
            <p className="max-w-xl text-sm leading-relaxed text-muted">
              Connect your Strava account so automations can rename new
              activities, write descriptions, add tags, and assign shoes.
              zone2.fyi asks Strava for permission to read and update your
              activities.
            </p>
            {!account ? (
              accountGate
            ) : stravaConfigured ? (
              // OAuth start is a server redirect, so it needs a full page load.
              // eslint-disable-next-line @next/next/no-html-link-for-pages
              <a
                href="/api/strava/oauth/start?returnTo=/settings"
                className={buttonClassName({ className: "mt-4" })}
              >
                <Link2 aria-hidden="true" className="size-4" strokeWidth={1.9} />
                Connect with Strava
                <ArrowRight
                  aria-hidden="true"
                  className="size-4"
                  strokeWidth={1.9}
                />
              </a>
            ) : (
              <InlineAlert tone="info" className="mt-4">
                <span>
                  Strava is not set up on this server yet. Ask the owner to
                  finish the setup, then reload this page.
                </span>
              </InlineAlert>
            )}
            <p className="mt-3 text-xs leading-relaxed text-muted">
              Strava sign-in opens on strava.com. zone2.fyi never sees your
              Strava password, and the tokens stay in the encrypted session
              cookie.
            </p>
          </>
        );
      }
      return (
        <>
          <p className="max-w-xl text-sm leading-relaxed text-muted">
            {stravaAthleteName
              ? `Connected as ${stravaAthleteName}. `
              : "Strava is connected. "}
            Automations can rename, describe, tag, and assign gear on new
            activities.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Link
              href="/automation"
              className={buttonClassName({ variant: "outline", size: "sm" })}
            >
              Open Automation
            </Link>
            {canRemoveStrava ? (
              <RemoveConnectionButton provider="strava" />
            ) : null}
          </div>
          {!canRemoveStrava ? (
            <p className="mt-2 text-xs leading-relaxed text-muted">
              Create a zone2 account or connect another provider to be able to
              remove this connection.
            </p>
          ) : null}
        </>
      );
    }

    if (id === "todoist") {
      if (!providers.todoist) {
        return (
          <>
            <p className="max-w-xl text-sm leading-relaxed text-muted">
              Enter your Todoist API token to show tasks with a due date on
              your calendar. Tasks stay in Todoist and show on the calendar as
              read-only entries.
            </p>
            {account ? <AddConnectionForm provider="todoist" /> : accountGate}
          </>
        );
      }
      return (
        <>
          <p className="max-w-xl text-sm leading-relaxed text-muted">
            Todoist is connected. Tasks with a due date show on your calendar
            as read-only entries.
          </p>
          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-outline bg-surface px-4 py-3">
            <div className="min-w-0">
              <p
                id="todoist-calendar-label"
                className="text-sm font-medium text-on-surface"
              >
                Show Todoist tasks on calendar
              </p>
              <p className="mt-0.5 text-xs text-muted">
                Turn this off to hide tasks without removing the connection.
              </p>
            </div>
            <ToggleSwitch
              labelledBy="todoist-calendar-label"
              checked={preferences.calendarShowTodoist}
              onChange={(value) =>
                setPreference({ calendarShowTodoist: value })
              }
            />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Link
              href="/calendar"
              className={buttonClassName({ variant: "outline", size: "sm" })}
            >
              Open calendar
            </Link>
            <RemoveConnectionButton provider="todoist" />
          </div>
        </>
      );
    }

    if (id === "googleTasks") {
      if (!providers.googleTasks) {
        return (
          <>
            <p className="max-w-xl text-sm leading-relaxed text-muted">
              Connect Google Tasks to add tasks from your calendar. Tasks show
              on the calendar on their due date. Open a task to complete,
              rename, move, or delete it.
            </p>
            {!account ? (
              accountGate
            ) : googleConfigured ? (
              // OAuth start is a server redirect, so it needs a full page load.
              // eslint-disable-next-line @next/next/no-html-link-for-pages
              <a
                href="/api/google/oauth/start?kind=tasks&returnTo=/settings"
                className={buttonClassName({ className: "mt-4" })}
              >
                <Link2 aria-hidden="true" className="size-4" strokeWidth={1.9} />
                Connect Google
                <ArrowRight
                  aria-hidden="true"
                  className="size-4"
                  strokeWidth={1.9}
                />
              </a>
            ) : (
              <InlineAlert tone="info" className="mt-4">
                <span>
                  Google Tasks is not set up on this server yet. Add{" "}
                  <code className="font-mono text-[0.9em]">
                    GOOGLE_CLIENT_ID
                  </code>{" "}
                  and{" "}
                  <code className="font-mono text-[0.9em]">
                    GOOGLE_CLIENT_SECRET
                  </code>
                  , then register the callback URL{" "}
                  <code className="font-mono text-[0.9em]">
                    /api/google/oauth/callback
                  </code>{" "}
                  in your Google Cloud OAuth client.
                </span>
              </InlineAlert>
            )}
            <p className="mt-3 text-xs leading-relaxed text-muted">
              Google sign-in opens on accounts.google.com. zone2.fyi asks for
              permission to read and edit tasks. Tokens save like other
              connection keys.
            </p>
          </>
        );
      }
      return <GoogleTasksConnectionSettings />;
    }

    if (id === "googleCalendar") {
      if (!providers.googleCalendar) {
        return (
          <>
            <p className="max-w-xl text-sm leading-relaxed text-muted">
              Connect Google Calendar to see your Google events on the
              calendar and copy planned training from zone2.fyi to Google
              Calendar. Pick the calendar in Settings, sync when you want, and
              keep edits you make in Google Calendar.
            </p>
            {!account ? (
              accountGate
            ) : googleConfigured ? (
              // OAuth start is a server redirect, so it needs a full page load.
              // eslint-disable-next-line @next/next/no-html-link-for-pages
              <a
                href="/api/google/oauth/start?kind=calendar&returnTo=/settings"
                className={buttonClassName({ className: "mt-4" })}
              >
                <Link2 aria-hidden="true" className="size-4" strokeWidth={1.9} />
                Connect Google
                <ArrowRight
                  aria-hidden="true"
                  className="size-4"
                  strokeWidth={1.9}
                />
              </a>
            ) : (
              <InlineAlert tone="info" className="mt-4">
                <span>
                  Google Calendar is not set up on this server yet. Add{" "}
                  <code className="font-mono text-[0.9em]">
                    GOOGLE_CLIENT_ID
                  </code>{" "}
                  and{" "}
                  <code className="font-mono text-[0.9em]">
                    GOOGLE_CLIENT_SECRET
                  </code>
                  , then register the callback URL{" "}
                  <code className="font-mono text-[0.9em]">
                    /api/google/oauth/callback
                  </code>{" "}
                  in your Google Cloud OAuth client.
                </span>
              </InlineAlert>
            )}
            <p className="mt-3 text-xs leading-relaxed text-muted">
              Google sign-in opens on accounts.google.com. zone2.fyi asks for
              permission to read your calendar list and events, and to add and
              edit events on your calendars. It never sees your Google
              password, and tokens save like other connection keys.
            </p>
          </>
        );
      }
      return <GoogleCalendarConnectionSettings keyStorage={keyStorage} />;
    }

    if (id === "garminMcp") {
      if (!providers.garminMcp) {
        return (
          <>
            <p className="max-w-xl text-sm leading-relaxed text-muted">
              Choose Garmin Community MCP, MissingMCP, or Garmin MCP for a
              private link. zone2.fyi checks the server before it saves the
              connection.
            </p>
            {account ? <AddConnectionForm provider="garminMcp" /> : accountGate}
          </>
        );
      }
      return (
        <>
          <p className="max-w-xl text-sm leading-relaxed text-muted">
            Garmin MCP is connected. Workout writes and Garmin data reads are
            ready in Planning and AI.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Link
              href="/planning"
              className={buttonClassName({ variant: "outline", size: "sm" })}
            >
              Open Planning
            </Link>
            <RemoveConnectionButton provider="garminMcp" />
          </div>
        </>
      );
    }

    if (!providers.ai) {
      return (
        <>
          <p className="max-w-xl text-sm leading-relaxed text-muted">
            Use a key from Google AI Studio, Groq, OpenAI, or another provider.
            When the server has its own AI key, zone2.fyi uses it by default
            and you do not need to add one here.
          </p>
          {account ? <AddConnectionForm provider="ai" /> : accountGate}
        </>
      );
    }
    return (
      <>
        <p className="max-w-xl text-sm leading-relaxed text-muted">
          {aiSource === "server"
            ? "The server provides the AI key for this deployment, so no key is stored in your session."
            : "Your AI key is connected for this session. Use it to chat, plan, and create workouts."}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Link
            href="/ai"
            className={buttonClassName({ variant: "outline", size: "sm" })}
          >
            Open AI
          </Link>
          {aiSource === "session" ? (
            <RemoveConnectionButton provider="ai" />
          ) : null}
        </div>
      </>
    );
  }


  const notices = (
    <>
      {garminMcpNotice ? (
        <InlineAlert tone={garminMcpNotice.tone}>
          {garminMcpNotice.message}
        </InlineAlert>
      ) : null}
      {stravaNotice ? (
        <InlineAlert tone={stravaNotice.tone}>{stravaNotice.message}</InlineAlert>
      ) : null}
      {googleTasksNotice ? (
        <InlineAlert tone={googleTasksNotice.tone}>
          {googleTasksNotice.message}
        </InlineAlert>
      ) : null}
      {googleCalendarNotice ? (
        <InlineAlert tone={googleCalendarNotice.tone}>
          {googleCalendarNotice.message}
        </InlineAlert>
      ) : null}
    </>
  );

  function renderSection(id: SectionId): ReactNode {
    switch (id) {
      case "account":
        return (
          <>
            <SettingsGroup
              title="Profile"
              description="Make the account yours. Your profile icon saves to your zone2 account when you are signed in."
            >
              <ProfileIconSettings
                name={athlete?.name}
                seed={account?.publicId ?? athlete?.name}
              />
            </SettingsGroup>

            {account ? (
              <SettingsAccountSection account={account} showWelcome={welcome} />
            ) : null}

            <SettingsGroup title="Reset settings">
              <ResetSettingsControl />
            </SettingsGroup>

            <SettingsGroup title="Sign out">
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
                <p className="max-w-md text-sm leading-relaxed text-muted">
                  Signing out removes connections and synced local data from
                  this device.
                </p>
                <SignOutButton size="sm" variant="outline" />
              </div>
            </SettingsGroup>
          </>
        );

      case "connections":
        return (
          <>
            {notices}
            <SettingsGroup
              title="Your connections"
              headingId="connections-heading"
              description="Connect a wearable, calendar, or AI provider. Pick a connection to see what it needs. Keys and tokens are encrypted and saved to your account by default, so another device loads them when you sign in. Only keys are saved, never activities or fitness data."
            >
              <ul className="divide-y divide-outline">
                {CONNECTIONS.map((connection) => {
                  const open = openConnection === connection.id;
                  const Icon = connection.icon;
                  return (
                    <li key={connection.id}>
                      <button
                        id={`connection-trigger-${connection.id}`}
                        type="button"
                        aria-expanded={open}
                        aria-controls={`connection-panel-${connection.id}`}
                        onClick={() => toggleConnection(connection.id)}
                        className={cn(
                          "group flex w-full items-center gap-3 px-5 py-3.5 text-left transition-colors duration-150 hover:bg-surface-muted/50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring sm:px-6",
                          open && "bg-surface-muted/40",
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            "grid size-9 shrink-0 place-items-center rounded-lg",
                            connection.iconClass,
                          )}
                        >
                          <Icon className="size-4" strokeWidth={1.85} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="text-sm font-medium text-on-surface">
                              {connection.name}
                            </span>
                            <ProviderStatusPill
                              connected={providers[connection.id]}
                            />
                            {connection.id === "ai" && aiSource === "server" ? (
                              <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[0.68rem] font-medium text-muted">
                                Set by server
                              </span>
                            ) : null}
                          </span>
                          <span className="mt-0.5 block text-sm text-muted">
                            {connection.summary}
                          </span>
                        </span>
                        <ChevronDown
                          aria-hidden="true"
                          className={cn(
                            "size-4 shrink-0 text-muted transition-transform duration-200 group-hover:text-on-surface",
                            open && "rotate-180 text-on-surface",
                          )}
                          strokeWidth={1.85}
                        />
                      </button>

                      {open ? (
                        <div
                          id={`connection-panel-${connection.id}`}
                          role="region"
                          aria-labelledby={`connection-trigger-${connection.id}`}
                          className="border-t border-outline bg-surface-muted/35 px-5 py-4 sm:px-6 sm:py-5"
                        >
                          {renderConnectionBody(connection.id)}
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </SettingsGroup>

            {account ? (
              <SettingsGroup
                title="Key storage"
                description="Choose where your connection keys are kept."
              >
                <div className="px-5 py-4 sm:px-6">
                  <ConnectionKeySettings
                    storage={keyStorage}
                    hasKeys={hasSavedKeys}
                  />
                </div>
              </SettingsGroup>
            ) : null}

            {providers.intervals ? (
              <SettingsGroup
                title="Add activity"
                description="Upload a FIT, TCX, GPX, or ZIP file to intervals.icu, or add a manual session. Garmin Connect files work here too."
              >
                <div className="px-5 py-4 sm:px-6">
                  <Link
                    href="/calendar?upload=1"
                    className={buttonClassName({ variant: "outline", size: "sm" })}
                  >
                    Upload or add activity
                  </Link>
                </div>
              </SettingsGroup>
            ) : null}

            <SettingsGroup title="More sources">
              <div className="px-5 py-5 sm:px-6">
                <ComingSoonSources
                  id="settings-coming-soon"
                  listClassName="lg:grid-cols-2"
                />
              </div>
            </SettingsGroup>
          </>
        );

      case "notifications":
        return <NotificationSettings />;

      case "appearance":
        return (
          <SettingsGroup
            title="Display"
            description="Units, theme, accent color, and page background. Backgrounds include extra dark-mode tints: Midnight, Forest, Dusk, Ember, Ocean, and Graphite."
          >
            <div className="divide-y divide-outline">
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
                labelId="background-label"
                title="Background color"
                description="Tint the page behind cards and charts."
                control={
                  <BackgroundPicker
                    name="background"
                    labelledBy="background-label"
                    value={preferences.background}
                    onChange={(value) => setPreference({ background: value })}
                  />
                }
              />
            </div>
          </SettingsGroup>
        );

      case "calendar":
        return (
          <>
            <SettingsGroup
              title="Schedule"
              description="Week start and the view that opens first."
            >
              <div className="divide-y divide-outline">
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
              </div>
            </SettingsGroup>

            <SettingsGroup
              title="Show on calendar"
              description="Choose what the calendar shows. These settings apply to week, month, and agenda views."
            >
              <div className="divide-y divide-outline">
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
              </div>
            </SettingsGroup>

            <ImportCalendarSettings />
          </>
        );

      case "progress":
        return (
          <>
            <SettingsGroup
              title="Progress & achievements"
              description="Turn consistent training and recovery into XP, badges, quests, and a private athlete profile. Progress saves to your zone2 account when backend sync is on, with a local copy on this device."
            >
              <div className="divide-y divide-outline">
                <SettingRow
                  labelId="progress-enabled-label"
                  title="Enable Progress & Achievements"
                  description="Show Progress in the sidebar and track weekly compliance, XP, badges, and quests. Existing history stays saved when off."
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
                <SettingRow
                  labelId="streak-enabled-label"
                  title="Activity streak"
                  description="Show the streak card in Progress and the streak number on your profile. Your streak history stays on this device when off."
                  control={
                    <ToggleSwitch
                      labelledBy="streak-enabled-label"
                      checked={preferences.streakEnabled}
                      disabled={!preferences.progressEnabled}
                      onChange={(value) =>
                        setPreference({ streakEnabled: value })
                      }
                    />
                  }
                />
              </div>
            </SettingsGroup>

            <SettingsGroup
              title="Sidebar navigation"
              description="Choose which pages appear in the sidebar, mobile menu, and bottom bar. Hidden pages still open from direct links."
            >
              <div className="divide-y divide-outline">
                {preferences.hiddenNavItems.length > 0 ? (
                  <div className="flex justify-end px-5 py-2.5 sm:px-6">
                    <button
                      type="button"
                      onClick={() => setPreference({ hiddenNavItems: [] })}
                      className="rounded-md text-xs font-medium text-secondary underline-offset-4 transition-colors duration-150 hover:text-on-surface hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      Show all
                    </button>
                  </div>
                ) : null}
                {NAV_ITEM_META.map((item) => {
                  const unavailable = getNavUnavailableReason(
                    item.id,
                    providers,
                    preferences,
                    hasAccount,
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
              </div>
            </SettingsGroup>
          </>
        );

      case "zones":
        return <HrZonesSettings enabled={providers.intervals || providers.garmin} />;

      case "offline":
        return (
          <>
            <SettingsGroup
              title="Offline"
              description="Keep a read-only calendar and fitness summary on this device when you are offline."
            >
              <SettingRow
                labelId="offline-snapshot-label"
                title="Offline snapshot"
                description="Save a read-only copy of your latest calendar and fitness summary on this device. When you are offline, the app shows this snapshot. It is off by default, and signing out clears it."
                control={
                  <ToggleSwitch
                    labelledBy="offline-snapshot-label"
                    checked={preferences.offlineSnapshot}
                    onChange={(value) => setPreference({ offlineSnapshot: value })}
                  />
                }
              />
            </SettingsGroup>

            <SettingsGroup title="Privacy">
              <p className="px-5 py-4 text-sm leading-relaxed text-muted sm:px-6">
                Progress, Athlete Brain, Automation, settings, and your profile
                icon save to your zone2 account when backend sync is on.
                Wearable keys stay on this device.{" "}
                <Link
                  href="/privacy"
                  className="font-medium text-on-surface underline decoration-outline-strong underline-offset-4 hover:decoration-primary"
                >
                  Privacy note
                </Link>
              </p>
            </SettingsGroup>
          </>
        );

      case "help":
        return <AppSupportSettings readOnly={readOnly} />;

      case "about":
        return (
          <SettingsGroup title="Source code" headingId="source-code-heading">
            <div className="px-5 py-4 sm:flex sm:items-center sm:justify-between sm:gap-6 sm:px-6">
              <p className="max-w-xl text-sm leading-relaxed text-muted">
                zone2.fyi is open source. Browse the code, report an issue, or
                run your own copy from GitHub.
              </p>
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
            </div>
          </SettingsGroup>
        );
    }
  }

  const activeEntry = ALL_NAV.find((entry) => entry.id === section) ?? ALL_NAV[0]!;
  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((entry) => matchesQuery(entry, query)),
  })).filter((group) => group.items.length > 0);
  return (
    <div className="relative flex h-full min-h-0 w-full flex-col bg-surface text-on-surface md:flex-row">
      {modal ? (
        <button
          type="button"
          onClick={modal.close}
          aria-label="Close settings"
          className="absolute right-4 top-4 z-10 grid size-10 place-items-center rounded-full border border-outline bg-surface text-on-surface transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:right-5 md:top-5"
        >
          <X aria-hidden="true" className="size-4.5" strokeWidth={1.9} />
        </button>
      ) : null}

      <aside className="flex shrink-0 flex-col border-b border-outline md:w-64 md:border-b-0 md:border-r lg:w-72">
        <div className="px-4 pb-3 pt-4 md:px-4 md:pt-5">
          <p
            id="settings-dialog-title"
            className="mb-3 pr-14 text-lg font-semibold text-on-surface md:sr-only"
          >
            Settings
          </p>
          <label className="relative block">
            <span className="sr-only">Search settings</span>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted"
              strokeWidth={1.85}
            />
            <input
              type="search"
              value={query}
              onChange={(event) => handleSearch(event.target.value)}
              placeholder="Search settings"
              className="h-11 w-full rounded-xl border border-outline bg-surface pl-10 pr-3 text-sm text-on-surface placeholder:text-muted focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            />
          </label>
        </div>

        <nav
          aria-label="Settings sections"
          className="flex gap-1 overflow-x-auto px-3 pb-3 md:block md:flex-1 md:space-y-5 md:overflow-y-auto md:pb-5"
        >
          {visibleGroups.length === 0 ? (
            <p className="px-2 py-2 text-sm text-muted">
              No settings match &ldquo;{query.trim()}&rdquo;.
            </p>
          ) : null}
          {visibleGroups.map((group) => (
            <div key={group.label} className="flex gap-1 md:block">
              <p className="hidden px-3 pb-1.5 pt-1 text-xs font-medium text-muted md:block">
                {group.label}
              </p>
              <ul className="flex gap-1 md:block md:space-y-0.5">
                {group.items.map((entry) => {
                  const Icon = entry.icon;
                  const active = entry.id === section;
                  return (
                    <li key={entry.id}>
                      <button
                        type="button"
                        onClick={() => selectSection(entry.id)}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "flex h-10 w-full items-center gap-3 whitespace-nowrap rounded-xl px-3 text-left text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring",
                          active
                            ? "bg-surface-strong text-on-surface"
                            : "text-on-surface/80 hover:bg-surface-muted hover:text-on-surface",
                        )}
                      >
                        <Icon
                          aria-hidden="true"
                          className={cn(
                            "size-4 shrink-0",
                            active ? "text-on-surface" : "text-muted",
                          )}
                          strokeWidth={1.85}
                        />
                        {entry.label}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      </aside>

      <div
        ref={contentRef}
        className="min-h-0 min-w-0 flex-1 md:overflow-y-auto"
      >
        <div className="mx-auto max-w-3xl px-4 pb-10 pt-6 sm:px-6 md:px-10 md:pt-9">
          <h2 className="mb-7 pr-14 text-2xl font-semibold tracking-tight text-on-surface">
            {activeEntry.label}
          </h2>
          <div key={section} className="space-y-8">
            {renderSection(section)}
          </div>
        </div>
      </div>
    </div>
  );
}
