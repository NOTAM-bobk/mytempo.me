"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Footprints,
  HeartPulse,
  LoaderCircle,
  Users,
} from "lucide-react";
import { CopyPublicIdButton } from "@/components/account/copy-public-id";
import { usePreferences } from "@/components/providers/preferences-provider";
import { AddConnectionForm } from "@/components/settings/connection-forms";
import { AccentPicker } from "@/components/ui/accent-picker";
import { BrandMark } from "@/components/ui/brand";
import { Button, buttonClassName } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { inputClassName } from "@/components/ui/secret-input";
import { ToggleSwitch } from "@/components/ui/toggle-switch";
import {
  SegmentedControl,
  type SegmentedOption,
} from "@/components/ui/segmented-control";
import { useUnitSystem } from "@/hooks/use-unit-system";
import {
  cleanDisplayNameInput,
  DISPLAY_NAME_MAX,
  type AccountInfo,
} from "@/lib/account/rules";
import { ApiClientError, apiJson } from "@/lib/api-client";
import {
  ACCENT_OPTIONS,
  type AccountMode,
  type CalendarView,
  type ThemePreference,
} from "@/lib/prefs";
import type { ProviderStatus } from "@/lib/providers";
import { cn } from "@/lib/utils";
import type { UnitSystem } from "@/lib/units";

type WearableProvider = "intervals" | "garmin";

const STEPS = [
  {
    id: "profile",
    label: "Add your name",
    description: "Your account name and who can find you.",
  },
  {
    id: "mode",
    label: "Choose your mode",
    description: "Athlete trains and plans. Coach manages athletes.",
  },
  {
    id: "wearable",
    label: "Connect a wearable",
    description: "Bring in activities, calendar, sleep, and HRV.",
  },
  {
    id: "settings",
    label: "Pick your basics",
    description: "Units, look, and how your calendar opens.",
  },
  {
    id: "finish",
    label: "Open your dashboard",
    description: "Check your setup and start training.",
  },
] as const;

const ACCOUNT_MODE_OPTIONS: readonly {
  value: AccountMode;
  label: string;
  summary: string;
  points: readonly string[];
  icon: typeof Activity;
}[] = [
  {
    value: "athlete",
    label: "Athlete",
    summary: "Train, plan, and follow your fitness.",
    points: [
      "Calendar, activities, and planning",
      "Fitness, wellness, and progress",
      "AI coach and athlete brain",
    ],
    icon: Footprints,
  },
  {
    value: "coach",
    label: "Coach",
    summary: "Manage athletes, workouts, and messages.",
    points: [
      "Today view and coach calendar",
      "Athletes and workout library",
      "Messages with your athletes",
    ],
    icon: Users,
  },
];

