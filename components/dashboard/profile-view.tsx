"use client";

import Link from "next/link";
import { ArrowUpRight, Ruler, ShieldCheck, SlidersHorizontal, UserRound } from "lucide-react";
import { AthleteAvatar } from "@/components/app/athlete-avatar";
import { PageHeading } from "@/components/app/page-heading";
import { SignOutButton } from "@/components/app/sign-out-button";
import { usePreferences } from "@/components/providers/preferences-provider";
import { BibTag, StickerStat, ZineCard, ZineSection } from "@/components/dashboard/zine";
import { AccentPicker } from "@/components/ui/accent-picker";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { useAthleteProfile } from "@/hooks/use-athlete";
import { useUnitSystem } from "@/hooks/use-unit-system";
import type { ProviderStatus } from "@/lib/providers";
import { formatWeight } from "@/lib/units";

const UNIT_OPTIONS = [
  { value: "auto", label: "Follow profile" },
  { value: "metric", label: "Metric" },
  { value: "imperial", label: "Imperial" },
] as const;

const THEME_OPTIONS = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
] as const;

const WEEK_OPTIONS = [
  { value: "mon", label: "Monday" },
  { value: "sun", label: "Sunday" },
] as const;

type UnitChoice = (typeof UNIT_OPTIONS)[number]["value"];
type WeekChoice = (typeof WEEK_OPTIONS)[number]["value"];

