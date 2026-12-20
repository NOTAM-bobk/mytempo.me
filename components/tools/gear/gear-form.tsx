"use client";

import { useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GEAR_KIND_OPTIONS } from "@/components/ui/gear-mark";
import { InlineAlert } from "@/components/ui/inline-alert";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { inputClassName } from "@/components/ui/secret-input";
import {
  GEAR_PACE_RULES,
  buildGearInput,
  defaultAlertDistance,
  type GearDraft,
  type GearInput,
  type GearKind,
  type GearPaceRule,
} from "@/lib/gear";
import { distanceUnitLabel, type UnitSystem } from "@/lib/units";

type FormError = { message: string; field?: string };

const PACE_RULE_LABELS: Record<GearPaceRule, string> = {
  any: "Every run (any pace)",
  intervals: "Interval sessions only",
  faster: "Only runs faster than",
  slower: "Only runs slower than",
};

const PACE_RULE_OPTIONS = GEAR_PACE_RULES.map((value) => ({
  value,
  label: PACE_RULE_LABELS[value],
}));

const labelClassName = "block text-sm font-medium text-on-surface";
const fieldHintClassName = "mt-1.5 text-xs text-muted";

/**
 * Add or edit one gear item. Mount it with a new key to load a new seed;
 * onSave receives the draft and the validated input.
 */
