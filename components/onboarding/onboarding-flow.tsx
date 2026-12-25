"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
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
import {
  CoachFirstAthleteStep,
  type FirstAthleteRequest,
} from "@/components/onboarding/coach-first-athlete-step";
import { usePreferences } from "@/components/providers/preferences-provider";
import { AddConnectionForm } from "@/components/settings/connection-forms";
import { AccentPicker } from "@/components/ui/accent-picker";
import { Button, buttonClassName } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { Mascot } from "@/components/ui/mascot";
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

type StepId =
  | "profile"
  | "mode"
  | "athlete"
  | "wearable"
  | "settings"
  | "finish";

type OnboardingStep = {
  id: StepId;
  label: string;
};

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

function summaryChangeClass(): string {
  return "w-fit rounded-md text-xs font-medium text-secondary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
}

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
  const headingRef = useRef<HTMLHeadingElement>(null);
  const didMountRef = useRef(false);
  const [savedProfile, setSavedProfile] = useState({
    displayName: account.displayName,
    namePublic: account.namePublic,
  });
  const [nameInput, setNameInput] = useState(account.displayName);
  const [namePublic, setNamePublic] = useState(account.namePublic);
  const [nameError, setNameError] = useState<string | undefined>();
  const [profileError, setProfileError] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [firstAthlete, setFirstAthlete] =
    useState<FirstAthleteRequest | null>(null);
  const [activeWearable, setActiveWearable] = useState<WearableProvider>(
    providers.garmin && !providers.intervals ? "garmin" : "intervals",
  );
  const [connectedNow, setConnectedNow] = useState<
    Partial<Record<WearableProvider, boolean>>
  >({});

  const connected = {
    intervals: providers.intervals || Boolean(connectedNow.intervals),
    garmin: providers.garmin || Boolean(connectedNow.garmin),
  };
  const unitSystem = useUnitSystem(connected.intervals);
  const hasWearable = connected.intervals || connected.garmin;
  const isCoachMode = preferences.accountMode === "coach";

  const steps = useMemo<OnboardingStep[]>(() => {
    const list: OnboardingStep[] = [
      { id: "profile", label: "Name" },
      { id: "mode", label: "Mode" },
    ];
    if (preferences.accountMode === "coach") {
      list.push({ id: "athlete", label: "First athlete" });
    }
    list.push(
      { id: "wearable", label: "Wearable" },
      { id: "settings", label: "Basics" },
      { id: "finish", label: "Finish" },
    );
    return list;
  }, [preferences.accountMode]);

  const safeStepIndex = Math.min(stepIndex, steps.length - 1);
  const currentStep = steps[safeStepIndex]!;

  const destinationLabel = isCoachMode
    ? "Coach home"
    : connected.intervals
      ? "your calendar"
      : connected.garmin
        ? "Recovery"
        : "Settings";
  const homeHref = isCoachMode
    ? "/coach"
    : connected.intervals
      ? "/calendar"
      : connected.garmin
        ? "/fitness"
        : "/settings";

  const modeLabel = isCoachMode ? "Coach" : "Athlete";
  const accentLabel =
    ACCENT_OPTIONS.find((option) => option.value === preferences.accent)
      ?.label ?? "Neutral";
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
  }, [safeStepIndex]);

  function goToStep(next: number) {
    setStepIndex(Math.max(0, Math.min(next, steps.length - 1)));
  }

  function goTo(id: StepId) {
    const next = steps.findIndex((step) => step.id === id);
    if (next >= 0) setStepIndex(next);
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
      goTo("mode");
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
      goTo("mode");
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

  const headingClass =
    "display-title text-[1.55rem] leading-tight text-on-surface focus:outline-none sm:text-[1.85rem]";
  const introClass = "mt-2 max-w-xl text-sm leading-relaxed text-muted";
  const footerClass =
    "mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-outline pt-5";
  const backIcon = (
    <ArrowLeft aria-hidden="true" className="size-4" strokeWidth={1.9} />
  );
  const nextIcon = (
    <ArrowRight aria-hidden="true" className="size-4" strokeWidth={1.9} />
  );

  return (
    <main className="stage-glow min-h-dvh px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-[calc(0.75rem+env(safe-area-inset-top))] sm:px-6 sm:pb-10 sm:pt-4 md:px-8">
      <div className="mx-auto w-full max-w-2xl">
        <header className="flex items-center justify-between gap-3 py-2">
          <div className="flex items-center gap-2">
            <Mascot
              bare
              pose="run"
              size={36}
              className="-rotate-6 opacity-90"
            />
            <span className="wordmark text-[1.1rem] leading-none text-on-surface">
              zone2.fyi
            </span>
          </div>
          <p className="tnum text-xs text-muted">
            Step {safeStepIndex + 1} of {steps.length}
          </p>
        </header>

        <div
          role="progressbar"
          aria-label="Setup progress"
          aria-valuemin={1}
          aria-valuemax={steps.length}
          aria-valuenow={safeStepIndex + 1}
          className="mt-3 flex gap-1.5"
        >
          {steps.map((item, index) => (
            <span
              key={item.id}
              aria-hidden="true"
              className={cn(
                "h-1 flex-1 rounded-full transition-colors duration-200 motion-reduce:transition-none",
                index <= safeStepIndex ? "bg-primary" : "bg-surface-container",
              )}
            />
          ))}
        </div>

        <section className="mt-5 rounded-2xl surface-3d p-5 shadow-panel sm:p-7">
          {currentStep.id === "profile" ? (
            <form onSubmit={handleProfileSubmit} noValidate>
              <h1 ref={headingRef} tabIndex={-1} className={headingClass}>
                What&apos;s your name?
              </h1>
              <p className={introClass}>
                This is how you show up in zone2.fyi. You can change it later in
                Settings.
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
                    className={inputClassName(Boolean(nameError), "mt-1.5")}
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

              <div className={footerClass}>
                <p className="hidden text-xs text-muted sm:block">
                  Your name and public setting save together.
                </p>
                <Button
                  type="submit"
                  size="lg"
                  disabled={savingProfile}
                  className="ml-auto"
                >
                  {savingProfile ? (
                    <LoaderCircle
                      aria-hidden="true"
                      className="size-4 animate-spin motion-reduce:animate-none"
                    />
                  ) : null}
                  {savingProfile ? "Saving..." : "Continue"}
                  {savingProfile ? null : nextIcon}
                </Button>
              </div>
            </form>
          ) : null}

          {currentStep.id === "mode" ? (
            <>
              <h1 ref={headingRef} tabIndex={-1} className={headingClass}>
                Athlete or coach?
              </h1>
              <p className={introClass}>
                This sets your navigation and home page. You can switch modes
                any time from the account menu.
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
                    <label
                      key={option.value}
                      className={cn(
                        "flex cursor-pointer flex-col rounded-xl border p-4 transition-colors duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring",
                        selected
                          ? "border-primary bg-primary-container/45"
                          : "border-outline bg-surface hover:bg-surface-muted/60",
                      )}
                    >
                      <input
                        type="radio"
                        name="onboarding-account-mode"
                        value={option.value}
                        checked={selected}
                        onChange={() =>
                          setPreference({ accountMode: option.value })
                        }
                        className="sr-only"
                      />
                      <span className="flex items-start justify-between gap-2">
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
                      </span>
                      <span className="mt-3 block text-sm font-semibold text-on-surface">
                        {option.label}
                      </span>
                      <span className="mt-1 block text-xs leading-relaxed text-muted">
                        {option.summary}
                      </span>
                      <span className="mt-3 block space-y-1">
                        {option.points.map((point) => (
                          <span
                            key={point}
                            className="flex items-start gap-1.5 text-xs leading-relaxed text-muted"
                          >
                            <Check
                              aria-hidden="true"
                              className="mt-0.5 size-3 shrink-0 text-secondary"
                              strokeWidth={2.4}
                            />
                            {point}
                          </span>
                        ))}
                      </span>
                    </label>
                  );
                })}
              </div>

              <div className={footerClass}>
                <Button
                  variant="outline"
                  size="lg"
                  onClick={() => goTo("profile")}
                >
                  {backIcon}
                  Back
                </Button>
                <p className="order-last w-full text-xs text-muted sm:order-none sm:w-auto">
                  {isCoachMode
                    ? "Next: add your first athlete."
                    : "Athlete mode picks Calendar as your home."}
                </p>
                <Button size="lg" onClick={() => goToStep(2)}>
                  {isCoachMode ? "Add your first athlete" : "Continue"}
                  {nextIcon}
                </Button>
              </div>
            </>
          ) : null}

          {currentStep.id === "athlete" ? (
            <>
              <h1 ref={headingRef} tabIndex={-1} className={headingClass}>
                Add your first athlete
              </h1>
              <p className={introClass}>
                Search by public name or public ID. They get a request to
                accept, then their training shows up in your Athletes list.
              </p>

              <CoachFirstAthleteStep
                requested={firstAthlete}
                onRequested={setFirstAthlete}
              />

              <div className={footerClass}>
                <Button
                  variant="outline"
                  size="lg"
                  onClick={() => goTo("mode")}
                >
                  {backIcon}
                  Back
                </Button>
                <div className="flex flex-wrap items-center gap-2">
                  {firstAthlete ? null : (
                    <Button
                      variant="ghost"
                      size="lg"
                      onClick={() => goTo("wearable")}
                    >
                      Skip for now
                    </Button>
                  )}
                  <Button size="lg" onClick={() => goTo("wearable")}>
                    Continue
                    {nextIcon}
                  </Button>
                </div>
              </div>
            </>
          ) : null}

          {currentStep.id === "wearable" ? (
            <>
              <h1 ref={headingRef} tabIndex={-1} className={headingClass}>
                Connect your wearable
              </h1>
              <p className={introClass}>
                Pick where your training data comes from. You can add another
                source or change this later in Settings.
              </p>

              <div
                role="radiogroup"
                aria-label="Wearable connection"
                className="mt-5 grid gap-3 sm:grid-cols-2"
              >
                {WEARABLES.map((wearable) => {
                  const Icon = wearable.icon;
                  const selected = activeWearable === wearable.id;
                  const isConnected = connected[wearable.id];
                  return (
                    <label
                      key={wearable.id}
                      className={cn(
                        "cursor-pointer rounded-xl border p-4 transition-colors duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring",
                        selected
                          ? "border-primary bg-primary-container/45"
                          : "border-outline bg-surface hover:bg-surface-muted/60",
                      )}
                    >
                      <input
                        type="radio"
                        name="onboarding-wearable"
                        value={wearable.id}
                        checked={selected}
                        onChange={() => setActiveWearable(wearable.id)}
                        className="sr-only"
                      />
                      <span className="flex items-start justify-between gap-2">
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
                          <span className="rounded-full bg-surface-container px-2 py-0.5 text-[0.68rem] font-medium text-muted">
                            Recommended
                          </span>
                        ) : null}
                      </span>
                      <span className="mt-3 block text-sm font-semibold text-on-surface">
                        {wearable.name}
                      </span>
                      <span className="mt-1 block text-xs leading-relaxed text-muted">
                        {wearable.summary}
                      </span>
                    </label>
                  );
                })}
              </div>

              <div
                id="wearable-panel"
                role="region"
                aria-label={`${activeWearableMeta.name} connection`}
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
                  <div className="rounded-xl border border-outline bg-surface-muted/30 px-4 pb-4 pt-1 sm:px-5">
                    <AddConnectionForm
                      provider={activeWearable}
                      onConnected={handleConnected}
                    />
                  </div>
                )}
              </div>

              <div className={footerClass}>
                <Button
                  variant="outline"
                  size="lg"
                  onClick={() => goToStep(safeStepIndex - 1)}
                >
                  {backIcon}
                  Back
                </Button>
                <Button
                  size="lg"
                  disabled={!hasWearable}
                  onClick={() => goTo("settings")}
                >
                  Continue
                  {nextIcon}
                </Button>
              </div>
              <p className="mt-3 text-right text-xs text-muted">
                <button
                  type="button"
                  onClick={() => goTo("settings")}
                  className="rounded-md font-medium text-muted underline-offset-4 transition-colors hover:text-on-surface hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  I&apos;ll connect later
                </button>
              </p>
            </>
          ) : null}

          {currentStep.id === "settings" ? (
            <>
              <h1 ref={headingRef} tabIndex={-1} className={headingClass}>
                Set up your main settings
              </h1>
              <p className={introClass}>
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

              <div className={footerClass}>
                <Button
                  variant="outline"
                  size="lg"
                  onClick={() => goTo("wearable")}
                >
                  {backIcon}
                  Back
                </Button>
                <p className="order-last w-full text-xs text-muted sm:order-none sm:w-auto">
                  Changes save automatically.
                </p>
                <Button size="lg" onClick={() => goTo("finish")}>
                  Continue
                  {nextIcon}
                </Button>
              </div>
            </>
          ) : null}

          {currentStep.id === "finish" ? (
            <>
              <h1 ref={headingRef} tabIndex={-1} className={headingClass}>
                Your training home is ready
              </h1>
              <p className={introClass}>
                Check your setup, then take a short tour of the app. You can
                change any of this later in Settings.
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
                      onClick={() => goTo("mode")}
                      aria-label="Change account mode"
                      className={summaryChangeClass()}
                    >
                      Change
                    </button>
                  </div>
                  {isCoachMode ? (
                    <div className="grid gap-1.5 px-4 py-3.5 sm:grid-cols-[8.5rem_minmax(0,1fr)_auto] sm:items-center sm:gap-4 sm:px-5">
                      <dt className="text-xs font-medium text-muted">
                        First athlete
                      </dt>
                      <dd className="min-w-0 break-words text-sm font-medium text-on-surface">
                        {firstAthlete ? (
                          <>
                            {firstAthlete.name}
                            <span className="font-normal text-muted">
                              {firstAthlete.status === "accepted"
                                ? " · Already connected"
                                : " · Request sent"}
                            </span>
                          </>
                        ) : (
                          <span className="font-normal text-muted">
                            Skipped for now
                          </span>
                        )}
                      </dd>
                      <button
                        type="button"
                        onClick={() => goTo("athlete")}
                        aria-label="Change first athlete"
                        className={summaryChangeClass()}
                      >
                        Change
                      </button>
                    </div>
                  ) : null}
                  <div className="grid gap-1.5 px-4 py-3.5 sm:grid-cols-[8.5rem_minmax(0,1fr)_auto] sm:items-center sm:gap-4 sm:px-5">
                    <dt className="text-xs font-medium text-muted">Wearable</dt>
                    <dd className="text-sm font-medium text-on-surface">
                      {wearableSummary}
                    </dd>
                    <button
                      type="button"
                      onClick={() => goTo("wearable")}
                      aria-label="Change wearable"
                      className={summaryChangeClass()}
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
                      onClick={() => goTo("settings")}
                      aria-label="Change units and appearance"
                      className={summaryChangeClass()}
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
                      onClick={() => goTo("settings")}
                      aria-label="Change appearance"
                      className={summaryChangeClass()}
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
                      onClick={() => goTo("settings")}
                      aria-label="Change calendar settings"
                      className={summaryChangeClass()}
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
                      onClick={() => goTo("profile")}
                      aria-label="Change name and public account"
                      className={summaryChangeClass()}
                    >
                      Change
                    </button>
                  </div>
                  <div className="grid gap-1.5 px-4 py-3.5 sm:grid-cols-[8.5rem_minmax(0,1fr)] sm:items-center sm:gap-4 sm:px-5">
                    <dt className="text-xs font-medium text-muted">Account</dt>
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

              <div className="mt-7 border-t border-outline pt-5">
                <div className="flex flex-wrap items-center gap-3">
                  <Link
                    href={`${homeHref}?tour=1`}
                    className={buttonClassName({ size: "lg" })}
                  >
                    Start the tour
                    {nextIcon}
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
                <p className="mt-3 text-xs leading-relaxed text-muted">
                  Opens {destinationLabel} and shows you around the app. You
                  can skip the tour at any time.
                </p>
              </div>
            </>
          ) : null}
        </section>

        <p className="mt-4 text-center text-xs leading-relaxed text-muted">
          Wearable keys stay in this browser&apos;s encrypted session.
        </p>
      </div>
    </main>
  );
}
