"use client";

import { useState, type FormEvent } from "react";
import {
  Activity,
  CalendarCheck,
  CalendarDays,
  Check,
  CircleSlash,
  Footprints,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ToggleSwitch } from "@/components/ui/toggle-switch";
import { InlineAlert } from "@/components/ui/inline-alert";
import { inputClassName } from "@/components/ui/secret-input";
import {
  AUTOMATION_ACTIVITY_TYPES,
  AUTOMATION_OUTPUT_OPTIONS,
  AUTOMATION_SPORTS,
  PROMPT_SUGGESTIONS,
  WEEKDAY_NAMES,
  automationOutputOption,
  defaultAutomationActions,
  formatRuleIf,
  formatRuleThen,
  ruleOutputIds,
  type AutomationOutputId,
  type AutomationRule,
  type AutomationSport,
  type AutomationTrigger,
} from "@/lib/automation";
import type { ProviderStatus } from "@/lib/providers";
import { SPORT_GROUPS } from "@/lib/sports";
import type { StravaGear } from "@/lib/strava/types";
import { cn } from "@/lib/utils";

const labelClassName = "block text-sm font-semibold text-on-surface";
const hintClassName = "mt-1.5 text-xs text-muted";

const PLAN_DAY_OFFSET_OPTIONS = Array.from({ length: 8 }, (_, offset) => ({
  value: offset,
  label:
    offset === 0
      ? "On the same day"
      : offset === 1
        ? "1 day later"
        : `${offset} days later`,
}));

const EMPTY_GEAR: RuleEditorGearState = {
  connected: false,
  loading: false,
  shoes: [],
  bikes: [],
};

export type RuleEditorGearState = {
  connected: boolean;
  loading: boolean;
  shoes: StravaGear[];
  bikes: StravaGear[];
};

const OUTPUT_ICONS: Record<AutomationOutputId, LucideIcon> = {
  zone2: CalendarDays,
  strava: Footprints,
  googleCalendar: CalendarCheck,
  intervals: Activity,
};

function isOutputConnected(
  id: AutomationOutputId,
  providers: ProviderStatus,
): boolean {
  if (id === "zone2") return true;
  return providers[id];
}

const ACTIVITY_EXAMPLE_ACTIONS = [
  {
    key: "autoName" as const,
    title: "Auto-name activity",
    hint: "AI writes a new name for the activity.",
    example: "Sunrise 6K shakeout",
  },
  {
    key: "autoDescription" as const,
    title: "Write activity description",
    hint: "AI writes a short description for the session.",
    example: "Steady zone 2 on the river loop. Held back on the hills.",
  },
  {
    key: "addTag" as const,
    title: "Add a tag",
    hint: "AI adds a tag so sessions are easy to find later.",
    example: "intervals",
  },
  {
    key: "autoShoe" as const,
    title: "Assign a shoe or gear",
    hint: "Set one of your Strava shoes or bikes on matching activities. Strava only. No AI key needed.",
    example: "Pegasus 41",
  },
  {
    key: "markCommute" as const,
    title: "Mark as commute",
    hint: "Turn on the commute flag on Strava and intervals.icu. No AI key needed.",
    example: "Commute flag turned on",
  },
  {
    key: "markTrainer" as const,
    title: "Mark as indoor trainer",
    hint: "Turn on the trainer flag for indoor sessions. No AI key needed.",
    example: "Trainer flag turned on",
  },
  {
    key: "changeType" as const,
    title: "Change activity type",
    hint: "Set the activity type to the sport you pick. No AI key needed.",
    example: "Trail run",
  },
] as const;