export function GearForm({
  seed,
  unitSystem,
  onSave,
  onClose,
}: {
  seed: GearDraft;
  unitSystem: UnitSystem;
  onSave: (draft: GearDraft, input: GearInput) => void;
  onClose: () => void;
}) {
  const unitLabel = distanceUnitLabel(unitSystem);
  const [draft, setDraft] = useState<GearDraft>(seed);
  const [formError, setFormError] = useState<FormError | null>(null);

  function changeKind(kind: GearKind) {
    setFormError(null);
    if (draft.id === null) {
      // A new item starts with sensible defaults for its type.
      setDraft({
        ...draft,
        kind,
        alert: defaultAlertDistance(kind, unitSystem),
        autoAssign: kind !== "other",
        paceRule: "any",
        pace: "",
      });
      return;
    }
    setDraft({
      ...draft,
      kind,
      autoAssign:
        kind === "other" ? false : kind === "bike" ? true : draft.autoAssign,
      paceRule: kind === "shoes" ? draft.paceRule : "any",
      pace: kind === "shoes" ? draft.pace : "",
    });
  }

  function changePaceRule(paceRule: GearPaceRule) {
    setFormError(null);
    setDraft({
      ...draft,
      paceRule,
      pace:
        (paceRule === "faster" || paceRule === "slower") && !draft.pace
          ? unitSystem === "imperial"
            ? "8:00"
            : "5:00"
          : draft.pace,
    });
  }

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = buildGearInput(
      {
        name: draft.name,
        kind: draft.kind,
        starting: draft.starting,
        alert: draft.alert,
        autoAssign: draft.autoAssign,
        paceRule: draft.paceRule,
        pace: draft.pace,
      },
      unitSystem,
    );
    if (!result.ok) {
      setFormError({ message: result.error, field: result.field });
      return;
    }
    onSave(draft, result.input);
  }

  const paceRuleHint =
    draft.kind === "shoes" && draft.autoAssign
      ? draft.paceRule === "intervals"
        ? "Interval sessions are runs with words like Intervals, Track, Reps, 400s, or Fartlek in the name."
        : draft.paceRule === "any"
          ? "Interval sessions count too, like every other run."
          : null
      : null;
  const showPaceInput =
    draft.kind === "shoes" &&
    draft.autoAssign &&
    (draft.paceRule === "faster" || draft.paceRule === "slower");

  return (
    <section
      id="gear-form"
      aria-labelledby="gear-form-heading"
      className="scroll-mt-20 rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2
            id="gear-form-heading"
            className="display-title text-[1.35rem] text-on-surface"
          >
            {draft.id ? "Edit gear" : "Add gear"}
          </h2>
          <p className={fieldHintClassName}>
            Distances are in{" "}
            {unitSystem === "imperial" ? "miles" : "kilometres"}.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close gear form"
          className="grid size-9 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>

      <form onSubmit={handleSave} noValidate className="mt-5 space-y-5">
        <div>
          <span id="gear-kind-label" className={labelClassName}>
            Type
          </span>
          <div className="mt-1.5">
            <SegmentedControl<GearKind>
              name="gear-kind"
              labelledBy="gear-kind-label"
              value={draft.kind}
              options={GEAR_KIND_OPTIONS}
              onChange={changeKind}
            />
          </div>
        </div>

        <div>
          <label htmlFor="gear-name" className={labelClassName}>
            Name
          </label>
          <input
            id="gear-name"
            type="text"
            value={draft.name}
            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
            maxLength={80}
            placeholder={
              draft.kind === "bike"
                ? "Canyon Endurace — road bike"
                : draft.kind === "shoes"
                  ? "Pegasus 41 — daily trainer"
                  : "Blue wetsuit"
            }
            aria-invalid={formError?.field === "name" ? true : undefined}
            className={inputClassName(formError?.field === "name", "mt-1.5")}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="gear-starting" className={labelClassName}>
              Starting mileage ({unitLabel})
            </label>
            <input
              id="gear-starting"
              type="text"
              inputMode="decimal"
              value={draft.starting}
              onChange={(event) =>
                setDraft({ ...draft, starting: event.target.value })
              }
              placeholder="0"
              aria-invalid={formError?.field === "starting" ? true : undefined}
              className={inputClassName(
                formError?.field === "starting",
                "mt-1.5",
              )}
            />
            <p className={fieldHintClassName}>
              Distance already on it before today.
            </p>
          </div>
          <div>
            <label htmlFor="gear-alert" className={labelClassName}>
              Alert at mileage ({unitLabel})
            </label>
            <input
              id="gear-alert"
              type="text"
              inputMode="decimal"
              value={draft.alert}
              onChange={(event) =>
                setDraft({ ...draft, alert: event.target.value })
              }
              placeholder={defaultAlertDistance(draft.kind, unitSystem)}
              aria-invalid={formError?.field === "alert" ? true : undefined}
              className={inputClassName(formError?.field === "alert", "mt-1.5")}
            />
            <p className={fieldHintClassName}>
              You get an alert when total mileage reaches this value.
            </p>
          </div>
        </div>

        {draft.kind === "other" ? (
          <p className="rounded-lg border border-outline bg-surface-muted/40 p-4 text-xs leading-relaxed text-muted">
            Other gear is added to activities by hand. Open an activity, or use
            the list below, to attach it.
          </p>
        ) : (
          <fieldset className="space-y-3 rounded-lg border border-outline bg-surface-muted/40 p-4">
            <legend className="px-1 text-sm font-medium text-on-surface">
              Automatic counting
            </legend>
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={draft.autoAssign}
                onChange={(event) =>
                  setDraft({ ...draft, autoAssign: event.target.checked })
                }
                className="mt-0.5 accent-[var(--primary)]"
              />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-on-surface">
                  {draft.kind === "bike"
                    ? "Count every matching ride"
                    : "Count every matching running activity"}
                </span>
                <span className="mt-0.5 block text-xs leading-relaxed text-muted">
                  {draft.kind === "bike"
                    ? "New rides join this bike automatically. Manual choices on an activity always win."
                    : "New runs join this shoe automatically. Manual choices on an activity always win."}
                </span>
              </span>
            </label>

            {draft.kind === "shoes" && draft.autoAssign ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="gear-pace-rule" className={labelClassName}>
                    Which runs count
                  </label>
                  <select
                    id="gear-pace-rule"
                    value={draft.paceRule}
                    onChange={(event) =>
                      changePaceRule(event.target.value as GearPaceRule)
                    }
                    className={inputClassName(false, "mt-1.5")}
                  >
                    {PACE_RULE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
                {showPaceInput ? (
                  <div>
                    <label htmlFor="gear-pace" className={labelClassName}>
                      Pace threshold (per {unitLabel})
                    </label>
                    <input
                      id="gear-pace"
                      type="text"
                      inputMode="decimal"
                      value={draft.pace}
                      onChange={(event) =>
                        setDraft({ ...draft, pace: event.target.value })
                      }
                      placeholder={unitSystem === "imperial" ? "8:00" : "5:00"}
                      aria-invalid={
                        formError?.field === "pace" ? true : undefined
                      }
                      className={inputClassName(
                        formError?.field === "pace",
                        "mt-1.5",
                      )}
                    />
                    <p className={fieldHintClassName}>
                      Use min:sec, like{" "}
                      {unitSystem === "imperial" ? "8:00" : "5:00"}.
                    </p>
                  </div>
                ) : null}
              </div>
            ) : null}

            {paceRuleHint ? (
              <p className="text-xs leading-relaxed text-muted">
                {paceRuleHint}
              </p>
            ) : null}
          </fieldset>
        )}

        {formError ? (
          <InlineAlert tone="error">{formError.message}</InlineAlert>
        ) : null}

        <div className="flex flex-wrap items-center gap-2 border-t border-outline pt-4">
          <Button type="submit" size="md">
            {draft.id ? "Save gear" : "Add gear"}
          </Button>
          <Button type="button" variant="outline" size="md" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </section>
  );
}
