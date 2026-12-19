"use client";

import type { FormEvent } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { inputClassName } from "@/components/ui/secret-input";
import {
  AUTOMATION_SPORTS,
  PROMPT_SUGGESTIONS,
  WEEKDAY_NAMES,
  type AutomationRule,
  type AutomationSport,
  type AutomationTrigger,
} from "@/lib/automation";
import { SPORT_GROUPS } from "@/lib/sports";
import { cn } from "@/lib/utils";

const labelClassName = "block text-sm font-medium text-on-surface";
const hintClassName = "mt-1.5 text-xs text-muted";

/** Editor form for one automation rule. The parent owns saving and storage. */
export function RuleEditor({
  editing,
  isExisting,
  error,
  onChange,
  onClose,
  onSave,
}: {
  editing: AutomationRule;
  isExisting: boolean;
  error: string | null;
  onChange: (next: AutomationRule) => void;
  onClose: () => void;
  onSave: (event: FormEvent<HTMLFormElement>) => void;
}) {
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
        actions: {
          autoName: false,
          autoDescription: false,
          addTag: false,
          tag: "",
          recap: true,
        },
      });
      return;
    }
    onChange({
      ...editing,
      trigger: { type: "activity" },
      actions: {
        autoName: true,
        autoDescription: false,
        addTag: false,
        tag: "",
        recap: false,
      },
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
      className="scroll-mt-20 rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6"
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
          className="grid size-9 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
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
                  Recap every week or every month at a set time.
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
                  "h-8 rounded-lg border px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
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
                      "h-8 rounded-lg border px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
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
          <legend className={labelClassName}>AI actions</legend>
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
                ] as const
              ).map((action) => (
                <label
                  key={action.key}
                  className="flex cursor-pointer items-start gap-3 rounded-lg border border-outline px-3.5 py-2.5 transition-colors hover:bg-surface-muted/50"
                >
                  <input
                    type="checkbox"
                    checked={editing.actions[action.key]}
                    onChange={(event) =>
                      onChange({
                        ...editing,
                        actions: {
                          ...editing.actions,
                          [action.key]: event.target.checked,
                        },
                      })
                    }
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
                </div>
              ) : null}
            </div>
          ) : (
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
          )}
        </fieldset>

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
                className="rounded-full border border-outline bg-surface px-2.5 py-1 text-[0.7rem] font-medium text-muted transition-colors hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                + {suggestion}
              </button>
            ))}
          </div>
        </div>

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
