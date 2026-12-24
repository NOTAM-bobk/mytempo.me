"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  BookmarkPlus,
  Copy,
  Download,
  Dumbbell,
  LoaderCircle,
} from "lucide-react";
import {
  PlanningControlGroup,
  PlanningField,
} from "@/components/planning/planning-field";
import { PlanningStep } from "@/components/planning/planning-step";
import { Button, buttonClassName } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { MascotBadge } from "@/components/ui/mascot";
import {
  SegmentedControl,
  type SegmentedOption,
} from "@/components/ui/segmented-control";
import { inputClassName } from "@/components/ui/secret-input";
import { useEventMutations } from "@/hooks/use-planning";
import { useUnitSystem } from "@/hooks/use-unit-system";
import { ApiClientError, apiJson } from "@/lib/api-client";
import { formatDayShort } from "@/lib/calendar-format";
import { MAX_DATE_KEY, MIN_DATE_KEY } from "@/lib/date-keys";
import {
  GARMIN_WORKOUT_SPORT_OPTIONS,
  buildGarminWorkoutPlan,
  defaultWorkoutForm,
  describeWorkoutPlan,
  getWorkoutSportLabel,
  type GarminWorkoutPlan,
  type GarminWorkoutSport,
  type WorkoutFormErrors,
  type WorkoutFormField,
  type WorkoutFormValues,
  type WorkoutIntervalMode,
  type WorkoutTargetMode,
} from "@/lib/garmin-mcp/workout-spec";
import type { ProviderStatus } from "@/lib/providers";
import { distanceUnitLabel } from "@/lib/units";
import {
  WORKOUT_REPEAT_WEEKDAY_OPTIONS,
  buildIntervalsWorkoutText,
  buildRepeatedWorkoutEventInputs,
  buildZwoWorkout,
  workoutExportFilename,
} from "@/lib/workout-planning";
import {
  WORKOUT_TEXT_EXAMPLE,
  buildWorkoutPlanFromText,
  workoutPlanToForm,
  type WorkoutTextLineError,
} from "@/lib/workout-text";
import { cn } from "@/lib/utils";

/**
 * Single structured workout for intervals.icu or Garmin Connect: name, warm
 * up, main set, cool down, with a live preview beside the form.
 */
type PlanTarget = "calendar" | "garmin";
type BuildMode = "form" | "text";

type BuiltPreview =
  | {
      ok: true;
      plan: GarminWorkoutPlan;
      errors: WorkoutFormErrors;
      lineErrors: WorkoutTextLineError[];
      planErrors: string[];
    }
  | {
      ok: false;
      errors: WorkoutFormErrors;
      lineErrors: WorkoutTextLineError[];
      planErrors: string[];
    };

const BUILD_MODE_OPTIONS: readonly SegmentedOption<BuildMode>[] = [
  { value: "form", label: "Form" },
  { value: "text", label: "Text" },
];

const TARGET_DESTINATION_OPTIONS: readonly SegmentedOption<PlanTarget>[] = [
  { value: "calendar", label: "intervals.icu calendar" },
  { value: "garmin", label: "Garmin Connect" },
];

const INTERVAL_MODE_OPTIONS: readonly SegmentedOption<WorkoutIntervalMode>[] = [
  { value: "time", label: "Time" },
  { value: "distance", label: "Distance" },
];

const TARGET_OPTIONS: readonly SegmentedOption<WorkoutTargetMode>[] = [
  { value: "none", label: "None" },
  { value: "zone", label: "Heart rate" },
  { value: "pace", label: "Pace" },
];

const ZONE_OPTIONS: readonly { value: string; label: string }[] = [
  { value: "1", label: "Z1" },
  { value: "2", label: "Z2" },
  { value: "3", label: "Z3" },
  { value: "4", label: "Z4" },
  { value: "5", label: "Z5" },
];

const NONE_ZONE_OPTIONS: readonly { value: string; label: string }[] = [
  { value: "0", label: "None" },
  ...ZONE_OPTIONS,
];

const FORM_FIELDS = [
  "name",
  "scheduleDate",
  "description",
  "warmupMinutes",
  "warmupPaceFast",
  "warmupPaceSlow",
  "repeats",
  "intervalMinutes",
  "intervalDistance",
  "intervalZone",
  "paceFast",
  "paceSlow",
  "recoveryMinutes",
  "recoveryZone",
  "cooldownMinutes",
  "cooldownPaceFast",
  "cooldownPaceSlow",
  "repeatDays",
  "repeatWeeks",
] as const satisfies readonly WorkoutFormField[];

function isWorkoutFormField(value: string): value is WorkoutFormField {
  return (FORM_FIELDS as readonly string[]).includes(value);
}

type ResultMessage = { tone: "success" | "error"; message: string };

export type WorkoutBuilderLoadRequest = {
  form: WorkoutFormValues;
  token: number;
};