function SettingRow({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-on-surface">{title}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">{description}</p>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

export function ProfileView({ providers }: { providers: ProviderStatus }) {
  const athleteQuery = useAthleteProfile(providers.intervals);
  const unitSystem = useUnitSystem();
  const { preferences, setPreference } = usePreferences();

  const athlete = athleteQuery.data;
  const unitChoice: UnitChoice = preferences.units ?? "auto";
  const weekChoice: WeekChoice =
    preferences.firstDayOfWeek === 0 ? "sun" : "mon";

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeading
        title="Your profile"
        description="Who is on the start line, and how the dashboard should read to you."
      />

      <ZineCard className="relative overflow-hidden p-5 sm:p-6">
        <span
          aria-hidden="true"
          className="lane-tape absolute inset-x-0 top-0 h-1.5"
        />
        <div className="flex flex-wrap items-center gap-4 pt-1">
          <AthleteAvatar
            name={athlete?.name}
            size="lg"
            className="size-14 text-base"
          />
          <div className="min-w-0 flex-1">
            {athleteQuery.isPending && providers.intervals ? (
              <Skeleton className="h-6 w-44" rounded="md" />
            ) : (
              <h2 className="display-title text-[1.4rem] leading-tight text-on-surface">
                {athlete?.name ?? "Your athlete profile"}
              </h2>
            )}
            <p className="mt-1 text-xs text-muted">
              {athlete?.id ? `Athlete ${athlete.id}` : "Connected training account"}
            </p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              <BibTag accent={providers.intervals ? "aqua" : "citron"}>
                intervals.icu {providers.intervals ? "connected" : "off"}
              </BibTag>
              <BibTag accent={providers.garmin ? "aqua" : "citron"}>
                Garmin {providers.garmin ? "connected" : "off"}
              </BibTag>
            </div>
          </div>
          <a
            href="https://intervals.icu/settings"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[color:var(--edge)] bg-surface px-3 py-2 text-xs font-semibold text-on-surface shadow-sticker-sm transition-transform hover:-translate-y-px"
          >
            Edit on intervals.icu
            <ArrowUpRight aria-hidden="true" className="size-3.5" />
          </a>
        </div>
      </ZineCard>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StickerStat
          label="Weight"
          value={formatWeight(athlete?.weightKg ?? null, unitSystem)}
          hint="Used for power-to-weight"
          accent="papaya"
        />
        <StickerStat
          label="Units"
          value={unitSystem === "imperial" ? "Imperial" : "Metric"}
          hint={
            preferences.units === null
              ? "Following your profile"
              : "Set on this device"
          }
          accent="aqua"
        />
        <StickerStat
          label="Timezone"
          value={athlete?.timezone ?? "—"}
          hint="Dates and day boundaries"
          accent="citron"
        />
        <StickerStat
          label="Week starts"
          value={weekChoice === "sun" ? "Sunday" : "Monday"}
          hint="Calendars and report buckets"
          accent="blue"
        />
      </div>

      <ZineSection kicker="Personalise" title="How the tape reads">
        <ZineCard className="divide-y divide-outline">
          <SettingRow
            title="Units"
            description="Distances, weight, and temperature across the dashboard."
          >
            <span id="profile-units-label" className="sr-only">
              Units
            </span>
            <SegmentedControl
              name="profile-units"
              value={unitChoice}
              options={UNIT_OPTIONS}
              onChange={(next) =>
                setPreference({
                  units: next === "auto" ? null : next,
                })
              }
              labelledBy="profile-units-label"
            />
          </SettingRow>
          <SettingRow
            title="Theme"
            description="Light paper, dark ink, or whatever your system prefers."
          >
            <span id="profile-theme-label" className="sr-only">
              Theme
            </span>
            <SegmentedControl
              name="profile-theme"
              value={preferences.theme}
              options={THEME_OPTIONS}
              onChange={(next) => setPreference({ theme: next })}
              labelledBy="profile-theme-label"
            />
          </SettingRow>
          <SettingRow
            title="Accent"
            description="The signal colour on buttons, active tabs, and stamps."
          >
            <AccentPicker
              name="profile-accent"
              value={preferences.accent}
              onChange={(next) => setPreference({ accent: next })}
              ariaLabel="Accent colour"
            />
          </SettingRow>
          <SettingRow
            title="First day of the week"
            description="Applies to the calendar, volume bars, and report buckets."
          >
            <span id="profile-week-start-label" className="sr-only">
              First day of the week
            </span>
            <SegmentedControl
              name="profile-week-start"
              value={weekChoice}
              options={WEEK_OPTIONS}
              onChange={(next) =>
                setPreference({ firstDayOfWeek: next === "sun" ? 0 : 1 })
              }
              labelledBy="profile-week-start-label"
            />
          </SettingRow>
        </ZineCard>
      </ZineSection>

      <div className="grid gap-5 lg:grid-cols-2">
        <ZineSection kicker="Account" title="Connections & access">
          <ZineCard className="divide-y divide-outline">
            <div className="flex items-start gap-3 p-4">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-surface-muted text-muted">
                <ShieldCheck aria-hidden="true" className="size-4" strokeWidth={1.75} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-on-surface">
                  Keys stay on this device
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted">
                  Your intervals.icu and Garmin keys live in an encrypted
                  session cookie. Manage or remove them in settings.
                </p>
                <Link
                  href="/settings"
                  className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-secondary hover:underline"
                >
                  <SlidersHorizontal aria-hidden="true" className="size-3.5" />
                  Open settings
                </Link>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="flex items-center gap-2">
                <UserRound aria-hidden="true" className="size-4 text-muted" />
                <p className="text-xs text-muted">Finished for today?</p>
              </div>
              <SignOutButton variant="outline" size="sm" />
            </div>
          </ZineCard>
        </ZineSection>

        <ZineSection kicker="Shortcuts" title="Jump back in">
          <div className="grid gap-3 sm:grid-cols-2">
            <Link
              href="/training-list"
              className="sticker rounded-2xl bg-surface p-4"
            >
              <Ruler aria-hidden="true" className="size-4 text-muted" />
              <p className="mt-2 text-sm font-semibold text-on-surface">
                Training catalog
              </p>
              <p className="mt-0.5 text-xs text-muted">
                Browse and filter every session
              </p>
            </Link>
            <Link
              href="/dashboard"
              className="sticker rounded-2xl bg-surface p-4"
            >
              <SlidersHorizontal
                aria-hidden="true"
                className="size-4 text-muted"
              />
              <p className="mt-2 text-sm font-semibold text-on-surface">
                Dashboard overview
              </p>
              <p className="mt-0.5 text-xs text-muted">
                Metrics, recent laps, and what is next
              </p>
            </Link>
          </div>
        </ZineSection>
      </div>
    </div>
  );
}
