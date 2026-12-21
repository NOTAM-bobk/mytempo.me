"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import {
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
  buildIntervalsWorkoutText,
  buildWorkoutEventInput,
  buildZwoWorkout,
  workoutExportFilename,
} from "@/lib/workout-planning";
import { cn } from "@/lib/utils";

/**
 * Single structured workout for intervals.icu or Garmin Connect: name, warm
 * up, main set, cool down, with a live preview beside the form.
 */
type PlanTarget = "calendar" | "garmin";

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
  "warmupMinutes",
  "repeats",
  "intervalMinutes",
  "intervalDistance",
  "intervalZone",
  "paceFast",
  "paceSlow",
  "recoveryMinutes",
  "cooldownMinutes",
] as const satisfies readonly WorkoutFormField[];

function isWorkoutFormField(value: string): value is WorkoutFormField {
  return (FORM_FIELDS as readonly string[]).includes(value);
}

type ResultMessage = { tone: "success" | "error"; message: string };

export function WorkoutBuilder({ providers }: { providers: ProviderStatus }) {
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
    defaultWorkoutForm(),
  );
  const [errors, setErrors] = useState<WorkoutFormErrors>({});
  const [result, setResult] = useState<ResultMessage | null>(null);
  const [lastPlan, setLastPlan] = useState<GarminWorkoutPlan | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const preview = buildGarminWorkoutPlan(form, unitSystem);
  const shownPlan = preview.ok ? preview.plan : lastPlan;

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

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isBusy || !target) return;
    setResult(null);

    const built = buildGarminWorkoutPlan(form, unitSystem);
    if (!built.ok) {
      setErrors(built.errors);
      const firstField = FORM_FIELDS.find((field) => built.errors[field]);
      if (firstField) focusField(firstField);
      return;
    }

    setErrors({});

    if (target === "calendar") {
      const eventInput = buildWorkoutEventInput(built.plan, unitSystem);
      if (!eventInput.ok) {
        if (eventInput.field === "name" || eventInput.field === "scheduleDate") {
          setErrors({ [eventInput.field]: eventInput.message });
          focusField(eventInput.field);
        } else {
          setResult({ tone: "error", message: eventInput.message });
        }
        return;
      }
      setIsBusy(true);
      try {
        await createEvent({ input: eventInput.input });
        setLastPlan(built.plan);
        setResult({
          tone: "success",
          message: `Added "${built.plan.name}" to your calendar for ${formatDayShort(
            built.plan.scheduleDate!,
          )}.`,
        });
        setForm((previous) => ({ ...previous, name: "", scheduleDate: "" }));
      } catch (caught) {
        handleSubmitError(
          caught,
          "Could not add the workout to your calendar. Try again.",
        );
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
    <div className="overflow-hidden rounded-2xl border border-outline bg-surface shadow-panel">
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
                Workout builder
              </h2>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
                Build one structured workout, then export it or send it to
                intervals.icu or Garmin Connect.
              </p>
            </div>
            <MascotBadge
              pose="plan"
              size={52}
              className="ml-auto hidden shrink-0 sm:inline-grid"
            />
          </div>

          <div className="space-y-5 border-t border-outline px-5 py-5 sm:px-6 sm:py-6">
            {!target ? (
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

            {target && availableTargets.length > 1 ? (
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
                    </div>
                  </PlanningStep>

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
                    </div>
                  </PlanningStep>

                  <div className="flex flex-wrap items-center justify-end gap-3 border-t border-outline pt-5">
                    {target ? (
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
                        {isBusy
                          ? target === "calendar"
                            ? "Saving workout..."
                            : "Creating workout..."
                          : target === "calendar"
                            ? "Add to calendar"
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
