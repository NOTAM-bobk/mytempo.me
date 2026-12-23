"use client";

import { useId, useState, type FormEvent } from "react";
import { CalendarPlus, Check, LoaderCircle } from "lucide-react";
import { PlanningField } from "@/components/planning/planning-field";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { inputClassName } from "@/components/ui/secret-input";
import {
  useCoachWorkouts,
  useSaveCoachEvent,
  useSaveCoachEvents,
} from "@/hooks/use-coach";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import { ApiClientError } from "@/lib/api-client";
import type {
  CoachAthleteOption,
  CoachPlannedEvent,
} from "@/lib/coach/types";
import { workoutEntryToActivitySeed } from "@/lib/coach/workouts";
import {
  MAX_DATE_KEY,
  MIN_DATE_KEY,
  dateKeyFromLocalDate,
  type DateKey,
} from "@/lib/date-keys";
import { cn } from "@/lib/utils";
import {
  EVENT_CATEGORY_OPTIONS,
  buildEventWriteInput,
  defaultEventForm,
  eventCategorySupportsSport,
  eventCategorySupportsTargets,
  eventToFormValues,
  getEventSportOptions,
  isAllDayEventCategory,
  type EventFormErrors,
  type EventFormField,
  type EventFormValues,
  type PlannedEventCategory,
} from "@/lib/planning";
import { distanceUnitLabel } from "@/lib/units";

/**
 * Coach form for one planned activity. It reuses the athlete event editor
 * rules (same validation and write shape) and can start from a saved coach
 * workout.
 */