/** Editor form for one automation rule. The parent owns saving and storage. */
export function RuleEditor({
  editing,
  isExisting,
  error,
  onChange,
  onClose,
  onSave,
  stravaGear = EMPTY_GEAR,
  intervalsConnected = false,
  providers,
}: {
  editing: AutomationRule;
  isExisting: boolean;
  error: string | null;
  onChange: (next: AutomationRule) => void;
  onClose: () => void;
  onSave: (event: FormEvent<HTMLFormElement>) => void;
  stravaGear?: RuleEditorGearState;
  intervalsConnected?: boolean;
  providers: ProviderStatus;
}) {
  const [manualGear, setManualGear] = useState(false);
  const gearOptions = [...stravaGear.shoes, ...stravaGear.bikes];
  const showGearSelect =
    stravaGear.connected && gearOptions.length > 0 && !manualGear;
  const selectedGear = gearOptions.find(
    (gear) => gear.id === editing.actions.shoeId,
  );
  const isRepeat = editing.trigger.type === "repeat";
  const needsInstruction = isRepeat
    ? editing.actions.recap
    : editing.actions.autoName ||
      editing.actions.autoDescription ||
      editing.actions.addTag;
  const ifText = formatRuleIf(editing);
  const thenText = formatRuleThen(editing);
  const usedOutputs = ruleOutputIds(editing);
  const missingOutputs = usedOutputs.filter(
    (id) => !isOutputConnected(id, providers),
  );

  function setTriggerType(type: AutomationTrigger["type"]) {
    if (editing.trigger.type === type) return;
    if (type === "repeat") {
      onChange({
        ...editing,
        trigger: {
          type: "repeat",
          frequency: "weekly",
          weekday: 1,
          dayOfMonth: 1,
          time: "07:00",
        },
        sports: [],
        actions: defaultAutomationActions({ recap: true }),
      });
      return;
    }
    onChange({
      ...editing,
      trigger: { type: "activity" },
      actions: defaultAutomationActions({ autoName: true }),
    });
  }

  function toggleSport(sport: AutomationSport) {
    const active = editing.sports.includes(sport);
    onChange({
      ...editing,
      sports: active
        ? editing.sports.filter((item) => item !== sport)
        : [...editing.sports, sport],
    });
  }

  return (
    <section
      id="automation-editor"
      aria-labelledby="automation-editor-heading"
      className="scroll-mt-20 rounded-2xl surface-3d p-5 shadow-panel sm:p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2
            id="automation-editor-heading"
            className="display-title text-[1.35rem] text-on-surface"
          >
            {isExisting ? "Edit rule" : "New rule"}
          </h2>
          <p className={hintClassName}>
            Rules are stored in this browser. Test a rule to preview its AI
            result.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close rule editor"
          className="grid size-9 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>

      <form onSubmit={onSave} noValidate className="mt-5 space-y-6">
        <div className="rounded-xl border border-outline bg-surface-muted/45 px-4 py-3.5">
          <p className="text-[0.68rem] font-medium text-muted">Preview</p>
          <p
            aria-live="polite"
            className="mt-1.5 text-sm leading-relaxed text-on-surface"
          >
            <span className="font-semibold">If</span> {ifText},{" "}
            <span className="font-semibold">then</span>{" "}
            {thenText ? `${thenText}.` : "choose one or more actions below."}
          </p>
          {usedOutputs.length > 0 ? (
            <p className="mt-2 text-xs leading-relaxed text-muted">
              <span className="font-medium">Output:</span>{" "}
              {usedOutputs
                .map((id) => automationOutputOption(id).label)
                .join(" · ")}
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor="rule-name" className={labelClassName}>
            Name
          </label>
          <p className={cn(hintClassName, "mt-0.5")}>
            Name your automation. Example: “Auto-name runs” or “Plan a weekly
            tempo run”.
          </p>
          <input
            id="rule-name"
            type="text"
            value={editing.name}
            onChange={(event) =>
              onChange({ ...editing, name: event.target.value })
            }
            maxLength={80}
            placeholder="e.g. Auto-name runs"
            className={inputClassName(Boolean(error), "mt-1.5")}
          />
        </div>

        <fieldset>
          <legend className={labelClassName}>If</legend>
          <p className={cn(hintClassName, "mt-0.5")}>
            Choose what starts the automation.
          </p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <label
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-lg border px-3.5 py-3 transition-colors",
                editing.trigger.type === "activity"
                  ? "border-primary bg-primary-container/30"
                  : "border-outline hover:bg-surface-muted/60",
              )}
            >
              <input
                type="radio"
                name="rule-trigger"
                value="activity"
                checked={editing.trigger.type === "activity"}
                onChange={() => setTriggerType("activity")}
                className="mt-0.5 accent-[var(--primary)]"
              />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-on-surface">
                  A new activity arrives
                </span>
                <span className="mt-0.5 block text-xs leading-relaxed text-muted">
                  Start when a matching activity is added.
                </span>
              </span>
            </label>
            <label
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-lg border px-3.5 py-3 transition-colors",
                editing.trigger.type === "repeat"
                  ? "border-primary bg-primary-container/30"
                  : "border-outline hover:bg-surface-muted/60",
              )}
            >
              <input
                type="radio"
                name="rule-trigger"
                value="repeat"
                checked={editing.trigger.type === "repeat"}
                onChange={() => setTriggerType("repeat")}
                className="mt-0.5 accent-[var(--primary)]"
              />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-on-surface">
                  Repeat on a schedule
                </span>
                <span className="mt-0.5 block text-xs leading-relaxed text-muted">
                  Write a recap or add planned workouts every week or month.
                </span>
              </span>
            </label>
          </div>

          {editing.trigger.type === "repeat" ? (
            <div className="mt-3 grid gap-3 rounded-lg border border-outline bg-surface-muted/40 p-3.5 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="rule-frequency"
                  className="text-xs font-medium text-muted"
                >
                  Repeat
                </label>
                <select
                  id="rule-frequency"
                  value={editing.trigger.frequency}
                  onChange={(event) =>
                    onChange({
                      ...editing,
                      trigger: {
                        ...editing.trigger,
                        type: "repeat",
                        frequency:
                          event.target.value === "monthly"
                            ? "monthly"
                            : "weekly",
                      },
                    } as AutomationRule)
                  }
                  className={inputClassName(false, "mt-1.5")}
                >
                  <option value="weekly">Every week</option>
                  <option value="monthly">Every month</option>
                </select>
              </div>
              {editing.trigger.frequency === "weekly" ? (
                <div>
                  <label
                    htmlFor="rule-weekday"
                    className="text-xs font-medium text-muted"
                  >
                    On day
                  </label>
                  <select
                    id="rule-weekday"
                    value={editing.trigger.weekday}
                    onChange={(event) =>
                      onChange({
                        ...editing,
                        trigger: {
                          ...editing.trigger,
                          type: "repeat",
                          frequency: "weekly",
                          weekday: Number(event.target.value),
                        },
                      } as AutomationRule)
                    }
                    className={inputClassName(false, "mt-1.5")}
                  >
                    {WEEKDAY_NAMES.map((name, index) => (
                      <option key={name} value={index}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="rule-monthday"
                    className="text-xs font-medium text-muted"
                  >
                    On day of month
                  </label>
                  <select
                    id="rule-monthday"
                    value={editing.trigger.dayOfMonth}
                    onChange={(event) =>
                      onChange({
                        ...editing,
                        trigger: {
                          ...editing.trigger,
                          type: "repeat",
                          frequency: "monthly",
                          dayOfMonth: Number(event.target.value),
                        },
                      } as AutomationRule)
                    }
                    className={inputClassName(false, "mt-1.5")}
                  >
                    {Array.from({ length: 28 }, (_, index) => index + 1).map(
                      (day) => (
                        <option key={day} value={day}>
                          Day {day}
                        </option>
                      ),
                    )}
                  </select>
                </div>
              )}
              <div>
                <label
                  htmlFor="rule-time"
                  className="text-xs font-medium text-muted"
                >
                  At time
                </label>
                <input
                  id="rule-time"
                  type="time"
                  value={editing.trigger.time}
                  onChange={(event) =>
                    onChange({
                      ...editing,
                      trigger: {
                        ...editing.trigger,
                        type: "repeat",
                        time: event.target.value || "07:00",
                      },
                    } as AutomationRule)
                  }
                  className={inputClassName(false, "mt-1.5")}
                />
              </div>
            </div>
          ) : null}

          {editing.trigger.type === "activity" ? (
            <div className="mt-3">
              <p className="text-xs font-medium text-muted">Sport filter</p>
              <p className={cn(hintClassName, "mt-0")}>
                Leave all sports off to match every sport.
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  aria-pressed={editing.sports.length === 0}
                  onClick={() => onChange({ ...editing, sports: [] })}
                  className={cn(
                    "h-8 rounded-lg border px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                    editing.sports.length === 0
                      ? "border-primary bg-primary-container/50 text-on-surface"
                      : "border-outline text-muted hover:bg-surface-muted hover:text-on-surface",
                  )}
                >
                  Any sport
                </button>
                {AUTOMATION_SPORTS.map((sport) => {
                  const active = editing.sports.includes(sport);
                  return (
                    <button
                      key={sport}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleSport(sport)}
                      className={cn(
                        "h-8 rounded-lg border px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                        active
                          ? "border-primary bg-primary-container/50 text-on-surface"
                          : "border-outline text-muted hover:bg-surface-muted hover:text-on-surface",
                      )}
                    >
                      {SPORT_GROUPS[sport].label}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </fieldset>

        <fieldset>
          <legend className={labelClassName}>Then</legend>
          <p className={cn(hintClassName, "mt-0.5")}>
            Pick one or more actions. Each action shows an example result.
          </p>
          {editing.trigger.type === "activity" ? (
            <div className="mt-2 space-y-2">
              {ACTIVITY_EXAMPLE_ACTIONS.map((action) => {
                const checked = editing.actions[action.key];
                return (
                  <label
                    key={action.key}
                    className={cn(
                      "flex cursor-pointer items-start gap-3 rounded-lg border px-3.5 py-2.5 transition-colors",
                      checked
                        ? "border-primary bg-primary-container/25"
                        : "border-outline hover:bg-surface-muted/50",
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(event) => {
                        const nextChecked = event.target.checked;
                        onChange({
                          ...editing,
                          actions: {
                            ...editing.actions,
                            [action.key]: nextChecked,
                            ...(action.key === "changeType" &&
                            nextChecked &&
                            !editing.actions.sportType
                              ? { sportType: "Run" }
                              : {}),
                          },
                        });
                      }}
                      className="mt-0.5 accent-[var(--primary)]"
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-on-surface">
                        {action.title}
                      </span>
                      <span className="mt-0.5 block text-xs text-muted">
                        {action.hint}
                      </span>
                      <span className="mt-1 block text-[0.7rem] text-muted">
                        Example:{" "}
                        <span className="text-on-surface">
                          “{action.example}”
                        </span>
                      </span>
                    </span>
                  </label>
                );
              })}
              <p className={hintClassName}>
                Strava edits always add “edited by zone2.fyi” to the activity
                description.
              </p>
              {editing.actions.addTag ? (
                <div className="pl-1">
                  <label
                    htmlFor="rule-tag"
                    className="text-xs font-medium text-muted"
                  >
                    Tag
                  </label>
                  <input
                    id="rule-tag"
                    type="text"
                    value={editing.actions.tag}
                    onChange={(event) =>
                      onChange({
                        ...editing,
                        actions: {
                          ...editing.actions,
                          tag: event.target.value,
                        },
                      })
                    }
                    maxLength={40}
                    placeholder="intervals"
                    className={inputClassName(false, "mt-1.5 max-w-xs")}
                  />
                  <p className={hintClassName}>
                    Strava has no custom tags, so zone2.fyi adds this as a
                    #hashtag in the activity description.
                  </p>
                </div>
              ) : null}
              {editing.actions.changeType ? (
                <div className="pl-1">
                  <label
                    htmlFor="rule-sport-type"
                    className="text-xs font-medium text-muted"
                  >
                    Set activity type to
                  </label>
                  <select
                    id="rule-sport-type"
                    value={editing.actions.sportType}
                    onChange={(event) =>
                      onChange({
                        ...editing,
                        actions: {
                          ...editing.actions,
                          sportType: event.target.value,
                        },
                      })
                    }
                    className={inputClassName(false, "mt-1.5 w-full max-w-xs")}
                  >
                    {AUTOMATION_ACTIVITY_TYPES.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <p className={hintClassName}>
                    This changes the sport in Strava or intervals.icu. It runs
                    without an AI key.
                  </p>
                </div>
              ) : null}
              {editing.actions.autoShoe ? (
                <div className="pl-1">
                  <label
                    htmlFor="rule-shoe"
                    className="text-xs font-medium text-muted"
                  >
                    Shoe or gear
                  </label>
                  {showGearSelect ? (
                    <select
                      id="rule-shoe"
                      value={selectedGear?.id ?? ""}
                      onChange={(event) => {
                        const value = event.target.value;
                        if (value === "__manual__") {
                          setManualGear(true);
                          return;
                        }
                        const gear = gearOptions.find(
                          (item) => item.id === value,
                        );
                        onChange({
                          ...editing,
                          actions: {
                            ...editing.actions,
                            shoeId: value,
                            shoeName: gear?.name ?? "",
                          },
                        });
                      }}
                      className={inputClassName(false, "mt-1.5 w-full max-w-sm")}
                    >
                      <option value="" disabled>
                        Choose a shoe or bike
                      </option>
                      {stravaGear.shoes.length > 0 ? (
                        <optgroup label="Shoes">
                          {stravaGear.shoes.map((gear) => (
                            <option key={gear.id} value={gear.id}>
                              {gear.name}
                              {gear.primary ? " (primary)" : ""}
                            </option>
                          ))}
                        </optgroup>
                      ) : null}
                      {stravaGear.bikes.length > 0 ? (
                        <optgroup label="Bikes">
                          {stravaGear.bikes.map((gear) => (
                            <option key={gear.id} value={gear.id}>
                              {gear.name}
                              {gear.primary ? " (primary)" : ""}
                            </option>
                          ))}
                        </optgroup>
                      ) : null}
                      <option value="__manual__">Enter a gear ID</option>
                    </select>
                  ) : (
                    <input
                      id="rule-shoe"
                      type="text"
                      value={editing.actions.shoeId}
                      onChange={(event) =>
                        onChange({
                          ...editing,
                          actions: {
                            ...editing.actions,
                            shoeId: event.target.value,
                            shoeName: "",
                          },
                        })
                      }
                      autoComplete="off"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      maxLength={40}
                      placeholder="g12345678"
                      className={inputClassName(false, "mt-1.5 w-full max-w-sm")}
                    />
                  )}
                  <p className={hintClassName}>
                    {stravaGear.connected
                      ? gearOptions.length > 0
                        ? "Pick from your Strava gear. You can change the shoe in Strava at any time."
                        : stravaGear.loading
                          ? "Loading your Strava gear..."
                          : "No shoes or bikes came back from Strava. Enter a gear ID from your Strava gear page, or add gear in Strava first."
                      : "Connect Strava to pick from your shoes. You can also enter a Strava gear ID, like g12345678."}
                  </p>
                  {manualGear && stravaGear.connected && gearOptions.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setManualGear(false)}
                      className="mt-1.5 text-xs font-medium text-secondary underline-offset-2 hover:underline"
                    >
                      Choose from my Strava gear instead
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : (
            <>
              <label
                className={cn(
                  "mt-2 flex cursor-pointer items-start gap-3 rounded-lg border px-3.5 py-2.5 transition-colors",
                  editing.actions.recap
                    ? "border-primary bg-primary-container/25"
                    : "border-outline hover:bg-surface-muted/50",
                )}
              >
                <input
                  type="checkbox"
                  checked={editing.actions.recap}
                  onChange={(event) =>
                    onChange({
                      ...editing,
                      actions: {
                        ...editing.actions,
                        recap: event.target.checked,
                      },
                    })
                  }
                  className="mt-0.5 accent-[var(--primary)]"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-on-surface">
                    Write an AI recap
                  </span>
                  <span className="mt-0.5 block text-xs text-muted">
                    AI summarizes the matching activities for the period.
                  </span>
                  <span className="mt-1 block text-[0.7rem] text-muted">
                    Example:{" "}
                    <span className="text-on-surface">
                      “Last week: 5 sessions, 42 km, load 312.”
                    </span>
                  </span>
                </span>
              </label>
              <label
                className={cn(
                  "mt-2 flex cursor-pointer items-start gap-3 rounded-lg border px-3.5 py-2.5 transition-colors",
                  editing.actions.addPlanned
                    ? "border-primary bg-primary-container/25"
                    : "border-outline hover:bg-surface-muted/50",
                )}
              >
                <input
                  type="checkbox"
                  checked={editing.actions.addPlanned}
                  onChange={(event) =>
                    onChange({
                      ...editing,
                      actions: {
                        ...editing.actions,
                        addPlanned: event.target.checked,
                      },
                    })
                  }
                  className="mt-0.5 accent-[var(--primary)]"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-on-surface">
                    Add a planned activity
                  </span>
                  <span className="mt-0.5 block text-xs text-muted">
                    Add a workout to your intervals.icu calendar each time the
                    schedule fires. No AI key needed.
                  </span>
                  <span className="mt-1 block text-[0.7rem] text-muted">
                    Example:{" "}
                    <span className="text-on-surface">
                      “Tempo run · Tuesday at 07:00”
                    </span>
                  </span>
                </span>
              </label>
              {editing.actions.addPlanned ? (
                <div className="mt-2 space-y-3 rounded-lg border border-outline bg-surface-muted/40 p-3.5">
                  {!intervalsConnected ? (
                    <p className="text-xs leading-relaxed text-muted">
                      Connect intervals.icu to add planned workouts. The rule
                      stays saved and starts at its next scheduled time after
                      you connect.
                    </p>
                  ) : null}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="rule-plan-name"
                        className="text-xs font-medium text-muted"
                      >
                        Activity name
                      </label>
                      <input
                        id="rule-plan-name"
                        type="text"
                        value={editing.actions.planName}
                        onChange={(event) =>
                          onChange({
                            ...editing,
                            actions: {
                              ...editing.actions,
                              planName: event.target.value,
                            },
                          })
                        }
                        maxLength={120}
                        placeholder="Tempo run"
                        className={inputClassName(false, "mt-1.5")}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="rule-plan-sport"
                        className="text-xs font-medium text-muted"
                      >
                        Sport
                      </label>
                      <select
                        id="rule-plan-sport"
                        value={editing.actions.planSport}
                        onChange={(event) =>
                          onChange({
                            ...editing,
                            actions: {
                              ...editing.actions,
                              planSport: event.target.value,
                            },
                          })
                        }
                        className={inputClassName(false, "mt-1.5")}
                      >
                        {AUTOMATION_ACTIVITY_TYPES.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="rule-plan-description"
                      className="text-xs font-medium text-muted"
                    >
                      Description (optional)
                    </label>
                    <textarea
                      id="rule-plan-description"
                      rows={2}
                      value={editing.actions.planDescription}
                      onChange={(event) =>
                        onChange({
                          ...editing,
                          actions: {
                            ...editing.actions,
                            planDescription: event.target.value,
                          },
                        })
                      }
                      maxLength={600}
                      placeholder="What to do in the session."
                      className={cn(
                        inputClassName(false),
                        "mt-1.5 h-auto resize-y py-2.5 leading-relaxed",
                      )}
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <div>
                      <label
                        htmlFor="rule-plan-day"
                        className="text-xs font-medium text-muted"
                      >
                        Day
                      </label>
                      <select
                        id="rule-plan-day"
                        value={editing.actions.planDayOffset}
                        onChange={(event) =>
                          onChange({
                            ...editing,
                            actions: {
                              ...editing.actions,
                              planDayOffset: Number(event.target.value),
                            },
                          })
                        }
                        className={inputClassName(false, "mt-1.5")}
                      >
                        {PLAN_DAY_OFFSET_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="rule-plan-time"
                        className="text-xs font-medium text-muted"
                      >
                        Start time
                      </label>
                      <input
                        id="rule-plan-time"
                        type="time"
                        value={editing.actions.planTime}
                        onChange={(event) =>
                          onChange({
                            ...editing,
                            actions: {
                              ...editing.actions,
                              planTime: event.target.value || "07:00",
                            },
                          })
                        }
                        className={inputClassName(false, "mt-1.5")}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="rule-plan-duration"
                        className="text-xs font-medium text-muted"
                      >
                        Duration (minutes)
                      </label>
                      <input
                        id="rule-plan-duration"
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={1440}
                        step={5}
                        value={editing.actions.planDurationMinutes}
                        onChange={(event) =>
                          onChange({
                            ...editing,
                            actions: {
                              ...editing.actions,
                              planDurationMinutes: Number(
                                event.target.value || 0,
                              ),
                            },
                          })
                        }
                        className={inputClassName(false, "mt-1.5")}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="rule-plan-distance"
                        className="text-xs font-medium text-muted"
                      >
                        Distance (km, optional)
                      </label>
                      <input
                        id="rule-plan-distance"
                        type="number"
                        inputMode="decimal"
                        min={0}
                        max={1000}
                        step="0.1"
                        value={
                          editing.actions.planDistanceKm > 0
                            ? editing.actions.planDistanceKm
                            : ""
                        }
                        onChange={(event) =>
                          onChange({
                            ...editing,
                            actions: {
                              ...editing.actions,
                              planDistanceKm: Number(event.target.value || 0),
                            },
                          })
                        }
                        placeholder="0"
                        className={inputClassName(false, "mt-1.5")}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="rule-plan-load"
                        className="text-xs font-medium text-muted"
                      >
                        Training load (optional)
                      </label>
                      <input
                        id="rule-plan-load"
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={10000}
                        step={5}
                        value={
                          editing.actions.planLoad > 0
                            ? editing.actions.planLoad
                            : ""
                        }
                        onChange={(event) =>
                          onChange({
                            ...editing,
                            actions: {
                              ...editing.actions,
                              planLoad: Number(event.target.value || 0),
                            },
                          })
                        }
                        placeholder="0"
                        className={inputClassName(false, "mt-1.5")}
                      />
                    </div>
                  </div>
                  <p className={hintClassName}>
                    Leave duration, distance, or load at 0 for no target. If
                    the calendar already has a workout with this name on that
                    day, the rule skips it.
                  </p>
                </div>
              ) : null}
            </>
          )}
        </fieldset>

        <section aria-labelledby="rule-output-heading" className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 id="rule-output-heading" className={labelClassName}>
              Output
            </h3>
            <span className="text-xs text-muted">Where the result goes</span>
          </div>
          <ul className="divide-y divide-outline overflow-hidden rounded-xl border border-outline">
            {AUTOMATION_OUTPUT_OPTIONS.map((option) => {
              const connected = isOutputConnected(option.id, providers);
              const used = usedOutputs.includes(option.id);
              const enabled = editing.outputs?.[option.id] !== false;
              const Icon = OUTPUT_ICONS[option.id];
              const labelId = `rule-output-${option.id}`;
              return (
                <li
                  key={option.id}
                  className="flex items-start gap-3 px-3.5 py-3"
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg",
                      used && connected && enabled
                        ? "bg-primary-container/40 text-primary"
                        : "bg-surface-muted text-muted",
                    )}
                  >
                    <Icon className="size-4" strokeWidth={1.8} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span
                        id={labelId}
                        className="text-sm font-medium text-on-surface"
                      >
                        {option.label}
                      </span>
                      {used && connected && enabled ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-secondary-container/60 px-2 py-0.5 text-[0.65rem] font-medium text-on-secondary-container">
                          <Check
                            aria-hidden="true"
                            className="size-3"
                            strokeWidth={2.2}
                          />
                          Used by this rule
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-muted">
                      {option.description}
                    </span>
                  </span>
                  <div className="flex shrink-0 flex-col items-end gap-1.5 pt-1">
                    <ToggleSwitch
                      checked={enabled}
                      disabled={!connected}
                      labelledBy={labelId}
                      onChange={(next) =>
                        onChange({
                          ...editing,
                          outputs: {
                            ...(editing.outputs ?? {}),
                            [option.id]: next,
                          },
                        })
                      }
                    />
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 text-[0.7rem] font-medium",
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
                  </div>
                </li>
              );
            })}
          </ul>
          {missingOutputs.length > 0 ? (
            <p className="flex items-start gap-1.5 text-xs leading-relaxed text-muted">
              <CircleSlash
                aria-hidden="true"
                className="mt-0.5 size-3.5 shrink-0"
                strokeWidth={1.8}
              />
              <span>
                Connect{" "}
                {missingOutputs
                  .map((id) => automationOutputOption(id).label)
                  .join(" and ")}{" "}
                in Settings to send results there. The rule stays saved.
              </span>
            </p>
          ) : null}
        </section>

        <div>
          <label htmlFor="rule-instruction" className={labelClassName}>
            AI instruction
          </label>
          <p className={cn(hintClassName, "mt-0.5")}>
            Tell the AI what to write. Add an example to be more specific. Used
            when an action asks the AI to write something.
          </p>
          <textarea
            id="rule-instruction"
            rows={3}
            value={editing.instruction}
            onChange={(event) =>
              onChange({ ...editing, instruction: event.target.value })
            }
            maxLength={600}
            placeholder="Give each run a short, friendly name with the distance and time of day."
            className={cn(
              inputClassName(false),
              "mt-1.5 h-auto resize-y py-2.5 leading-relaxed",
            )}
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {PROMPT_SUGGESTIONS.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => {
                  const current = editing.instruction.trim();
                  const next = current
                    ? `${current.replace(/[.]$/, "")}. ${suggestion}.`
                    : `${suggestion}.`;
                  onChange({
                    ...editing,
                    instruction: next.slice(0, 600),
                  });
                }}
                className="rounded-full border border-outline bg-surface px-2.5 py-1 text-[0.7rem] font-medium text-muted transition-colors hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                + {suggestion}
              </button>
            ))}
          </div>
          {!needsInstruction ? (
            <p className={hintClassName}>
              This rule has no AI action, so the instruction is optional.
            </p>
          ) : null}
        </div>

        {error ? <InlineAlert tone="error">{error}</InlineAlert> : null}

        <div className="flex flex-wrap items-center gap-2 border-t border-outline pt-4">
          <Button type="submit" size="md">
            Save rule
          </Button>
          <Button type="button" variant="outline" size="md" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </section>
  );
}
