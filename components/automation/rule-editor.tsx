"use client";

import { useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { inputClassName } from "@/components/ui/secret-input";
import {
  AUTOMATION_ACTIVITY_TYPES,
  AUTOMATION_SPORTS,
  PROMPT_SUGGESTIONS,
  WEEKDAY_NAMES,
  defaultAutomationActions,
  type AutomationRule,
  type AutomationSport,
  type AutomationTrigger,
} from "@/lib/automation"; 
import { SPORT_GROUPS } from "@/lib/sports";
import type { StravaGear } from "@/lib/strava/types";
import { cn } from "@/lib/utils";

const labelClassName = "block text-sm font-medium text-on-surface";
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
}: {
  editing: AutomationRule;
  isExisting: boolean;
  error: string | null;
  onChange: (next: AutomationRule) => void;
  onClose: () => void;
  onSave: (event: FormEvent<HTMLFormElement>) => void;
  stravaGear?: RuleEditorGearState;
  intervalsConnected?: boolean;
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
            {isExisting
              ? "Edit rule"
              : "New rule"}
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

      <form onSubmit={onSave} noValidate className="mt-5 space-y-5">
        <div>
          <label htmlFor="rule-name" className={labelClassName}>
            Rule name
          </label>
          <input
            id="rule-name"
            type="text"
            value={editing.name}
            onChange={(event) =>
              onChange({ ...editing, name: event.target.value })
            }
            maxLength={80}
            placeholder="Auto-name runs"
            className={inputClassName(Boolean(error), "mt-1.5")}
          />
        </div>

        <fieldset>
          <legend className={labelClassName}>When this happens</legend>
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
                <label htmlFor="rule-frequency" className="text-xs font-medium text-muted">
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
                  <label htmlFor="rule-weekday" className="text-xs font-medium text-muted">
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
                  <label htmlFor="rule-monthday" className="text-xs font-medium text-muted">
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
                <label htmlFor="rule-time" className="text-xs font-medium text-muted">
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
        </fieldset>

        {editing.trigger.type === "activity" ? (
          <fieldset>
            <legend className={labelClassName}>Sport filter</legend>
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
          </fieldset>
        ) : null}

        <fieldset>
          <legend className={labelClassName}>Actions</legend>
          {editing.trigger.type === "activity" ? (
            <div className="mt-2 space-y-2">
              {(
                [
                  {
                    key: "autoName" as const,
                    title: "Auto-name activity",
                    hint: "AI writes a new name for the activity.",
                  },
                  {
                    key: "autoDescription" as const,
                    title: "Write activity description",
                    hint: "AI writes a short description for the session.",
                  },
                  {
                    key: "addTag" as const,
                    title: "Add a tag",
                    hint: "AI adds a tag so sessions are easy to find later.",
                  },
                  {
                    key: "autoShoe" as const,
                    title: "Assign a shoe or gear",
                    hint: "Set one of your Strava shoes or bikes on matching activities. Strava only. No AI key needed.",
                  },
                  {
                    key: "markCommute" as const,
                    title: "Mark as commute",
                    hint: "Turn on the commute flag on Strava and intervals.icu. No AI key needed.",
                  },
                  {
                    key: "markTrainer" as const,
                    title: "Mark as indoor trainer",
                    hint: "Turn on the trainer flag for indoor sessions. No AI key needed.",
                  },
                  {
                    key: "changeType" as const,
                    title: "Change activity type",
                    hint: "Set the activity type to the sport you pick. No AI key needed.",
                  },
                ] as const
              ).map((action) => (
                <label
                  key={action.key}
                  className="flex cursor-pointer items-start gap-3 rounded-lg border border-outline px-3.5 py-2.5 transition-colors hover:bg-surface-muted/50"
                >
                  <input
                    type="checkbox"
                    checked={editing.actions[action.key]}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      onChange({
                        ...editing,
                        actions: {
                          ...editing.actions,
                          [action.key]: checked,
                          ...(action.key === "changeType" &&
                          checked &&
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
                  </span>
                </label>
              ))}
              <p className={hintClassName}>
                Strava edits always add “edited by zone2.fyi” to the activity
                description.
              </p>
              {editing.actions.addTag ? (
                <div className="pl-1">
                  <label htmlFor="rule-tag" className="text-xs font-medium text-muted">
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
                  <label htmlFor="rule-shoe" className="text-xs font-medium text-muted">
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
              <label className="mt-2 flex cursor-pointer items-start gap-3 rounded-lg border border-outline px-3.5 py-2.5 transition-colors hover:bg-surface-muted/50">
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
                </span>
              </label>
              <label className="mt-2 flex cursor-pointer items-start gap-3 rounded-lg border border-outline px-3.5 py-2.5 transition-colors hover:bg-surface-muted/50">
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

        {needsInstruction ? (
          <div>
            <label htmlFor="rule-instruction" className={labelClassName}>
              AI instruction
            </label>
            <p className={cn(hintClassName, "mt-0")}>
              Tell the AI what to write. Add an example to be more specific.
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
          </div>
        ) : (
          <p className={hintClassName}>
            Actions without AI do not need an instruction.
          </p>
        )}

        {error ? (
          <InlineAlert tone="error">{error}</InlineAlert>
        ) : null}

        <div className="flex flex-wrap items-center gap-2 border-t border-outline pt-4">
          <Button type="submit" size="md">
            Save rule
          </Button>
          <Button
            type="button"
            variant="outline"
            size="md"
            onClick={onClose}
          >
            Cancel
          </Button>
        </div>
      </form>
    </section>
  );
}