const WEARABLES: readonly {
  id: WearableProvider;
  name: string;
  summary: string;
  icon: typeof Activity;
}[] = [
  {
    id: "intervals",
    name: "intervals.icu",
    summary: "Syncs Garmin, COROS, Wahoo, Zwift, and most watches.",
    icon: Activity,
  },
  {
    id: "garmin",
    name: "Garmin Connect",
    summary: "Adds sleep, HRV, steps, and activities with a Garmin API key.",
    icon: HeartPulse,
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

export function OnboardingFlow({
  account,
  providers,
}: {
  account: AccountInfo;
  providers: Pick<ProviderStatus, "intervals" | "garmin">;
}) {
  const { preferences, setPreference } = usePreferences();
  const [stepIndex, setStepIndex] = useState(0);
  const nameId = useId();
  const nameErrorId = useId();
  const publicLabelId = useId();
  const [savedProfile, setSavedProfile] = useState({
    displayName: account.displayName,
    namePublic: account.namePublic,
  });
  const [nameInput, setNameInput] = useState(account.displayName);
  const [namePublic, setNamePublic] = useState(account.namePublic);
  const [nameError, setNameError] = useState<string | undefined>();
  const [profileError, setProfileError] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [activeWearable, setActiveWearable] = useState<WearableProvider>(
    providers.garmin && !providers.intervals ? "garmin" : "intervals",
  );
  const [connectedNow, setConnectedNow] = useState<
    Partial<Record<WearableProvider, boolean>>
  >({});
  const headingRef = useRef<HTMLHeadingElement>(null);
  const didMountRef = useRef(false);

  const connected = {
    intervals: providers.intervals || Boolean(connectedNow.intervals),
    garmin: providers.garmin || Boolean(connectedNow.garmin),
  };
  const unitSystem = useUnitSystem(connected.intervals);
  const hasWearable = connected.intervals || connected.garmin;
  const isCoachMode = preferences.accountMode === "coach";
  const homeHref = isCoachMode
    ? "/coach"
    : connected.intervals
      ? "/calendar"
      : connected.garmin
        ? "/fitness"
        : "/settings";
  const homeLabel = isCoachMode
    ? "Open Coach home"
    : connected.intervals
      ? "Open calendar"
      : connected.garmin
        ? "Open Recovery"
        : "Open Settings";
  const modeLabel = isCoachMode ? "Coach" : "Athlete";

  const accentLabel =
    ACCENT_OPTIONS.find((option) => option.value === preferences.accent)
      ?.label ?? "Papaya";
  const themeLabel =
    preferences.theme === "light"
      ? "Light"
      : preferences.theme === "dark"
        ? "Dark"
        : "System";
  const weekLabel = preferences.firstDayOfWeek === 1 ? "Monday" : "Sunday";
  const viewLabel =
    preferences.defaultCalendarView === "week"
      ? "Week"
      : preferences.defaultCalendarView === "month"
        ? "Month"
        : "Agenda";
  const unitLabel = unitSystem === "imperial" ? "Imperial" : "Metric";

  const wearableSummary =
    connected.intervals && connected.garmin
      ? "intervals.icu and Garmin Connect"
      : connected.intervals
        ? "intervals.icu"
        : connected.garmin
          ? "Garmin Connect"
          : "Not connected yet";

  useEffect(() => {
    window.scrollTo({ top: 0 });
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    headingRef.current?.focus({ preventScroll: true });
  }, [stepIndex]);

  function goToStep(next: number) {
    setStepIndex(next);
  }

  async function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingProfile) return;
    setNameError(undefined);
    setProfileError(null);
    const cleaned = cleanDisplayNameInput(nameInput);
    if (cleaned.length < 2) {
      setNameError("Enter your name, at least 2 characters.");
      return;
    }
    if (cleaned.length > DISPLAY_NAME_MAX) {
      setNameError("Keep your name to 60 characters or fewer.");
      return;
    }
    if (
      cleaned === savedProfile.displayName &&
      namePublic === savedProfile.namePublic
    ) {
      goToStep(1);
      return;
    }
    setSavingProfile(true);
    try {
      const data = await apiJson<{ ok: true; account: AccountInfo }>(
        "/api/account",
        {
          method: "PATCH",
          body: JSON.stringify({ displayName: cleaned, namePublic }),
        },
      );
      setSavedProfile({
        displayName: data.account.displayName,
        namePublic: data.account.namePublic,
      });
      setNameInput(data.account.displayName);
      setNamePublic(data.account.namePublic);
      goToStep(1);
    } catch (caught) {
      if (caught instanceof ApiClientError) {
        if (caught.field === "displayName") setNameError(caught.message);
        else setProfileError(caught.message);
      } else {
        setProfileError("Could not save your name. Try again.");
      }
    } finally {
      setSavingProfile(false);
    }
  }

  function handleConnected() {
    setConnectedNow((current) => ({
      ...current,
      [activeWearable]: true,
    }));
  }

  const activeWearableMeta =
    WEARABLES.find((item) => item.id === activeWearable) ?? WEARABLES[0]!;

  return (
    <main className="min-h-dvh bg-background px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-[calc(0.75rem+env(safe-area-inset-top))] sm:px-6 sm:pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pt-[calc(1.5rem+env(safe-area-inset-top))] lg:grid lg:place-items-center lg:px-8">
      <div className="mx-auto grid w-full max-w-5xl overflow-hidden rounded-[1.75rem] bg-surface shadow-panel lg:grid-cols-[19rem_minmax(0,1fr)]">
        <aside className="relative flex flex-col justify-between overflow-hidden bg-[#0b2428] px-5 py-5 text-[#eef5f2] sm:px-7 sm:py-7 lg:min-h-[42rem] lg:px-8 lg:py-9">
          <div>
            <div className="flex items-center gap-2.5">
              <BrandMark size={30} />
              <span className="wordmark text-[1.1rem] leading-none text-[#eef5f2]">
                zone2.fyi
              </span>
            </div>

            <div className="mt-8 hidden lg:block">
              <p className="text-xs font-semibold tracking-wide text-[#5fe0cc]">
                Account setup
              </p>
              <h2 className="display-title mt-2.5 text-[1.85rem] leading-[1.08] text-[#eef5f2]">
                Your first week starts here.
              </h2>
              <p className="mt-3 max-w-[16.5rem] text-sm leading-relaxed text-[#b9cfcb]">
                Connect your training data, choose the basics, and head to
                your dashboard.
              </p>
            </div>
          </div>

          <ol className="mt-7 hidden lg:block" aria-label="Setup steps">
            {STEPS.map((step, index) => {
              const done = index < stepIndex;
              const current = index === stepIndex;
              return (
                <li
                  key={step.id}
                  aria-current={current ? "step" : undefined}
                  className="relative flex gap-3 pb-6 last:pb-0"
                >
                  {index < STEPS.length - 1 ? (
                    <span
                      aria-hidden="true"
                      className="absolute left-4 top-8 h-[calc(100%-1.5rem)] w-px bg-white/15"
                    />
                  ) : null}
                  <span
                    aria-hidden="true"
                    className={cn(
                      "relative z-10 grid size-8 shrink-0 place-items-center rounded-full border text-xs font-semibold",
                      done &&
                        "border-[#5fe0cc] bg-[#5fe0cc] text-[#003731]",
                      current &&
                        "border-[#ff9a70] bg-[#ff9a70] text-[#3b1200]",
                      !done &&
                        !current &&
                        "border-white/20 text-[#b9cfcb]",
                    )}
                  >
                    {done ? (
                      <Check className="size-4" strokeWidth={2.4} />
                    ) : (
                      index + 1
                    )}
                  </span>
                  <div className="min-w-0">
                    <p
                      className={cn(
                        "text-sm font-semibold",
                        current
                          ? "text-[#eef5f2]"
                          : done
                            ? "text-[#d8e8e4]"
                            : "text-[#9db5b1]",
                      )}
                    >
                      {step.label}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#8aa3a0]">
                      {step.description}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>

          <div className="mt-5 lg:mt-8">
            <div className="lg:hidden">
              <p className="text-xs font-medium text-[#5fe0cc]">
                Step {stepIndex + 1} of {STEPS.length}
              </p>
              <p className="mt-1 text-base font-semibold text-[#eef5f2]">
                {STEPS[stepIndex]!.label}
              </p>
              <div className="mt-3 flex gap-1.5" aria-hidden="true">
                {STEPS.map((step, index) => (
                  <span
                    key={step.id}
                    className={cn(
                      "h-1 flex-1 rounded-full",
                      index <= stepIndex ? "bg-[#ff9a70]" : "bg-white/15",
                    )}
                  />
                ))}
              </div>
            </div>
            <p className="hidden text-xs leading-relaxed text-[#8aa3a0] lg:block">
              Wearable keys stay in this browser&apos;s encrypted session.
            </p>
          </div>
        </aside>

        <section className="min-w-0 bg-surface px-5 py-6 sm:px-8 sm:py-8 lg:px-10 lg:py-10">
          {stepIndex === 0 ? (
            <form onSubmit={handleProfileSubmit} noValidate>
              <h1
                ref={headingRef}
                tabIndex={-1}
                className="display-title text-[1.7rem] leading-[1.08] text-on-surface focus:outline-none sm:text-[2.05rem]"
              >
                What should we call you?
              </h1>
              <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-muted">
                This is your account name. It shows in the app and beside
                your messages. You can change it later in Settings.
              </p>

              <div className="mt-6 divide-y divide-outline rounded-xl border border-outline">
                <div className="px-4 py-4 sm:px-5">
                  <label
                    htmlFor={nameId}
                    className="block text-sm font-medium text-on-surface"
                  >
                    Your name
                  </label>
                  <input
                    id={nameId}
                    name="displayName"
                    type="text"
                    value={nameInput}
                    onChange={(event) => {
                      setNameInput(event.target.value);
                      setNameError(undefined);
                      setProfileError(null);
                    }}
                    maxLength={DISPLAY_NAME_MAX}
                    autoComplete="name"
                    required
                    placeholder="e.g. Alex Morgan"
                    disabled={savingProfile}
                    aria-invalid={nameError ? true : undefined}
                    aria-describedby={nameError ? nameErrorId : undefined}
                    className={inputClassName(
                      Boolean(nameError),
                      "mt-1.5 sm:max-w-md",
                    )}
                  />
                  {nameError ? (
                    <p
                      id={nameErrorId}
                      role="alert"
                      className="mt-1.5 text-sm text-error"
                    >
                      {nameError}
                    </p>
                  ) : null}
                </div>

                <div className="grid gap-3 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-6 sm:px-5">
                  <div>
                    <p
                      id={publicLabelId}
                      className="text-sm font-medium text-on-surface"
                    >
                      Public account
                    </p>
                    <p className="mt-1 max-w-md text-xs leading-relaxed text-muted">
                      When on, people can search for your name in Messages and
                      add you to groups. When off, they can add you only with
                      your public ID.
                    </p>
                  </div>
                  <ToggleSwitch
                    labelledBy={publicLabelId}
                    checked={namePublic}
                    disabled={savingProfile}
                    onChange={(next) => {
                      setNamePublic(next);
                      setProfileError(null);
                    }}
                  />
                </div>
              </div>

              {profileError ? (
                <div className="mt-4">
                  <InlineAlert tone="error">{profileError}</InlineAlert>
                </div>
              ) : null}

              <div className="mt-7 flex flex-wrap items-center justify-end gap-3 border-t border-outline pt-5">
                <Button type="submit" size="lg" disabled={savingProfile}>
                  {savingProfile ? (
                    <LoaderCircle
                      aria-hidden="true"
                      className="size-4 animate-spin motion-reduce:animate-none"
                    />
                  ) : null}
                  {savingProfile ? "Saving..." : "Continue"}
                  {savingProfile ? null : (
                    <ArrowRight
                      aria-hidden="true"
                      className="size-4"
                      strokeWidth={1.9}
                    />
                  )}
                </Button>
              </div>
            </form>
          ) : null}

          {stepIndex === 1 ? (
            <>
              <h1
                ref={headingRef}
                tabIndex={-1}
                className="display-title text-[1.7rem] leading-[1.08] text-on-surface focus:outline-none sm:text-[2.05rem]"
              >
                Will you use zone2.fyi as an athlete or a coach?
              </h1>
              <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-muted">
                This sets your sidebar and home page. You can switch modes any
                time from the account menu.
              </p>

              <div
                role="radiogroup"
                aria-label="Account mode"
                className="mt-5 grid gap-3 sm:grid-cols-2"
              >
                {ACCOUNT_MODE_OPTIONS.map((option) => {
                  const Icon = option.icon;
                  const selected = preferences.accountMode === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() =>
                        setPreference({ accountMode: option.value })
                      }
                      className={cn(
                        "flex flex-col rounded-xl border p-4 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                        selected
                          ? "border-primary bg-primary-container/45"
                          : "border-outline bg-surface-muted/35 hover:bg-surface-muted",
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span
                          aria-hidden="true"
                          className={cn(
                            "grid size-9 place-items-center rounded-lg",
                            selected
                              ? "bg-primary text-on-primary"
                              : "bg-surface-muted text-muted",
                          )}
                        >
                          <Icon className="size-4" strokeWidth={1.85} />
                        </span>
                        {selected ? (
                          <CheckCircle2
                            aria-hidden="true"
                            className="size-4 text-secondary"
                            strokeWidth={2}
                          />
                        ) : null}
                      </div>
                      <p className="mt-3 text-sm font-semibold text-on-surface">
                        {option.label}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-muted">
                        {option.summary}
                      </p>
                      <ul className="mt-3 space-y-1">
                        {option.points.map((point) => (
                          <li
                            key={point}
                            className="flex items-start gap-1.5 text-xs leading-relaxed text-muted"
                          >
                            <Check
                              aria-hidden="true"
                              className="mt-0.5 size-3 shrink-0 text-secondary"
                              strokeWidth={2.4}
                            />
                            {point}
                          </li>
                        ))}
                      </ul>
                    </button>
                  );
                })}
              </div>

              <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-outline pt-5">
                <Button variant="outline" size="lg" onClick={() => goToStep(0)}>
                  <ArrowLeft
                    aria-hidden="true"
                    className="size-4"
                    strokeWidth={1.9}
                  />
                  Back
                </Button>
                <p className="order-last w-full text-xs text-muted sm:order-none sm:w-auto">
                  You picked {modeLabel.toLowerCase()} mode.
                </p>
                <Button size="lg" onClick={() => goToStep(2)}>
                  Continue
                  <ArrowRight
                    aria-hidden="true"
                    className="size-4"
                    strokeWidth={1.9}
                  />
                </Button>
              </div>
            </>
          ) : null}

          {stepIndex === 2 ? (
            <>
              <h1
                ref={headingRef}
                tabIndex={-1}
                className="display-title text-[1.7rem] leading-[1.08] text-on-surface focus:outline-none sm:text-[2.05rem]"
              >
                Connect your wearable
              </h1>
              <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-muted">
                Pick where your training data comes from. You can add another
                source or change this later in Settings.
              </p>

              <div
                role="tablist"
                aria-label="Wearable connection"
                className="mt-5 grid gap-3 sm:grid-cols-2"
              >
                {WEARABLES.map((wearable) => {
                  const Icon = wearable.icon;
                  const selected = activeWearable === wearable.id;
                  const isConnected = connected[wearable.id];
                  return (
                    <button
                      key={wearable.id}
                      id={`wearable-tab-${wearable.id}`}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      aria-controls="wearable-panel"
                      onClick={() => setActiveWearable(wearable.id)}
                      className={cn(
                        "rounded-xl border p-4 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                        selected
                          ? "border-primary bg-primary-container/45"
                          : "border-outline bg-surface-muted/35 hover:bg-surface-muted",
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span
                          aria-hidden="true"
                          className={cn(
                            "grid size-9 place-items-center rounded-lg",
                            selected
                              ? "bg-primary text-on-primary"
                              : "bg-surface-muted text-muted",
                          )}
                        >
                          <Icon className="size-4" strokeWidth={1.85} />
                        </span>
                        {isConnected ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-secondary">
                            <CheckCircle2
                              aria-hidden="true"
                              className="size-3.5"
                              strokeWidth={2}
                            />
                            Connected
                          </span>
                        ) : wearable.id === "intervals" ? (
                          <span className="rounded-full bg-surface px-2 py-0.5 text-[0.68rem] font-medium text-muted">
                            Recommended
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-3 text-sm font-semibold text-on-surface">
                        {wearable.name}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-muted">
                        {wearable.summary}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div
                id="wearable-panel"
                role="tabpanel"
                aria-labelledby={`wearable-tab-${activeWearable}`}
                className="mt-4"
              >
                {connected[activeWearable] ? (
                  <div className="rounded-xl border border-[color-mix(in_oklab,var(--data)_30%,transparent)] bg-data-soft px-4 py-4 sm:px-5">
                    <div className="flex items-start gap-3">
                      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-secondary text-on-secondary">
                        <Check
                          aria-hidden="true"
                          className="size-4"
                          strokeWidth={2.4}
                        />
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-on-surface">
                          {activeWearableMeta.name} is connected.
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-muted">
                          {activeWearable === "intervals"
                            ? "Your calendar, activities, and fitness will load from intervals.icu."
                            : "Sleep, HRV, steps, and activities will load in Recovery."}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-outline bg-surface-muted/25 px-4 pb-4 pt-3 sm:px-5">
                    <AddConnectionForm
                      provider={activeWearable}
                      onConnected={handleConnected}
                    />
                  </div>
                )}
              </div>

              <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-outline pt-5">
                <div className="flex flex-wrap items-center gap-4">
                  <Button variant="outline" size="lg" onClick={() => goToStep(1)}>
                    <ArrowLeft
                      aria-hidden="true"
                      className="size-4"
                      strokeWidth={1.9}
                    />
                    Back
                  </Button>
                  <button
                    type="button"
                    onClick={() => goToStep(3)}
                    className="rounded-md text-sm font-medium text-muted underline-offset-4 transition-colors hover:text-on-surface hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    I&apos;ll connect later
                  </button>
                </div>
                <Button
                  size="lg"
                  disabled={!hasWearable}
                  onClick={() => goToStep(3)}
                >
                  Continue
                  <ArrowRight
                    aria-hidden="true"
                    className="size-4"
                    strokeWidth={1.9}
                  />
                </Button>
              </div>
            </>
          ) : null}

          {stepIndex === 3 ? (
            <>
              <h1
                ref={headingRef}
                tabIndex={-1}
                className="display-title text-[1.7rem] leading-[1.08] text-on-surface focus:outline-none sm:text-[2.05rem]"
              >
                Set up your main settings
              </h1>
              <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-muted">
                These apply right away. You can change them any time from
                Settings.
              </p>

              <div className="mt-6 divide-y divide-outline rounded-xl border border-outline">
                <div className="grid gap-3 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-6 sm:px-5">
                  <div>
                    <h2
                      id="onboarding-units-label"
                      className="text-sm font-medium text-on-surface"
                    >
                      Units
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-muted">
                      Distance, pace, speed, elevation, and temperature.
                    </p>
                  </div>
                  <SegmentedControl
                    name="onboarding-units"
                    value={unitSystem}
                    options={UNIT_OPTIONS}
                    onChange={(value) => setPreference({ units: value })}
                    labelledBy="onboarding-units-label"
                    size="md"
                  />
                </div>

                <div className="grid gap-3 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-6 sm:px-5">
                  <div>
                    <h2
                      id="onboarding-theme-label"
                      className="text-sm font-medium text-on-surface"
                    >
                      Theme
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-muted">
                      System follows your device. Light and dark apply right
                      away.
                    </p>
                  </div>
                  <SegmentedControl
                    name="onboarding-theme"
                    value={preferences.theme}
                    options={THEME_OPTIONS}
                    onChange={(value) => setPreference({ theme: value })}
                    labelledBy="onboarding-theme-label"
                    size="md"
                  />
                </div>

                <div className="grid gap-3 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-6 sm:px-5">
                  <div>
                    <h2
                      id="onboarding-accent-label"
                      className="text-sm font-medium text-on-surface"
                    >
                      Accent color
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-muted">
                      The signal color for buttons and highlights.
                    </p>
                  </div>
                  <AccentPicker
                    name="onboarding-accent"
                    value={preferences.accent}
                    onChange={(value) => setPreference({ accent: value })}
                    labelledBy="onboarding-accent-label"
                    className="rounded-lg border border-outline bg-surface-muted p-0.5"
                  />
                </div>

                <div className="grid gap-3 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-6 sm:px-5">
                  <div>
                    <h2
                      id="onboarding-week-label"
                      className="text-sm font-medium text-on-surface"
                    >
                      Week starts on
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-muted">
                      Sets the first column of your calendar.
                    </p>
                  </div>
                  <SegmentedControl
                    name="onboarding-week-start"
                    value={preferences.firstDayOfWeek === 1 ? "1" : "0"}
                    options={WEEK_START_OPTIONS}
                    onChange={(value) =>
                      setPreference({
                        firstDayOfWeek: value === "1" ? 1 : 0,
                      })
                    }
                    labelledBy="onboarding-week-label"
                    size="md"
                  />
                </div>

                <div className="grid gap-3 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-6 sm:px-5">
                  <div>
                    <h2
                      id="onboarding-view-label"
                      className="text-sm font-medium text-on-surface"
                    >
                      Calendar opens to
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-muted">
                      Pick the view you want to see first.
                    </p>
                  </div>
                  <SegmentedControl
                    name="onboarding-calendar-view"
                    value={preferences.defaultCalendarView}
                    options={VIEW_OPTIONS}
                    onChange={(value) =>
                      setPreference({ defaultCalendarView: value })
                    }
                    labelledBy="onboarding-view-label"
                    size="md"
                  />
                </div>
              </div>

              <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-outline pt-5">
                <Button variant="outline" size="lg" onClick={() => goToStep(2)}>
                  <ArrowLeft
                    aria-hidden="true"
                    className="size-4"
                    strokeWidth={1.9}
                  />
                  Back
                </Button>
                <p className="order-last w-full text-xs text-muted sm:order-none sm:w-auto">
                  Changes save automatically.
                </p>
                <Button size="lg" onClick={() => goToStep(4)}>
                  Continue
                  <ArrowRight
                    aria-hidden="true"
                    className="size-4"
                    strokeWidth={1.9}
                  />
                </Button>
              </div>
            </>
          ) : null}

          {stepIndex === 4 ? (
            <>
              <h1
                ref={headingRef}
                tabIndex={-1}
                className="display-title text-[1.7rem] leading-[1.08] text-on-surface focus:outline-none sm:text-[2.05rem]"
              >
                Your training home is ready
              </h1>
              <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-muted">
                Check your setup, then open your dashboard. You can change
                any of this in Settings.
              </p>

              <div className="mt-6 overflow-hidden rounded-xl border border-outline">
                <div className="flex flex-col gap-3 bg-surface-muted/45 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-5">
                  <div>
                    <p className="text-sm font-medium text-on-surface">
                      Your public ID
                    </p>
                    <p className="mt-1 max-w-md text-xs leading-relaxed text-muted">
                      Share this in Messages so people can find you. It never
                      changes.
                    </p>
                  </div>
                  <div className="flex w-fit shrink-0 items-center gap-2 rounded-lg border border-outline bg-surface py-1.5 pl-3 pr-1.5">
                    <code className="font-mono text-sm font-semibold tracking-wide text-on-surface">
                      {account.publicId}
                    </code>
                    <CopyPublicIdButton
                      publicId={account.publicId}
                      showLabel
                    />
                  </div>
                </div>

                <dl className="divide-y divide-outline">
                  <div className="grid gap-1.5 px-4 py-3.5 sm:grid-cols-[8.5rem_minmax(0,1fr)_auto] sm:items-center sm:gap-4 sm:px-5">
                    <dt className="text-xs font-medium text-muted">Mode</dt>
                    <dd className="text-sm font-medium text-on-surface">
                      {modeLabel}
                    </dd>
                    <button
                      type="button"
                      onClick={() => goToStep(1)}
                      aria-label="Change account mode"
                      className="w-fit rounded-md text-xs font-medium text-secondary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      Change
                    </button>
                  </div>
                  <div className="grid gap-1.5 px-4 py-3.5 sm:grid-cols-[8.5rem_minmax(0,1fr)_auto] sm:items-center sm:gap-4 sm:px-5">
                    <dt className="text-xs font-medium text-muted">Wearable</dt>
                    <dd className="text-sm font-medium text-on-surface">
                      {wearableSummary}
                    </dd>
                    <button
                      type="button"
                      onClick={() => goToStep(2)}
                      aria-label="Change wearable"
                      className="w-fit rounded-md text-xs font-medium text-secondary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      Change
                    </button>
                  </div>
                  <div className="grid gap-1.5 px-4 py-3.5 sm:grid-cols-[8.5rem_minmax(0,1fr)_auto] sm:items-center sm:gap-4 sm:px-5">
                    <dt className="text-xs font-medium text-muted">Units</dt>
                    <dd className="text-sm font-medium text-on-surface">
                      {unitLabel}
                    </dd>
                    <button
                      type="button"
                      onClick={() => goToStep(3)}
                      aria-label="Change units and appearance"
                      className="w-fit rounded-md text-xs font-medium text-secondary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      Change
                    </button>
                  </div>
                  <div className="grid gap-1.5 px-4 py-3.5 sm:grid-cols-[8.5rem_minmax(0,1fr)_auto] sm:items-center sm:gap-4 sm:px-5">
                    <dt className="text-xs font-medium text-muted">
                      Appearance
                    </dt>
                    <dd className="text-sm font-medium text-on-surface">
                      {themeLabel} theme, {accentLabel} accent
                    </dd>
                    <button
                      type="button"
                      onClick={() => goToStep(3)}
                      aria-label="Change appearance"
                      className="w-fit rounded-md text-xs font-medium text-secondary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      Change
                    </button>
                  </div>
                  <div className="grid gap-1.5 px-4 py-3.5 sm:grid-cols-[8.5rem_minmax(0,1fr)_auto] sm:items-center sm:gap-4 sm:px-5">
                    <dt className="text-xs font-medium text-muted">Calendar</dt>
                    <dd className="text-sm font-medium text-on-surface">
                      {weekLabel} start, opens to {viewLabel.toLowerCase()}
                    </dd>
                    <button
                      type="button"
                      onClick={() => goToStep(3)}
                      aria-label="Change calendar settings"
                      className="w-fit rounded-md text-xs font-medium text-secondary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      Change
                    </button>
                  </div>
                  <div className="grid gap-1.5 px-4 py-3.5 sm:grid-cols-[8.5rem_minmax(0,1fr)_auto] sm:items-center sm:gap-4 sm:px-5">
                    <dt className="text-xs font-medium text-muted">Name</dt>
                    <dd className="min-w-0 break-words text-sm font-medium text-on-surface">
                      {savedProfile.displayName}
                      <span className="font-normal text-muted">
                        {savedProfile.namePublic
                          ? " · Public account"
                          : " · Private account"}
                      </span>
                    </dd>
                    <button
                      type="button"
                      onClick={() => goToStep(0)}
                      aria-label="Change name and public account"
                      className="w-fit rounded-md text-xs font-medium text-secondary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      Change
                    </button>
                  </div>
                  <div className="grid gap-1.5 px-4 py-3.5 sm:grid-cols-[8.5rem_minmax(0,1fr)] sm:items-center sm:gap-4 sm:px-5">
                    <dt className="text-xs font-medium text-muted">
                      Account
                    </dt>
                    <dd className="min-w-0 break-words text-sm font-medium text-on-surface">
                      {account.email}
                    </dd>
                  </div>
                </dl>
              </div>

              {!hasWearable ? (
                <p className="mt-4 rounded-xl bg-surface-muted/60 px-4 py-3 text-xs leading-relaxed text-muted">
                  No wearable is connected yet. Open Settings to connect
                  intervals.icu or Garmin Connect when you are ready.
                </p>
              ) : null}

              <div className="mt-7 flex flex-wrap items-center gap-3 border-t border-outline pt-5">
                <Link
                  href={homeHref}
                  className={buttonClassName({ size: "lg" })}
                >
                  {homeLabel}
                  <ArrowRight
                    aria-hidden="true"
                    className="size-4"
                    strokeWidth={1.9}
                  />
                </Link>
                {homeHref !== "/settings" ? (
                  <Link
                    href="/settings"
                    className={buttonClassName({
                      variant: "outline",
                      size: "lg",
                    })}
                  >
                    Open Settings
                  </Link>
                ) : null}
              </div>
            </>
          ) : null}
        </section>
      </div>
    </main>
  );
}