export function WorkoutBuilder({
  providers,
  loadedWorkout = null,
  onSaveToLibrary,
  libraryMode = false,
}: {
  providers: ProviderStatus;
  loadedWorkout?: WorkoutBuilderLoadRequest | null;
  onSaveToLibrary?: (form: WorkoutFormValues) => unknown;
  /**
   * Coach library mode: no destination, date, or repeat fields. The primary
   * button saves the workout to the coach library through onSaveToLibrary.
   */
  libraryMode?: boolean;
}) {
  const unitSystem = useUnitSystem();
  const distanceUnit = distanceUnitLabel(unitSystem);
  const { createEvent } = useEventMutations();

  const canUseCalendar = providers.intervals;
  const canUseGarmin = providers.garminMcp;
  const defaultTarget: PlanTarget | null = canUseCalendar
    ? "calendar"
    : canUseGarmin
      ? "garmin"
      : null;
  const availableTargets: PlanTarget[] = [
    ...(canUseCalendar ? (["calendar"] as const) : []),
    ...(canUseGarmin ? (["garmin"] as const) : []),
  ];

  const [targetPreference, setTargetPreference] = useState<PlanTarget | null>(
    null,
  );
  const target: PlanTarget | null =
    targetPreference && availableTargets.includes(targetPreference)
      ? targetPreference
      : defaultTarget;

  const [form, setForm] = useState<WorkoutFormValues>(() =>
    loadedWorkout
      ? {
          ...defaultWorkoutForm(),
          ...loadedWorkout.form,
          scheduleDate: "",
          repeatDays: [],
          repeatWeeks: "4",
        }
      : defaultWorkoutForm(),
  );
  const [errors, setErrors] = useState<WorkoutFormErrors>({});
  const [result, setResult] = useState<ResultMessage | null>(() =>
    loadedWorkout
      ? {
          tone: "success",
          message: `Loaded "${loadedWorkout.form.name}" from your workout library.`,
        }
      : null,
  );
  const [lastPlan, setLastPlan] = useState<GarminWorkoutPlan | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [buildMode, setBuildMode] = useState<BuildMode>("form");
  const [workoutText, setWorkoutText] = useState("");
  const formRef = useRef<HTMLFormElement>(null);

  const preview = useMemo<BuiltPreview>(() => {
    if (buildMode === "text") {
      const result = buildWorkoutPlanFromText(form, workoutText);
      if (result.ok) {
        return {
          ok: true,
          plan: result.plan,
          errors: {},
          lineErrors: [],
          planErrors: [],
        };
      }
      return result;
    }
    const result = buildGarminWorkoutPlan(form, unitSystem);
    if (result.ok) {
      return {
        ok: true,
        plan: result.plan,
        errors: {},
        lineErrors: [],
        planErrors: [],
      };
    }
    return {
      ok: false,
      errors: result.errors,
      lineErrors: [],
      planErrors: [],
    };
  }, [buildMode, form, unitSystem, workoutText]);
  const shownPlan = preview.ok ? preview.plan : lastPlan;
  const showTextErrors = buildMode === "text" && workoutText.trim().length > 0;
  const textLineErrors =
    showTextErrors && !preview.ok ? preview.lineErrors : [];
  const textPlanErrors =
    showTextErrors && !preview.ok ? preview.planErrors : [];

  function errorId(field: WorkoutFormField): string {
    return `workout-${field}-error`;
  }

  function describedBy(
    field: WorkoutFormField,
    hint?: string,
  ): string | undefined {
    if (errors[field] || hint) return errorId(field);
    return undefined;
  }

  function updateField<K extends keyof WorkoutFormValues>(
    field: K,
    value: WorkoutFormValues[K],
    clears: readonly WorkoutFormField[] = [],
  ) {
    setForm((previous) => ({ ...previous, [field]: value }));
    const keys = isWorkoutFormField(field) ? [...clears, field] : [...clears];
    setErrors((previous) => {
      let changed = false;
      const next = { ...previous };
      for (const key of keys) {
        if (key in next) {
          delete next[key];
          changed = true;
        }
      }
      return changed ? next : previous;
    });
    setResult(null);
    setLastPlan(null);
  }

  function focusField(field: WorkoutFormField) {
    window.requestAnimationFrame(() => {
      if (field === "repeatDays") {
        formRef.current
          ?.querySelector<HTMLElement>("#workout-repeatDays button")
          ?.focus();
        return;
      }
      const element = formRef.current?.elements.namedItem(field);
      if (element instanceof HTMLElement) element.focus();
    });
  }

  function handleSubmitError(caught: unknown, fallback: string) {
    if (caught instanceof ApiClientError) {
      if (caught.field === "name" || caught.field === "scheduleDate") {
        setErrors({ [caught.field]: caught.message });
        focusField(caught.field);
      } else {
        setResult({ tone: "error", message: caught.message });
      }
    } else {
      setResult({ tone: "error", message: fallback });
    }
  }

  function handleBuildModeChange(mode: BuildMode) {
    setBuildMode(mode);
    setErrors({});
    setResult(null);
    setLastPlan(null);
  }

  /** Text-built workouts map to a form before they go into a workout library. */
  function libraryFormFor(plan: GarminWorkoutPlan): WorkoutFormValues | null {
    if (buildMode !== "text") return form;
    const converted = workoutPlanToForm(plan, form, unitSystem);
    if (!converted.ok) {
      setResult({ tone: "error", message: converted.message });
      return null;
    }
    return converted.form;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isBusy || (!target && !libraryMode)) return;
    setResult(null);

    const built = preview;
    if (!built.ok) {
      setErrors(built.errors);
      if (
        buildMode === "text" &&
        (built.lineErrors.length > 0 || built.planErrors.length > 0)
      ) {
        const firstLine = built.lineErrors[0];
        setResult({
          tone: "error",
          message: firstLine
            ? `Line ${firstLine.line}: ${firstLine.message}`
            : (built.planErrors[0] ??
              "Check the workout text and try again."),
        });
        window.requestAnimationFrame(() => {
          document.getElementById("workout-text")?.focus();
        });
        return;
      }
      const firstField = FORM_FIELDS.find((field) => built.errors[field]);
      if (firstField) focusField(firstField);
      return;
    }

    setErrors({});

    if (libraryMode) {
      if (!onSaveToLibrary) return;
      const savedForm = libraryFormFor(built.plan);
      if (!savedForm) return;
      setIsBusy(true);
      try {
        await onSaveToLibrary(savedForm);
        setLastPlan(built.plan);
        setResult({
          tone: "success",
          message: `Saved "${built.plan.name}" to your workout library.`,
        });
      } catch (caught) {
        handleSubmitError(caught, "Could not save the workout. Try again.");
      } finally {
        setIsBusy(false);
      }
      return;
    }

    if (target === "calendar") {
      const repeated = buildRepeatedWorkoutEventInputs(
        built.plan,
        form.repeatDays,
        form.repeatWeeks,
        unitSystem,
      );
      if (!repeated.ok) {
        const { name, scheduleDate, repeatDays, repeatWeeks, steps } =
          repeated.errors;
        const nextErrors: WorkoutFormErrors = {
          ...(name ? { name } : {}),
          ...(scheduleDate ? { scheduleDate } : {}),
          ...(repeatDays ? { repeatDays } : {}),
          ...(repeatWeeks ? { repeatWeeks } : {}),
        };
        if (Object.keys(nextErrors).length > 0) {
          setErrors(nextErrors);
          const firstField = FORM_FIELDS.find((field) => nextErrors[field]);
          if (firstField) focusField(firstField);
        } else {
          setResult({
            tone: "error",
            message: steps ?? "Check the workout details and try again.",
          });
        }
        return;
      }
      setIsBusy(true);
      let created = 0;
      try {
        for (const input of repeated.inputs) {
          await createEvent({ input });
          created += 1;
        }
        setLastPlan(built.plan);
        const count = repeated.inputs.length;
        setResult({
          tone: "success",
          message:
            count === 1
              ? `Added "${built.plan.name}" to your calendar for ${formatDayShort(
                  built.plan.scheduleDate!,
                )}.`
              : `Added ${count} workouts for "${built.plan.name}" to your calendar.`,
        });
        setForm((previous) => ({
          ...previous,
          name: "",
          scheduleDate: "",
          repeatDays: [],
        }));
      } catch (caught) {
        if (created > 0) {
          const detail =
            caught instanceof ApiClientError ? ` ${caught.message}` : "";
          setResult({
            tone: "error",
            message: `Added ${created} of ${repeated.inputs.length} workouts, then stopped.${detail}`,
          });
        } else {
          handleSubmitError(
            caught,
            "Could not add the workout to your calendar. Try again.",
          );
        }
      } finally {
        setIsBusy(false);
      }
      return;
    }

    setIsBusy(true);
    try {
      const data = await apiJson<{ ok: true; message: string }>(
        "/api/garmin-mcp/workouts",
        {
          method: "POST",
          body: JSON.stringify(built.plan),
        },
      );
      setLastPlan(built.plan);
      setResult({ tone: "success", message: data.message });
      setForm((previous) => ({ ...previous, name: "", scheduleDate: "" }));
    } catch (caught) {
      handleSubmitError(caught, "Could not create the workout. Try again.");
    } finally {
      setIsBusy(false);
    }
  }

  const scheduleHint =
    target === "calendar"
      ? "Workouts on your calendar need a date."
      : target === "garmin"
        ? "Leave empty to save it in Garmin Connect without a date."
        : "Optional. Add a date so the workout lands on that day when imported.";

  let repeatHint: string | undefined;
  if (target === "calendar" && preview.ok && form.repeatDays.length > 0) {
    const repeated = buildRepeatedWorkoutEventInputs(
      preview.plan,
      form.repeatDays,
      form.repeatWeeks,
      unitSystem,
    );
    if (repeated.ok) {
      repeatHint = `Adds ${repeated.inputs.length} workout${
        repeated.inputs.length === 1 ? "" : "s"
      } to your calendar. Each copy can be edited or deleted on its own.`;
    } else if (repeated.errors.repeatWeeks) {
      repeatHint = repeated.errors.repeatWeeks;
    }
  }

  function handleExportZwo(plan: GarminWorkoutPlan) {
    try {
      const filename = workoutExportFilename(plan);
      const blob = new Blob([buildZwoWorkout(plan)], {
        type: "application/xml;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
      setResult({ tone: "success", message: `Exported ${filename}.` });
    } catch {
      setResult({
        tone: "error",
        message: "Could not export the workout. Try again.",
      });
    }
  }

  async function handleCopySteps(plan: GarminWorkoutPlan) {
    try {
      if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
        throw new Error("Clipboard is not available.");
      }
      await navigator.clipboard.writeText(buildIntervalsWorkoutText(plan));
      setResult({
        tone: "success",
        message: "Copied the structured steps for intervals.icu.",
      });
    } catch {
      setResult({
        tone: "error",
        message: "Could not copy the steps. Check clipboard access and try again.",
      });
    }
  }

  return (
    <div className="overflow-hidden rounded-2xl surface-3d shadow-panel">
          <div className="flex items-start gap-3 px-5 py-5 sm:px-6 sm:py-6">
            <span
              aria-hidden="true"
              className="hidden size-10 shrink-0 place-items-center rounded-xl bg-surface-container text-muted sm:grid"
            >
              <Dumbbell className="size-5" strokeWidth={1.8} />
            </span>
            <div className="min-w-0">
              <h2
                id="workout-builder-heading"
                className="display-title text-[1.3rem] text-on-surface"
              >
                {libraryMode ? "Build a workout" : "Workout builder"}
              </h2>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
                {libraryMode
                  ? "Build one structured workout and save it to your library. Pick it later when you plan an activity for an athlete."
                  : "Build one structured workout, then export it or send it to intervals.icu or Garmin Connect."}
              </p>
            </div>
            <MascotBadge
              pose="plan"
              size={52}
              className="ml-auto hidden shrink-0 sm:inline-grid"
            />
          </div>

          <div className="space-y-5 border-t border-outline px-5 py-5 sm:px-6 sm:py-6">
            {!target && !libraryMode ? (
              <div className="flex flex-col gap-3 rounded-xl border border-dashed border-outline bg-surface-muted/40 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-on-surface">
                    Build and export without an account
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted">
                    Download the .zwo file or copy the steps now. Connect
                    intervals.icu or Garmin MCP in Settings to send workouts
                    directly.
                  </p>
                </div>
                <Link
                  href="/settings"
                  className={buttonClassName({
                    variant: "outline",
                    size: "sm",
                    className: "shrink-0",
                  })}
                >
                  Open Settings
                </Link>
              </div>
            ) : null}

            <div className="flex flex-col gap-3 rounded-xl bg-surface-muted/50 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p
                  id="workout-build-mode-label"
                  className="text-sm font-semibold text-on-surface"
                >
                  Build method
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted">
                  {buildMode === "text"
                    ? "Type steps in plain text and export or send them right away."
                    : "Fill in the form, or switch to text for fast workout creation."}
                </p>
              </div>
              <SegmentedControl
                name="workoutBuildMode"
                labelledBy="workout-build-mode-label"
                value={buildMode}
                options={BUILD_MODE_OPTIONS}
                onChange={handleBuildModeChange}
                disabled={isBusy}
                className="shrink-0"
              />
            </div>

            {!libraryMode && target && availableTargets.length > 1 ? (
                <div className="flex flex-col gap-3 rounded-xl bg-surface-muted/50 px-4 py-3.5 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0">
                    <p
                      id="plan-target-label"
                      className="text-sm font-semibold text-on-surface"
                    >
                      Send to
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted">
                      {target === "calendar"
                        ? "Saves a planned workout to intervals.icu. It needs a date."
                        : "Creates the workout in Garmin Connect through your Garmin MCP server."}
                    </p>
                  </div>
                  <SegmentedControl
                    name="planTarget"
                    labelledBy="plan-target-label"
                    value={target}
                    options={TARGET_DESTINATION_OPTIONS}
                    onChange={setTargetPreference}
                    disabled={isBusy}
                    className="shrink-0"
                  />
                </div>
              ) : null}

              <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_22rem]">
                <form
                  ref={formRef}
                  onSubmit={handleSubmit}
                  noValidate
                  aria-label="Workout builder"
                  className="space-y-6"
                >
                  <PlanningStep step={1} title="Workout">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <PlanningField
                        label="Name"
                        htmlFor="workout-name"
                        error={errors.name}
                        errorId={errorId("name")}
                        className="sm:col-span-2"
                      >
                        <input
                          id="workout-name"
                          name="name"
                          type="text"
                          value={form.name}
                          onChange={(event) =>
                            updateField("name", event.target.value)
                          }
                          maxLength={120}
                          disabled={isBusy}
                          autoComplete="off"
                          placeholder="e.g. 5 × 1 km intervals"
                          aria-invalid={errors.name ? true : undefined}
                          aria-describedby={describedBy("name")}
                          className={inputClassName(Boolean(errors.name))}
                        />
                      </PlanningField>

                      <PlanningField label="Sport" htmlFor="workout-sport">
                        <select
                          id="workout-sport"
                          name="sport"
                          value={form.sport}
                          onChange={(event) =>
                            updateField(
                              "sport",
                              event.target.value as GarminWorkoutSport,
                            )
                          }
                          disabled={isBusy}
                          className={inputClassName(false)}
                        >
                          {GARMIN_WORKOUT_SPORT_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </PlanningField>

                      {!libraryMode ? (
                        <PlanningField
                          label="Schedule date"
                          htmlFor="workout-scheduleDate"
                          error={errors.scheduleDate}
                          errorId={errorId("scheduleDate")}
                          hint={scheduleHint}
                          optional={target !== "calendar"}
                        >
                          <input
                            id="workout-scheduleDate"
                            name="scheduleDate"
                            type="date"
                            value={form.scheduleDate}
                            min={MIN_DATE_KEY}
                            max={MAX_DATE_KEY}
                            onChange={(event) =>
                              updateField("scheduleDate", event.target.value)
                            }
                            disabled={isBusy}
                            aria-invalid={errors.scheduleDate ? true : undefined}
                            aria-describedby={describedBy(
                              "scheduleDate",
                              scheduleHint,
                            )}
                            className={cn(
                              inputClassName(Boolean(errors.scheduleDate)),
                              "tnum",
                            )}
                          />
                        </PlanningField>
                      ) : null}

                      {!libraryMode && target === "calendar" ? (
                        <>
                          <div id="workout-repeatDays" className="sm:col-span-2">
                            <span
                              id="workout-repeatDays-label"
                              className="flex items-baseline justify-between gap-2 text-xs font-semibold text-on-surface"
                            >
                              <span>Repeat on days</span>
                              <span className="text-[0.68rem] font-normal text-muted">
                                Optional
                              </span>
                            </span>
                            <div
                              role="group"
                              aria-labelledby="workout-repeatDays-label"
                              className="mt-1.5 flex flex-wrap gap-1.5"
                            >
                              {WORKOUT_REPEAT_WEEKDAY_OPTIONS.map((option) => {
                                const active = form.repeatDays.includes(
                                  option.value,
                                );
                                return (
                                  <button
                                    key={option.value}
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() =>
                                      updateField(
                                        "repeatDays",
                                        active
                                          ? form.repeatDays.filter(
                                              (day) => day !== option.value,
                                            )
                                          : [...form.repeatDays, option.value],
                                      )
                                    }
                                    disabled={isBusy}
                                    className={cn(
                                      "h-9 min-w-11 rounded-lg border px-2.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60",
                                      active
                                        ? "border-primary bg-primary text-on-primary"
                                        : "border-outline-strong bg-surface text-on-surface hover:bg-surface-muted",
                                    )}
                                  >
                                    {option.label}
                                  </button>
                                );
                              })}
                            </div>
                            {errors.repeatDays ? (
                              <p
                                id={errorId("repeatDays")}
                                className="mt-1.5 text-xs font-medium text-error"
                              >
                                {errors.repeatDays}
                              </p>
                            ) : (
                              <p
                                id={errorId("repeatDays")}
                                className="mt-1.5 text-[0.68rem] leading-relaxed text-muted"
                              >
                                The date above starts the plan. Leave all days
                                off to add one workout.
                              </p>
                            )}
                          </div>

                          {form.repeatDays.length > 0 ? (
                            <PlanningField
                              label="Repeat for weeks"
                              htmlFor="workout-repeatWeeks"
                              error={errors.repeatWeeks}
                              errorId={errorId("repeatWeeks")}
                              hint={repeatHint}
                              className="sm:col-span-2"
                            >
                              <input
                                id="workout-repeatWeeks"
                                name="repeatWeeks"
                                type="number"
                                inputMode="numeric"
                                min="1"
                                max="12"
                                step="1"
                                value={form.repeatWeeks}
                                onChange={(event) =>
                                  updateField("repeatWeeks", event.target.value)
                                }
                                disabled={isBusy}
                                placeholder="4"
                                aria-invalid={
                                  errors.repeatWeeks ? true : undefined
                                }
                                aria-describedby={describedBy(
                                  "repeatWeeks",
                                  repeatHint,
                                )}
                                className={cn(
                                  inputClassName(Boolean(errors.repeatWeeks)),
                                  "tnum",
                                )}
                              />
                            </PlanningField>
                          ) : null}
                        </>
                      ) : null}

                      <PlanningField
                        label="Notes"
                        htmlFor="workout-description"
                        error={errors.description}
                        errorId={errorId("description")}
                        hint={`${form.description.length}/500 characters.`}
                        optional
                        className="sm:col-span-2"
                      >
                        <textarea
                          id="workout-description"
                          name="description"
                          rows={2}
                          value={form.description}
                          onChange={(event) =>
                            updateField("description", event.target.value)
                          }
                          maxLength={500}
                          disabled={isBusy}
                          placeholder="Session notes, cues, or reminders."
                          aria-invalid={errors.description ? true : undefined}
                          aria-describedby={describedBy("description")}
                          className={cn(
                            "min-h-20 w-full resize-y rounded-xl border bg-surface px-3 py-2.5 text-sm leading-relaxed text-on-surface outline-none transition-colors placeholder:text-muted/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60",
                            errors.description
                              ? "border-error"
                              : "border-outline",
                          )}
                        />
                      </PlanningField>
                    </div>
                  </PlanningStep>

                  {buildMode === "form" ? (
                    <>
                  <PlanningStep
                    step={2}
                    title="Warm up"
                    className="border-t border-outline pt-5"
                  >
                    <div className="grid gap-4 sm:grid-cols-2">
                      <PlanningField
                        label="Minutes"
                        htmlFor="workout-warmupMinutes"
                        error={errors.warmupMinutes}
                        errorId={errorId("warmupMinutes")}
                        hint="0 to skip."
                      >
                        <div className="relative">
                          <input
                            id="workout-warmupMinutes"
                            name="warmupMinutes"
                            type="number"
                            inputMode="decimal"
                            min="0"
                            max="300"
                            step="1"
                            value={form.warmupMinutes}
                            onChange={(event) =>
                              updateField("warmupMinutes", event.target.value)
                            }
                            disabled={isBusy}
                            placeholder="10"
                            aria-invalid={
                              errors.warmupMinutes ? true : undefined
                            }
                            aria-describedby={describedBy(
                              "warmupMinutes",
                              "0 to skip.",
                            )}
                            className={cn(
                              inputClassName(Boolean(errors.warmupMinutes)),
                              "tnum pr-12",
                            )}
                          />
                          <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-muted">
                            min
                          </span>
                        </div>
                      </PlanningField>

                      <PlanningField
                        label="Heart rate zone"
                        htmlFor="workout-warmupZone"
                        hint="Used when no warm-up pace is set."
                      >
                        <select
                          id="workout-warmupZone"
                          name="warmupZone"
                          value={form.warmupZone}
                          onChange={(event) =>
                            updateField("warmupZone", event.target.value)
                          }
                          disabled={isBusy}
                          className={inputClassName(false)}
                        >
                          {NONE_ZONE_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </PlanningField>

                      <PlanningField
                        label="Fastest pace"
                        htmlFor="workout-warmupPaceFast"
                        error={errors.warmupPaceFast}
                        errorId={errorId("warmupPaceFast")}
                        hint="Optional. A pace pair replaces the heart rate zone."
                        optional
                      >
                        <div className="relative">
                          <input
                            id="workout-warmupPaceFast"
                            name="warmupPaceFast"
                            type="text"
                            inputMode="numeric"
                            value={form.warmupPaceFast}
                            onChange={(event) =>
                              updateField(
                                "warmupPaceFast",
                                event.target.value,
                              )
                            }
                            disabled={isBusy}
                            autoComplete="off"
                            placeholder="5:30"
                            aria-invalid={
                              errors.warmupPaceFast ? true : undefined
                            }
                            aria-describedby={describedBy(
                              "warmupPaceFast",
                              "Optional. A pace pair replaces the heart rate zone.",
                            )}
                            className={cn(
                              inputClassName(Boolean(errors.warmupPaceFast)),
                              "tnum pr-12",
                            )}
                          />
                          <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-muted">
                            /km
                          </span>
                        </div>
                      </PlanningField>

                      <PlanningField
                        label="Slowest pace"
                        htmlFor="workout-warmupPaceSlow"
                        error={errors.warmupPaceSlow}
                        errorId={errorId("warmupPaceSlow")}
                        optional
                      >
                        <div className="relative">
                          <input
                            id="workout-warmupPaceSlow"
                            name="warmupPaceSlow"
                            type="text"
                            inputMode="numeric"
                            value={form.warmupPaceSlow}
                            onChange={(event) =>
                              updateField(
                                "warmupPaceSlow",
                                event.target.value,
                              )
                            }
                            disabled={isBusy}
                            autoComplete="off"
                            placeholder="6:00"
                            aria-invalid={
                              errors.warmupPaceSlow ? true : undefined
                            }
                            aria-describedby={describedBy("warmupPaceSlow")}
                            className={cn(
                              inputClassName(Boolean(errors.warmupPaceSlow)),
                              "tnum pr-12",
                            )}
                          />
                          <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-muted">
                            /km
                          </span>
                        </div>
                      </PlanningField>
                    </div>
                  </PlanningStep>

                  <PlanningStep
                    step={3}
                    title="Main set"
                    className="border-t border-outline pt-5"
                  >
                    <div className="grid gap-4 sm:grid-cols-2">
                      <PlanningField
                        label="Repeats"
                        htmlFor="workout-repeats"
                        error={errors.repeats}
                        errorId={errorId("repeats")}
                      >
                        <input
                          id="workout-repeats"
                          name="repeats"
                          type="number"
                          inputMode="numeric"
                          min="1"
                          max="20"
                          step="1"
                          value={form.repeats}
                          onChange={(event) =>
                            updateField("repeats", event.target.value, [
                              "recoveryMinutes",
                            ])
                          }
                          disabled={isBusy}
                          placeholder="5"
                          aria-invalid={errors.repeats ? true : undefined}
                          aria-describedby={describedBy("repeats")}
                          className={cn(
                            inputClassName(Boolean(errors.repeats)),
                            "tnum",
                          )}
                        />
                      </PlanningField>

                      <PlanningControlGroup
                        labelId="workout-intervalMode-label"
                        label="Interval mode"
                      >
                        <SegmentedControl
                          name="intervalMode"
                          labelledBy="workout-intervalMode-label"
                          value={form.intervalMode}
                          options={INTERVAL_MODE_OPTIONS}
                          onChange={(value) =>
                            updateField("intervalMode", value, [
                              "intervalMinutes",
                              "intervalDistance",
                            ])
                          }
                          disabled={isBusy}
                        />
                      </PlanningControlGroup>

                      {form.intervalMode === "time" ? (
                        <PlanningField
                          label="Interval (min)"
                          htmlFor="workout-intervalMinutes"
                          error={errors.intervalMinutes}
                          errorId={errorId("intervalMinutes")}
                        >
                          <div className="relative">
                            <input
                              id="workout-intervalMinutes"
                              name="intervalMinutes"
                              type="number"
                              inputMode="decimal"
                              min="0.5"
                              max="600"
                              step="any"
                              value={form.intervalMinutes}
                              onChange={(event) =>
                                updateField(
                                  "intervalMinutes",
                                  event.target.value,
                                )
                              }
                              disabled={isBusy}
                              placeholder="5"
                              aria-invalid={
                                errors.intervalMinutes ? true : undefined
                              }
                              aria-describedby={describedBy(
                                "intervalMinutes",
                              )}
                              className={cn(
                                inputClassName(
                                  Boolean(errors.intervalMinutes),
                                ),
                                "tnum pr-12",
                              )}
                            />
                            <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-muted">
                              min
                            </span>
                          </div>
                        </PlanningField>
                      ) : (
                        <PlanningField
                          label={`Interval (${distanceUnit})`}
                          htmlFor="workout-intervalDistance"
                          error={errors.intervalDistance}
                          errorId={errorId("intervalDistance")}
                        >
                          <div className="relative">
                            <input
                              id="workout-intervalDistance"
                              name="intervalDistance"
                              type="number"
                              inputMode="decimal"
                              min="0"
                              step="any"
                              value={form.intervalDistance}
                              onChange={(event) =>
                                updateField(
                                  "intervalDistance",
                                  event.target.value,
                                )
                              }
                              disabled={isBusy}
                              placeholder={
                                distanceUnit === "mi" ? "0.62" : "1"
                              }
                              aria-invalid={
                                errors.intervalDistance ? true : undefined
                              }
                              aria-describedby={describedBy(
                                "intervalDistance",
                              )}
                              className={cn(
                                inputClassName(
                                  Boolean(errors.intervalDistance),
                                ),
                                "tnum pr-10",
                              )}
                            />
                            <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-muted">
                              {distanceUnit}
                            </span>
                          </div>
                        </PlanningField>
                      )}

                      <PlanningControlGroup
                        labelId="workout-intervalTarget-label"
                        label="Target"
                        className="sm:col-span-2"
                      >
                        <SegmentedControl
                          name="intervalTarget"
                          labelledBy="workout-intervalTarget-label"
                          value={form.intervalTarget}
                          options={TARGET_OPTIONS}
                          onChange={(value) =>
                            updateField("intervalTarget", value, [
                              "intervalZone",
                              "paceFast",
                              "paceSlow",
                            ])
                          }
                          disabled={isBusy}
                        />
                      </PlanningControlGroup>

                      {form.intervalTarget === "zone" ? (
                        <PlanningField
                          label="Heart rate zone"
                          htmlFor="workout-intervalZone"
                          error={errors.intervalZone}
                          errorId={errorId("intervalZone")}
                        >
                          <select
                            id="workout-intervalZone"
                            name="intervalZone"
                            value={form.intervalZone}
                            onChange={(event) =>
                              updateField("intervalZone", event.target.value)
                            }
                            disabled={isBusy}
                            aria-invalid={
                              errors.intervalZone ? true : undefined
                            }
                            aria-describedby={describedBy("intervalZone")}
                            className={inputClassName(
                              Boolean(errors.intervalZone),
                            )}
                          >
                            {ZONE_OPTIONS.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </select>
                        </PlanningField>
                      ) : null}

                      {form.intervalTarget === "pace" ? (
                        <>
                          <PlanningField
                            label="Fastest pace"
                            htmlFor="workout-paceFast"
                            error={errors.paceFast}
                            errorId={errorId("paceFast")}
                          >
                            <div className="relative">
                              <input
                                id="workout-paceFast"
                                name="paceFast"
                                type="text"
                                inputMode="numeric"
                                value={form.paceFast}
                                onChange={(event) =>
                                  updateField("paceFast", event.target.value)
                                }
                                disabled={isBusy}
                                autoComplete="off"
                                placeholder="4:30"
                                aria-invalid={
                                  errors.paceFast ? true : undefined
                                }
                                aria-describedby={describedBy("paceFast")}
                                className={cn(
                                  inputClassName(Boolean(errors.paceFast)),
                                  "tnum pr-12",
                                )}
                              />
                              <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-muted">
                                /km
                              </span>
                            </div>
                          </PlanningField>

                          <PlanningField
                            label="Slowest pace"
                            htmlFor="workout-paceSlow"
                            error={errors.paceSlow}
                            errorId={errorId("paceSlow")}
                          >
                            <div className="relative">
                              <input
                                id="workout-paceSlow"
                                name="paceSlow"
                                type="text"
                                inputMode="numeric"
                                value={form.paceSlow}
                                onChange={(event) =>
                                  updateField("paceSlow", event.target.value)
                                }
                                disabled={isBusy}
                                autoComplete="off"
                                placeholder="4:45"
                                aria-invalid={
                                  errors.paceSlow ? true : undefined
                                }
                                aria-describedby={describedBy("paceSlow")}
                                className={cn(
                                  inputClassName(Boolean(errors.paceSlow)),
                                  "tnum pr-12",
                                )}
                              />
                              <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-muted">
                                /km
                              </span>
                            </div>
                          </PlanningField>
                        </>
                      ) : null}

                      <PlanningField
                        label="Recovery (min)"
                        htmlFor="workout-recoveryMinutes"
                        error={errors.recoveryMinutes}
                        errorId={errorId("recoveryMinutes")}
                        hint="Used when repeats are more than 1. 0 means lap button."
                      >
                        <div className="relative">
                          <input
                            id="workout-recoveryMinutes"
                            name="recoveryMinutes"
                            type="number"
                            inputMode="decimal"
                            min="0"
                            max="180"
                            step="1"
                            value={form.recoveryMinutes}
                            onChange={(event) =>
                              updateField(
                                "recoveryMinutes",
                                event.target.value,
                              )
                            }
                            disabled={isBusy}
                            placeholder="2"
                            aria-invalid={
                              errors.recoveryMinutes ? true : undefined
                            }
                            aria-describedby={describedBy(
                              "recoveryMinutes",
                              "Used when repeats are more than 1. 0 means lap button.",
                            )}
                            className={cn(
                              inputClassName(Boolean(errors.recoveryMinutes)),
                              "tnum pr-12",
                            )}
                          />
                          <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-muted">
                            min
                          </span>
                        </div>
                      </PlanningField>

                      <PlanningField
                        label="Recovery heart rate zone"
                        htmlFor="workout-recoveryZone"
                        error={errors.recoveryZone}
                        errorId={errorId("recoveryZone")}
                        hint="Used when repeats are more than 1 and recovery is not a lap button."
                        optional
                      >
                        <select
                          id="workout-recoveryZone"
                          name="recoveryZone"
                          value={form.recoveryZone}
                          onChange={(event) =>
                            updateField("recoveryZone", event.target.value)
                          }
                          disabled={isBusy}
                          aria-invalid={errors.recoveryZone ? true : undefined}
                          aria-describedby={describedBy("recoveryZone")}
                          className={inputClassName(Boolean(errors.recoveryZone))}
                        >
                          {NONE_ZONE_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </PlanningField>
                    </div>
                  </PlanningStep>

                  <PlanningStep
                    step={4}
                    title="Cool down"
                    className="border-t border-outline pt-5"
                  >
                    <div className="grid gap-4 sm:grid-cols-2">
                      <PlanningField
                        label="Minutes"
                        htmlFor="workout-cooldownMinutes"
                        error={errors.cooldownMinutes}
                        errorId={errorId("cooldownMinutes")}
                        hint="0 to skip."
                      >
                        <div className="relative">
                          <input
                            id="workout-cooldownMinutes"
                            name="cooldownMinutes"
                            type="number"
                            inputMode="decimal"
                            min="0"
                            max="300"
                            step="1"
                            value={form.cooldownMinutes}
                            onChange={(event) =>
                              updateField("cooldownMinutes", event.target.value)
                            }
                            disabled={isBusy}
                            placeholder="10"
                            aria-invalid={
                              errors.cooldownMinutes ? true : undefined
                            }
                            aria-describedby={describedBy(
                              "cooldownMinutes",
                              "0 to skip.",
                            )}
                            className={cn(
                              inputClassName(Boolean(errors.cooldownMinutes)),
                              "tnum pr-12",
                            )}
                          />
                          <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-muted">
                            min
                          </span>
                        </div>
                      </PlanningField>

                      <PlanningField
                        label="Heart rate zone"
                        htmlFor="workout-cooldownZone"
                        hint="Used when no cool-down pace is set."
                      >
                        <select
                          id="workout-cooldownZone"
                          name="cooldownZone"
                          value={form.cooldownZone}
                          onChange={(event) =>
                            updateField("cooldownZone", event.target.value)
                          }
                          disabled={isBusy}
                          className={inputClassName(false)}
                        >
                          {NONE_ZONE_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </PlanningField>

                      <PlanningField
                        label="Fastest pace"
                        htmlFor="workout-cooldownPaceFast"
                        error={errors.cooldownPaceFast}
                        errorId={errorId("cooldownPaceFast")}
                        hint="Optional. A pace pair replaces the heart rate zone."
                        optional
                      >
                        <div className="relative">
                          <input
                            id="workout-cooldownPaceFast"
                            name="cooldownPaceFast"
                            type="text"
                            inputMode="numeric"
                            value={form.cooldownPaceFast}
                            onChange={(event) =>
                              updateField(
                                "cooldownPaceFast",
                                event.target.value,
                              )
                            }
                            disabled={isBusy}
                            autoComplete="off"
                            placeholder="5:45"
                            aria-invalid={
                              errors.cooldownPaceFast ? true : undefined
                            }
                            aria-describedby={describedBy(
                              "cooldownPaceFast",
                              "Optional. A pace pair replaces the heart rate zone.",
                            )}
                            className={cn(
                              inputClassName(Boolean(errors.cooldownPaceFast)),
                              "tnum pr-12",
                            )}
                          />
                          <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-muted">
                            /km
                          </span>
                        </div>
                      </PlanningField>

                      <PlanningField
                        label="Slowest pace"
                        htmlFor="workout-cooldownPaceSlow"
                        error={errors.cooldownPaceSlow}
                        errorId={errorId("cooldownPaceSlow")}
                        optional
                      >
                        <div className="relative">
                          <input
                            id="workout-cooldownPaceSlow"
                            name="cooldownPaceSlow"
                            type="text"
                            inputMode="numeric"
                            value={form.cooldownPaceSlow}
                            onChange={(event) =>
                              updateField(
                                "cooldownPaceSlow",
                                event.target.value,
                              )
                            }
                            disabled={isBusy}
                            autoComplete="off"
                            placeholder="6:15"
                            aria-invalid={
                              errors.cooldownPaceSlow ? true : undefined
                            }
                            aria-describedby={describedBy("cooldownPaceSlow")}
                            className={cn(
                              inputClassName(Boolean(errors.cooldownPaceSlow)),
                              "tnum pr-12",
                            )}
                          />
                          <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-muted">
                            /km
                          </span>
                        </div>
                      </PlanningField>
                    </div>
                  </PlanningStep>
                    </>
                  ) : (
                    <PlanningStep
                      step={2}
                      title="Steps"
                      className="border-t border-outline pt-5"
                    >
                      <div className="space-y-3">
                        <div>
                          <div className="mb-1.5 flex items-baseline justify-between gap-2">
                            <label
                              htmlFor="workout-text"
                              className="text-xs font-semibold text-on-surface"
                            >
                              Workout text
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                setWorkoutText(WORKOUT_TEXT_EXAMPLE);
                                setErrors({});
                                setResult(null);
                                setLastPlan(null);
                              }}
                              disabled={isBusy}
                              className="text-xs font-medium text-primary underline-offset-2 transition-colors duration-150 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
                            >
                              Use example
                            </button>
                          </div>
                          <textarea
                            id="workout-text"
                            name="workoutText"
                            rows={6}
                            value={workoutText}
                            onChange={(event) => {
                              setWorkoutText(event.target.value);
                              setResult(null);
                              setLastPlan(null);
                            }}
                            disabled={isBusy}
                            spellCheck={false}
                            autoCapitalize="off"
                            autoCorrect="off"
                            placeholder={"- 10m 60%\n5x 3m 105% 2m 50%\n- 10m 50%"}
                            aria-invalid={textLineErrors.length > 0 || undefined}
                            aria-describedby="workout-text-help"
                            className={cn(
                              "min-h-36 w-full resize-y rounded-xl border bg-surface px-3 py-2.5 font-mono text-sm leading-relaxed text-on-surface outline-none transition-colors placeholder:text-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60",
                              textLineErrors.length > 0
                                ? "border-error"
                                : "border-outline",
                            )}
                          />
                        </div>

                        {textLineErrors.length > 0 ||
                        textPlanErrors.length > 0 ? (
                          <ul
                            id="workout-text-errors"
                            role="alert"
                            className="space-y-1 rounded-xl border border-error bg-error-surface/60 px-3 py-2.5 text-xs font-medium leading-relaxed text-error"
                          >
                            {textLineErrors.map((error) => (
                              <li key={`${error.line}-${error.message}`}>
                                Line {error.line}: {error.message}
                              </li>
                            ))}
                            {textPlanErrors.map((error) => (
                              <li key={error}>{error}</li>
                            ))}
                          </ul>
                        ) : null}

                        <div
                          id="workout-text-help"
                          className="rounded-xl bg-surface-muted/50 px-3.5 py-3 text-xs leading-relaxed text-muted"
                        >
                          <p className="font-medium text-on-surface">
                            How to write steps
                          </p>
                          <ul className="mt-1.5 space-y-1">
                            <li>
                              <code className="font-mono text-on-surface">
                                10m 60%
                              </code>{" "}
                              — time and effort. Use s, m, or h for time,
                              and mtr, km, or mi for distance.
                            </li>
                            <li>
                              <code className="font-mono text-on-surface">
                                5x 3m 105% 2m 50%
                              </code>{" "}
                              — repeat the steps after 5x. Or put 5x on its
                              own line, list the steps below, and leave a
                              blank line after them.
                            </li>
                            <li>
                              <code className="font-mono text-on-surface">
                                30s Z4
                              </code>{" "}
                              or{" "}
                              <code className="font-mono text-on-surface">
                                1km 4:30-4:45/km
                              </code>{" "}
                              — heart-rate zone or pace target.
                            </li>
                          </ul>
                          <p className="mt-2">
                            Percentages map to heart-rate zones: under 56%
                            Z1, 56–75% Z2, 76–87% Z3, 88–100% Z4, over 100%
                            Z5.
                          </p>
                          <p className="mt-1.5">
                            Export .zwo, copy steps, or send to your calendar
                            or Garmin from any text. Saving to a workout
                            library works when the text has one warm-up, one
                            repeat set, and one cool-down.
                          </p>
                        </div>
                      </div>
                    </PlanningStep>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-3 border-t border-outline pt-5">
                    {libraryMode || target ? (
                      <Button
                        type="submit"
                        disabled={isBusy}
                        className="h-10 px-5"
                      >
                        {isBusy ? (
                          <LoaderCircle
                            aria-hidden="true"
                            className="size-4 animate-spin motion-reduce:animate-none"
                            strokeWidth={1.75}
                          />
                        ) : null}
                        {libraryMode
                          ? isBusy
                            ? "Saving workout..."
                            : "Save to library"
                          : isBusy
                            ? target === "calendar"
                              ? form.repeatDays.length > 0
                                ? "Saving workouts..."
                                : "Saving workout..."
                              : "Creating workout..."
                            : target === "calendar"
                              ? form.repeatDays.length > 0
                                ? "Add workouts to calendar"
                                : "Add to calendar"
                              : "Create workout"}
                      </Button>
                    ) : (
                      <p className="text-xs leading-relaxed text-muted">
                        Use Export .zwo or Copy steps in the preview, or
                        connect a destination in Settings to send directly.
                      </p>
                    )}
                  </div>
                </form>

                <aside className="lg:sticky lg:top-20">
                  <section
                    aria-labelledby="workout-preview-heading"
                    className="rounded-2xl border border-outline bg-surface-muted/30 p-5"
                  >
                    <h2
                      id="workout-preview-heading"
                      className="text-sm font-semibold text-on-surface"
                    >
                      Preview
                    </h2>

                    {result ? (
                      <InlineAlert tone={result.tone} className="mt-3">
                        {result.message}
                      </InlineAlert>
                    ) : null}

                    {shownPlan ? (
                      <div className="mt-3">
                        <p className="break-words text-sm font-medium text-on-surface">
                          {shownPlan.name}
                        </p>
                        <p className="mt-0.5 text-xs text-muted">
                          {getWorkoutSportLabel(shownPlan.sport)}
                          {shownPlan.scheduleDate
                            ? ` · ${formatDayShort(shownPlan.scheduleDate)}`
                            : ""}
                        </p>
                        <ul className="mt-3 space-y-1.5 border-t border-outline pt-3 text-[0.8125rem] leading-relaxed text-on-surface">
                          {describeWorkoutPlan(shownPlan, unitSystem).map(
                            (line, index) => (
                              <li
                                key={`${index}-${line}`}
                                className="tnum break-words"
                              >
                                {line}
                              </li>
                            ),
                          )}
                        </ul>
                        <div className="mt-4 flex flex-wrap gap-2 border-t border-outline pt-3">
                          <button
                            type="button"
                            onClick={() => handleExportZwo(shownPlan)}
                            className={buttonClassName({
                              variant: "outline",
                              size: "sm",
                            })}
                          >
                            <Download
                              aria-hidden="true"
                              className="size-3.5"
                              strokeWidth={1.9}
                            />
                            Export .zwo
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopySteps(shownPlan)}
                            className={buttonClassName({
                              variant: "outline",
                              size: "sm",
                            })}
                          >
                            <Copy
                              aria-hidden="true"
                              className="size-3.5"
                              strokeWidth={1.9}
                            />
                            Copy steps
                          </button>
                          {onSaveToLibrary && !libraryMode ? (
                            <button
                              type="button"
                              disabled={!preview.ok}
                              onClick={() => {
                                if (!preview.ok) return;
                                const savedForm = libraryFormFor(preview.plan);
                                if (!savedForm) return;
                                onSaveToLibrary(savedForm);
                                setResult({
                                  tone: "success",
                                  message: `Saved "${preview.plan.name}" to your workout library.`,
                                });
                              }}
                              className={buttonClassName({
                                variant: "outline",
                                size: "sm",
                              })}
                            >
                              <BookmarkPlus
                                aria-hidden="true"
                                className="size-3.5"
                                strokeWidth={1.9}
                              />
                              Save to library
                            </button>
                          ) : null}
                        </div>
                        <p className="mt-2 text-[0.68rem] leading-relaxed text-muted">
                          .zwo imports into intervals.icu and Zwift (bike and
                          run; power targets are estimated from heart-rate
                          zones or sport defaults). Copy steps uses intervals.icu
                          workout syntax for an event description. Keep one
                          target type across steps for the cleanest sync.
                        </p>
                      </div>
                    ) : (
                      <p className="mt-2 text-sm leading-relaxed text-muted">
                        Fill in the workout to see a preview and export it.
                      </p>
                    )}
                  </section>
                </aside>
              </div>
            </div>
        </div>
  );
}