export function PlannedActivityForm({
  athletePublicId,
  athleteName,
  athletes = null,
  initialDate = null,
  editing,
  onDone,
  onCancel,
}: {
  athletePublicId?: string;
  athleteName?: string;
  /**
   * Accepted athletes to choose from. When set, one activity can go on
   * several calendars at once, and `athletePublicId` is not used.
   */
  athletes?: readonly CoachAthleteOption[] | null;
  /** Day clicked on the coach calendar. Defaults to today. */
  initialDate?: DateKey | null;
  editing: CoachPlannedEvent | null;
  onDone: (message: string) => void;
  onCancel: () => void;
}) {
  const formId = useId();
  const unitSystem = useUnitSystem();
  const distanceUnit = distanceUnitLabel(unitSystem);
  const todayKey = useTodayKey();
  const saveEvent = useSaveCoachEvent();
  const saveEvents = useSaveCoachEvents();
  const workoutsQuery = useCoachWorkouts(true);
  const savedWorkouts = workoutsQuery.data?.workouts ?? [];
  const multi = athletes !== null;
  const singleAthleteName = athleteName ?? "this athlete";

  const [form, setForm] = useState<EventFormValues>(() =>
    editing
      ? eventToFormValues({ id: editing.id, ...editing.event }, unitSystem)
      : defaultEventForm(
          initialDate ?? todayKey ?? dateKeyFromLocalDate(new Date()),
          "WORKOUT",
        ),
  );
  const [errors, setErrors] = useState<EventFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [selectedWorkoutId, setSelectedWorkoutId] = useState("");
  const [selectedAthletes, setSelectedAthletes] = useState<Set<string>>(
    () =>
      new Set(
        athletes && athletes.length === 1 ? [athletes[0]!.publicId] : [],
      ),
  );
  const [athleteError, setAthleteError] = useState<string | null>(null);

  const marker = isAllDayEventCategory(form.category);
  const supportsSport = eventCategorySupportsSport(form.category);
  const supportsTargets = eventCategorySupportsTargets(form.category);
  const busy = saveEvent.isPending || saveEvents.isPending;

  function fieldId(field: string): string {
    return `${formId}-${field}`;
  }

  function errorId(field: EventFormField): string {
    return `${formId}-${field}-error`;
  }

  function update(patch: Partial<EventFormValues>) {
    setForm((previous) => ({ ...previous, ...patch }));
    setFormError(null);
    setErrors((previous) => {
      const next = { ...previous };
      for (const key of Object.keys(patch) as EventFormField[]) {
        delete next[key];
      }
      return next;
    });
  }

  function handleCategory(category: PlannedEventCategory) {
    if (isAllDayEventCategory(category)) {
      update({
        category,
        type: "",
        allDay: true,
        durationMinutes: "",
        distance: "",
        load: "",
        endDate: "",
      });
      return;
    }
    update({
      category,
      type: form.type.trim() || "Run",
      allDay: false,
    });
  }

  function applySavedWorkout(id: string) {
    setSelectedWorkoutId(id);
    if (!id) return;
    const entry = savedWorkouts.find((item) => item.id === id);
    if (!entry) return;
    const seeded = workoutEntryToActivitySeed(entry, unitSystem);
    if (!seeded.ok) {
      setFormError(seeded.message);
      return;
    }
    setErrors({});
    setFormError(null);
    setForm((previous) => ({
      ...previous,
      category: "WORKOUT",
      type: seeded.fields.sport,
      name: seeded.fields.name,
      description: seeded.fields.description.slice(0, 1000),
      durationMinutes: seeded.fields.durationMinutes,
      distance: seeded.fields.distance,
      allDay: false,
      endDate: "",
    }));
  }

  function toggleAthlete(publicId: string) {
    setAthleteError(null);
    setFormError(null);
    setSelectedAthletes((previous) => {
      const next = new Set(previous);
      if (next.has(publicId)) next.delete(publicId);
      else next.add(publicId);
      return next;
    });
  }

  function selectAllAthletes() {
    if (!athletes) return;
    setAthleteError(null);
    setFormError(null);
    setSelectedAthletes(new Set(athletes.map((item) => item.publicId)));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setFormError(null);
    const built = buildEventWriteInput(form, unitSystem);
    if (!built.ok) {
      setErrors(built.errors);
      setFormError("Check the highlighted fields and try again.");
      return;
    }
    if (multi && selectedAthletes.size === 0) {
      setAthleteError("Choose at least one athlete.");
      setFormError("Check the highlighted fields and try again.");
      return;
    }
    setErrors({});
    setAthleteError(null);
    try {
      if (editing) {
        if (!athletePublicId) {
          setFormError("Choose an athlete.");
          return;
        }
        await saveEvent.mutateAsync({
          athlete: athletePublicId,
          eventId: editing.id,
          event: built.input,
        });
        onDone(
          `Updated "${built.input.name}". The change is on ${singleAthleteName}'s calendar.`,
        );
        return;
      }
      if (athletes) {
        const chosen = athletes.filter((item) =>
          selectedAthletes.has(item.publicId),
        );
        await saveEvents.mutateAsync({
          athletes: chosen.map((item) => item.publicId),
          event: built.input,
        });
        onDone(
          chosen.length === 1
            ? `Planned "${built.input.name}" for ${chosen[0]?.name ?? "your athlete"}. It is on their calendar now.`
            : `Planned "${built.input.name}" for ${chosen.length} athletes. It is on their calendars now.`,
        );
        return;
      }
      if (!athletePublicId) {
        setFormError("Choose an athlete.");
        return;
      }
      await saveEvent.mutateAsync({
        athlete: athletePublicId,
        event: built.input,
      });
      onDone(
        `Planned "${built.input.name}" for ${singleAthleteName}. It is on their calendar now.`,
      );
    } catch (caught) {
      setFormError(
        caught instanceof ApiClientError
          ? caught.message
          : "Could not save the planned activity. Try again.",
      );
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label={editing ? "Edit planned activity" : "Add planned activity"}
      className={cn(
        "rounded-2xl border border-outline bg-surface p-4 sm:p-5",
        multi ? "rounded-xl" : "shadow-panel",
      )}
    >
      <div className="flex items-start gap-2.5">
        <span
          aria-hidden="true"
          className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-primary-container text-on-primary-container"
        >
          <CalendarPlus className="size-4" strokeWidth={1.8} />
        </span>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-on-surface">
            {editing
              ? "Edit planned activity"
              : athletes && athletes.length === 1
                ? `Plan an activity for ${athletes[0]!.name}`
                : "Plan an activity for your athletes"}
          </h3>
          <p className="mt-0.5 text-xs leading-relaxed text-muted">
            {multi
              ? "Choose who sees it on their calendar. It says it comes from you, and they cannot edit it there."
              : "It shows on their calendar and says it is from you. They cannot edit it there."}
          </p>
        </div>
      </div>

      {formError ? (
        <InlineAlert tone="error" className="mt-3.5 text-xs">
          {formError}
        </InlineAlert>
      ) : null}

      {athletes ? (
        <fieldset className="mt-4 rounded-xl border border-outline bg-surface-muted/35 p-3.5 sm:p-4">
          <legend className="px-1 text-xs font-semibold text-on-surface">
            Shows on
          </legend>
          {athletes.length > 1 ? (
            <div className="flex justify-end gap-1">
              <button
                type="button"
                onClick={selectAllAthletes}
                disabled={busy}
                className="rounded-md px-2 py-1 text-xs font-medium text-primary transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50"
              >
                Select all
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedAthletes(new Set());
                  setAthleteError(null);
                }}
                disabled={busy || selectedAthletes.size === 0}
                className="rounded-md px-2 py-1 text-xs font-medium text-muted transition-colors hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-40"
              >
                Clear
              </button>
            </div>
          ) : null}
          <div className="mt-1.5 flex flex-wrap gap-2">
            {athletes.map((option) => {
              const checked = selectedAthletes.has(option.publicId);
              return (
                <button
                  key={option.publicId}
                  type="button"
                  onClick={() => toggleAthlete(option.publicId)}
                  aria-pressed={checked}
                  disabled={busy}
                  className={cn(
                    "inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50",
                    checked
                      ? "border-primary bg-primary-container text-on-primary-container"
                      : "border-outline bg-surface text-on-surface hover:bg-surface-muted",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "grid size-4 shrink-0 place-items-center rounded border",
                      checked
                        ? "border-primary bg-primary text-on-primary"
                        : "border-outline-strong bg-surface",
                    )}
                  >
                    {checked ? (
                      <Check className="size-3" strokeWidth={2.6} />
                    ) : null}
                  </span>
                  <span className="max-w-48 truncate">{option.name}</span>
                </button>
              );
            })}
          </div>
          {athleteError ? (
            <p role="alert" className="mt-1.5 text-xs font-medium text-error">
              {athleteError}
            </p>
          ) : (
            <p className="mt-1.5 text-[0.68rem] leading-relaxed text-muted">
              {selectedAthletes.size === 0
                ? "Choose at least one athlete."
                : selectedAthletes.size === 1
                  ? "It shows on 1 athlete's calendar."
                  : `It goes on ${selectedAthletes.size} calendars.`}
            </p>
          )}
        </fieldset>
      ) : null}

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {savedWorkouts.length > 0 ? (
          <PlanningField
            label="Start from a saved workout"
            htmlFor={fieldId("savedWorkout")}
            hint="Fills the name, sport, notes, time, and distance. You can edit them after."
            className="sm:col-span-2"
          >
            <select
              id={fieldId("savedWorkout")}
              name="savedWorkout"
              value={selectedWorkoutId}
              onChange={(event) => applySavedWorkout(event.target.value)}
              disabled={busy}
              className={inputClassName(false)}
            >
              <option value="">Start from scratch</option>
              {savedWorkouts.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name}
                </option>
              ))}
            </select>
          </PlanningField>
        ) : null}

        <PlanningField
          label="Category"
          htmlFor={fieldId("category")}
          error={errors.category}
          errorId={errorId("category")}
        >
          <select
            id={fieldId("category")}
            name="category"
            value={form.category}
            onChange={(event) =>
              handleCategory(event.target.value as PlannedEventCategory)
            }
            disabled={busy}
            className={inputClassName(Boolean(errors.category))}
          >
            {EVENT_CATEGORY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </PlanningField>

        {supportsSport ? (
          <PlanningField
            label="Sport"
            htmlFor={fieldId("type")}
            error={errors.type}
            errorId={errorId("type")}
          >
            <select
              id={fieldId("type")}
              name="type"
              value={form.type}
              onChange={(event) => update({ type: event.target.value })}
              disabled={busy}
              className={inputClassName(Boolean(errors.type))}
            >
              {getEventSportOptions(form.type).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </PlanningField>
        ) : null}

        <PlanningField
          label="Name"
          htmlFor={fieldId("name")}
          error={errors.name}
          errorId={errorId("name")}
          className="sm:col-span-2"
        >
          <input
            id={fieldId("name")}
            name="name"
            type="text"
            value={form.name}
            onChange={(event) => update({ name: event.target.value })}
            maxLength={160}
            autoComplete="off"
            placeholder="e.g. 5 × 1 km threshold intervals"
            disabled={busy}
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={errors.name ? errorId("name") : undefined}
            className={inputClassName(Boolean(errors.name))}
          />
        </PlanningField>

        <PlanningField
          label="Date"
          htmlFor={fieldId("startDate")}
          error={errors.startDate}
          errorId={errorId("startDate")}
        >
          <input
            id={fieldId("startDate")}
            name="startDate"
            type="date"
            value={form.startDate}
            min={MIN_DATE_KEY}
            max={MAX_DATE_KEY}
            onChange={(event) => update({ startDate: event.target.value })}
            disabled={busy}
            aria-invalid={errors.startDate ? true : undefined}
            aria-describedby={errors.startDate ? errorId("startDate") : undefined}
            className={inputClassName(Boolean(errors.startDate), "tnum")}
          />
        </PlanningField>

        {marker ? null : (
          <div>
            <PlanningField
              label="Start time"
              htmlFor={fieldId("startTime")}
              error={errors.startTime}
              errorId={errorId("startTime")}
              hint={form.allDay ? "All-day activity." : undefined}
            >
              <input
                id={fieldId("startTime")}
                name="startTime"
                type="time"
                value={form.startTime}
                onChange={(event) => update({ startTime: event.target.value })}
                disabled={busy || form.allDay}
                aria-invalid={errors.startTime ? true : undefined}
                aria-describedby={errorId("startTime")}
                className={inputClassName(Boolean(errors.startTime), "tnum")}
              />
            </PlanningField>
            <label className="mt-2 inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-muted">
              <input
                type="checkbox"
                checked={form.allDay}
                onChange={(event) => update({ allDay: event.target.checked })}
                disabled={busy}
                className="size-4 accent-[var(--primary)]"
              />
              All day
            </label>
          </div>
        )}

        {supportsTargets ? (
          <>
            <PlanningField
              label="Duration"
              htmlFor={fieldId("durationMinutes")}
              error={errors.durationMinutes}
              errorId={errorId("durationMinutes")}
              optional
              hint="Minutes, for example 50."
            >
              <input
                id={fieldId("durationMinutes")}
                name="durationMinutes"
                type="text"
                inputMode="decimal"
                value={form.durationMinutes}
                onChange={(event) =>
                  update({ durationMinutes: event.target.value })
                }
                placeholder="50"
                disabled={busy}
                aria-invalid={errors.durationMinutes ? true : undefined}
                aria-describedby={errorId("durationMinutes")}
                className={inputClassName(
                  Boolean(errors.durationMinutes),
                  "tnum",
                )}
              />
            </PlanningField>

            <PlanningField
              label="Distance"
              htmlFor={fieldId("distance")}
              error={errors.distance}
              errorId={errorId("distance")}
              optional
              hint={`In ${distanceUnit}.`}
            >
              <div className="relative">
                <input
                  id={fieldId("distance")}
                  name="distance"
                  type="text"
                  inputMode="decimal"
                  value={form.distance}
                  onChange={(event) =>
                    update({ distance: event.target.value })
                  }
                  placeholder="10"
                  disabled={busy}
                  aria-invalid={errors.distance ? true : undefined}
                  aria-describedby={errorId("distance")}
                  className={inputClassName(
                    Boolean(errors.distance),
                    "tnum pr-10",
                  )}
                />
                <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-muted">
                  {distanceUnit}
                </span>
              </div>
            </PlanningField>

            <PlanningField
              label="Training load"
              htmlFor={fieldId("load")}
              error={errors.load}
              errorId={errorId("load")}
              optional
              hint="A whole number, for example 45."
            >
              <input
                id={fieldId("load")}
                name="load"
                type="text"
                inputMode="numeric"
                value={form.load}
                onChange={(event) => update({ load: event.target.value })}
                placeholder="45"
                disabled={busy}
                aria-invalid={errors.load ? true : undefined}
                aria-describedby={errorId("load")}
                className={inputClassName(Boolean(errors.load), "tnum")}
              />
            </PlanningField>
          </>
        ) : null}

        <PlanningField
          label="Notes"
          htmlFor={fieldId("description")}
          error={errors.description}
          errorId={errorId("description")}
          optional
          hint="The athlete sees these notes on the activity."
          className="sm:col-span-2"
        >
          <textarea
            id={fieldId("description")}
            name="description"
            value={form.description}
            onChange={(event) => update({ description: event.target.value })}
            maxLength={1000}
            rows={4}
            placeholder="Warm up 10 min easy, then 5 × 1 km at threshold."
            disabled={busy}
            aria-invalid={errors.description ? true : undefined}
            aria-describedby={errorId("description")}
            className={inputClassName(
              Boolean(errors.description),
              "min-h-24 resize-y py-2.5 leading-relaxed",
            )}
          />
        </PlanningField>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-outline pt-4">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={busy}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? (
            <LoaderCircle
              aria-hidden="true"
              className="size-4 animate-spin motion-reduce:animate-none"
            />
          ) : null}
          {busy
            ? "Saving..."
            : editing
              ? "Save changes"
              : "Add planned activity"}
        </Button>
      </div>
    </form>
  );
}
