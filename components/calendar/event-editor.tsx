"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  Activity,
  CalendarCheck,
  Library,
  LoaderCircle,
  Trash2,
  X,
  type LucideIcon,
} from "lucide-react";
import { EventLibraryPicker } from "@/components/calendar/event-library-picker";
import { ApiClientError } from "@/lib/api-client";
import {
  addDays,
  isValidDateKey,
  MAX_DATE_KEY,
  MIN_DATE_KEY,
  type DateKey,
} from "@/lib/date-keys";
import type { CalendarEventSummary } from "@/lib/intervals/types";
import {
  EVENT_CATEGORY_OPTIONS,
  EVENT_REPEAT_OPTIONS,
  buildEventWriteInput,
  buildRepeatedEventInputs,
  defaultEventForm,
  defaultRepeatUntil,
  eventCategorySupportsEndDate,
  eventCategorySupportsSport,
  eventCategorySupportsTargets,
  eventToFormValues,
  getEventSportOptions,
  isMarkerEventCategory,
  isWritableEventCategory,
  type EventFormErrors,
  type EventFormField,
  type EventFormValues,
  type EventRepeatFrequency,
  type PlannedEventCategory,
  type EventWriteInput,
} from "@/lib/planning";
import { distanceUnitLabel, type UnitSystem } from "@/lib/units";
import {
  libraryWorkoutToEventFields,
  type WorkoutLibraryEntry,
} from "@/lib/workout-library";
import { cn } from "@/lib/utils";
import { ToggleSwitch } from "@/components/ui/toggle-switch";
import type { EventMutations } from "@/hooks/use-planning";

export type EventEditorTarget =
  | { mode: "create"; date: DateKey; category?: PlannedEventCategory }
  | { mode: "edit"; event: CalendarEventSummary };

export type EventSyncTargets = {
  googleCalendar: boolean;
  intervals: boolean;
};

const DEFAULT_SYNC_TARGETS: EventSyncTargets = {
  googleCalendar: false,
  intervals: false,
};

function SyncTargetRow({
  icon: Icon,
  label,
  connected,
  checked,
  onToggle,
  detail,
  missingDetail,
}: {
  icon: LucideIcon;
  label: string;
  connected: boolean;
  checked: boolean;
  onToggle: (next: boolean) => void;
  detail: string;
  missingDetail: string;
}) {
  return (
    <li className="flex items-start gap-3 px-3.5 py-3">
      <span
        aria-hidden="true"
        className={cn(
          "mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg",
          connected
            ? "bg-primary-container/40 text-primary"
            : "bg-surface-muted text-muted",
        )}
      >
        <Icon className="size-4" strokeWidth={1.8} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span id={`${label}-sync`} className="text-sm font-medium text-on-surface">{label}</span>
          <span
            className={cn(
              "inline-flex items-center gap-1.5 text-[0.68rem] font-medium",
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
        </span>
        <span className="mt-0.5 block text-xs leading-relaxed text-muted">
          {connected ? detail : missingDetail}
        </span>
      </span>
      <ToggleSwitch
        checked={connected && checked}
        disabled={!connected}
        labelledBy={`${label}-sync`}
        onChange={onToggle}
      />
    </li>
  );
}

const API_FIELD_TO_FORM: Record<string, EventFormField> = {
  category: "category",
  type: "type",
  name: "name",
  description: "description",
  startDateLocal: "startDate",
  endDateLocal: "endDate",
  plannedTimeSeconds: "durationMinutes",
  plannedDistanceMeters: "distance",
  plannedLoad: "load",
};

function fieldClass(hasError: boolean): string {
  return cn(
    "h-11 w-full rounded-xl border bg-surface px-3 text-sm text-on-surface outline-none transition-colors placeholder:text-muted/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60",
    hasError ? "border-error" : "border-outline",
  );
}

function Field({
  label,
  htmlFor,
  error,
  errorId,
  hint,
  optional = false,
  className,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  errorId: string;
  hint?: string;
  optional?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className}>
      <label
        htmlFor={htmlFor}
        className="flex items-baseline justify-between gap-2 text-xs font-semibold text-on-surface"
      >
        <span>{label}</span>
        {optional ? (
          <span className="text-[0.68rem] font-normal text-muted">Optional</span>
        ) : null}
      </label>
      <div className="mt-1.5">{children}</div>
      {error ? (
        <p id={errorId} className="mt-1.5 text-xs font-medium text-error">
          {error}
        </p>
      ) : hint ? (
        <p id={errorId} className="mt-1.5 text-[0.68rem] leading-relaxed text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function FormSection({
  title,
  columns = 2,
  children,
}: {
  title: string;
  columns?: 2 | 3;
  children: ReactNode;
}) {
  return (
    <section className="space-y-4">
      <h3 className="text-[0.72rem] font-medium text-muted">
        {title}
      </h3>
      <div
        className={cn(
          "grid gap-4",
          columns === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2",
        )}
      >
        {children}
      </div>
    </section>
  );
}

export function EventEditor({
  target,
  unitSystem,
  createEvent,
  updateEvent,
  deleteEvent,
  onClose,
  onSaved,
  onDeleted,
  syncTargets = DEFAULT_SYNC_TARGETS,
}: {
  target: EventEditorTarget;
  unitSystem: UnitSystem;
  createEvent: EventMutations["createEvent"];
  updateEvent: EventMutations["updateEvent"];
  deleteEvent: EventMutations["deleteEvent"];
  onClose: () => void;
  onSaved: (event: CalendarEventSummary, message: string) => void;
  onDeleted: (event: CalendarEventSummary) => void;
  /** Connected calendars that receive new events. */
  syncTargets?: EventSyncTargets;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const formId = useId();
  const isEdit = target.mode === "edit";

  const [values, setValues] = useState<EventFormValues>(() =>
    target.mode === "edit"
      ? eventToFormValues(target.event, unitSystem)
      : defaultEventForm(target.date, target.category),
  );
  const [errors, setErrors] = useState<EventFormErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryMessage, setLibraryMessage] = useState<string | null>(null);
  const [syncEnabled, setSyncEnabled] = useState({
    googleCalendar: syncTargets.googleCalendar,
    intervals: syncTargets.intervals,
  });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    const previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    // Skip the automatic keyboard on phones; it would cover half the form.
    if (window.matchMedia("(pointer: fine)").matches) {
      nameInputRef.current?.focus();
    }
    return () => {
      // Close the native dialog before React removes it so focus and the
      // top-layer stack unwind cleanly. The parent then focuses its trigger.
      if (dialog.open) dialog.close();
      document.documentElement.style.overflow = previousOverflow;
    };
  }, []);

  const isNote = values.category === "NOTE";
  const showsSport = eventCategorySupportsSport(values.category);
  const showsEndDate = eventCategorySupportsEndDate(values.category);
  const showsTargets = eventCategorySupportsTargets(values.category);
  const sportOptions = getEventSportOptions(values.type);
  const endMax =
    values.startDate && isValidDateKey(values.startDate)
      ? addDays(values.startDate, 30)
      : undefined;
  const canDelete =
    isEdit &&
    target.event.canEdit !== false &&
    isWritableEventCategory(target.event.category);

  function errorId(field: EventFormField): string {
    return `${formId}-${field}-error`;
  }

  function describedBy(field: EventFormField, hint?: string): string | undefined {
    if (errors[field]) return errorId(field);
    if (hint) return errorId(field);
    return undefined;
  }

  function clearError(field: EventFormField) {
    setErrors((previous) => {
      if (!(field in previous)) return previous;
      const next = { ...previous };
      delete next[field];
      return next;
    });
  }

  function setField<K extends keyof EventFormValues>(
    field: K,
    value: EventFormValues[K],
  ) {
    setValues((previous) => ({ ...previous, [field]: value }));
    clearError(field as EventFormField);
    setServerError(null);
  }

  function focusField(field: EventFormField) {
    window.requestAnimationFrame(() => {
      const element = formRef.current?.elements.namedItem(field);
      if (element instanceof HTMLElement) element.focus();
    });
  }

  function handleRepeatChange(next: EventRepeatFrequency) {
    setValues((previous) => {
      const keepUntil =
        next !== "none" &&
        previous.repeatUntil &&
        isValidDateKey(previous.repeatUntil) &&
        previous.repeatUntil >= previous.startDate;
      return {
        ...previous,
        repeat: next,
        repeatUntil:
          next === "none"
            ? ""
            : keepUntil
              ? previous.repeatUntil
              : defaultRepeatUntil(previous.startDate, next),
      };
    });
    clearError("repeat");
    clearError("repeatUntil");
    setServerError(null);
  }

  function handleCategoryChange(next: EventFormValues["category"]) {
    setValues((previous) => {
      if (isMarkerEventCategory(next)) {
        return {
          ...previous,
          category: next,
          allDay: true,
          endDate: next === "NOTE" ? "" : previous.endDate,
          durationMinutes: "",
          distance: "",
          load: "",
        };
      }
      if (next === "WORKOUT" || next === "TARGET") {
        return {
          ...previous,
          category: next,
          allDay: false,
          endDate: "",
        };
      }
      return { ...previous, category: next, allDay: false };
    });
    setErrors({});
    setServerError(null);
  }

  function handleApiError(error: unknown, fallback: string): boolean {
    if (error instanceof ApiClientError) {
      const mapped = error.field
        ? API_FIELD_TO_FORM[error.field]
        : undefined;
      if (mapped) {
        setErrors({ [mapped]: error.message });
        focusField(mapped);
        return true;
      }
      setServerError(error.message);
      return true;
    }
    setServerError(fallback);
    return true;
  }

  function handleLibrarySelect(entry: WorkoutLibraryEntry) {
    const fields = libraryWorkoutToEventFields(entry, unitSystem);
    setValues((previous) => ({
      ...previous,
      category: fields.category,
      type: fields.type,
      name: fields.name,
      description: fields.description,
      allDay: false,
      endDate: "",
      durationMinutes: fields.durationMinutes,
      distance: fields.distance,
      load: "",
    }));
    setErrors({});
    setServerError(null);
    setLibraryOpen(false);
    setLibraryMessage(`Loaded "${entry.name}" from your workout library.`);
    window.requestAnimationFrame(() => nameInputRef.current?.focus());
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isBusy) return;
    setServerError(null);
    setLibraryMessage(null);

    const result = buildEventWriteInput(values, unitSystem);
    if (!result.ok) {
      setErrors(result.errors);
      const firstField = (
        [
          "category",
          "type",
          "name",
          "startDate",
          "startTime",
          "endDate",
          "durationMinutes",
          "distance",
          "load",
          "description",
          "repeat",
          "repeatUntil",
        ] as const
      ).find((field) => result.errors[field]);
      if (firstField) focusField(firstField);
      return;
    }

    let repeatInputs: EventWriteInput[] | null = null;
    if (target.mode === "create" && values.repeat !== "none") {
      const repeated = buildRepeatedEventInputs(
        result.input,
        values.repeat,
        values.repeatUntil,
      );
      if (!repeated.ok) {
        setErrors(repeated.errors);
        const repeatField = (["repeatUntil", "repeat"] as const).find(
          (field) => repeated.errors[field],
        );
        if (repeatField) focusField(repeatField);
        return;
      }
      repeatInputs = repeated.inputs;
    }

    setErrors({});
    setIsBusy(true);
    try {
      if (target.mode === "edit") {
        const response = await updateEvent({
          eventId: target.event.id,
          input: result.input,
        });
        onSaved(response.event, `Saved "${response.event.name}".`);
      } else if (repeatInputs) {
        let lastEvent: CalendarEventSummary | null = null;
        let created = 0;
        try {
          for (const input of repeatInputs) {
            const response = await createEvent({ input });
            lastEvent = response.event;
            created += 1;
          }
        } catch (error) {
          const detail =
            error instanceof ApiClientError ? ` ${error.message}` : "";
          setServerError(
            `Added ${created} of ${repeatInputs.length} events, then stopped.${detail}`,
          );
          return;
        }
        if (lastEvent) {
          onSaved(
            lastEvent,
            `Added ${created} event${created === 1 ? "" : "s"} for "${lastEvent.name}".`,
          );
        }
      } else {
        const response = await createEvent({ input: result.input });
        onSaved(response.event, `Added "${response.event.name}".`);
      }
    } catch (error) {
      handleApiError(error, "Could not save the event. Try again.");
    } finally {
      setIsBusy(false);
    }
  }

  async function handleDelete() {
    if (target.mode !== "edit" || isBusy || !canDelete) return;
    setServerError(null);
    setIsBusy(true);
    try {
      await deleteEvent({ eventId: target.event.id });
      onDeleted(target.event);
    } catch (error) {
      setConfirmingDelete(false);
      handleApiError(error, "Could not delete the event. Try again.");
    } finally {
      setIsBusy(false);
    }
  }

  function requestClose() {
    if (!isBusy) onClose();
  }

  const descriptionHint = `${values.description.length}/1,000 characters.`;
  const distanceUnit = distanceUnitLabel(unitSystem);
  let repeatHint: string | undefined;
  if (!isEdit && values.repeat !== "none") {
    const base = buildEventWriteInput(values, unitSystem);
    if (base.ok) {
      const repeated = buildRepeatedEventInputs(
        base.input,
        values.repeat,
        values.repeatUntil,
      );
      if (repeated.ok) {
        repeatHint = `Creates ${repeated.inputs.length} event${
          repeated.inputs.length === 1 ? "" : "s"
        }. Each copy can be edited or deleted on its own.`;
      } else if (repeated.errors.repeatUntil) {
        repeatHint = repeated.errors.repeatUntil;
      }
    }
  }

  return (
    <>
    <dialog
      ref={dialogRef}
      className="sheet-dialog"
      aria-labelledby={`${formId}-title`}
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <div className="pointer-events-none flex h-full w-full items-end justify-center sm:items-center sm:p-6">
        <div className="sheet-panel pointer-events-auto flex max-h-[92dvh] w-full max-w-[600px] flex-col overflow-hidden rounded-t-2xl bg-surface text-on-surface shadow-panel sm:max-h-[88dvh] sm:rounded-2xl">
          <div className="flex items-start justify-between gap-4 border-b border-outline px-5 pb-4 pt-5 sm:px-6">
            <div className="min-w-0">
              <h2
                id={`${formId}-title`}
                className="display-title text-[clamp(1.35rem,4.5vw,1.6rem)] text-on-surface"
              >
                {isEdit ? "Edit event" : "New event"}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                {isEdit
                  ? "Change the details or remove this event."
                  : "Add a session, race, note, or rest day."}
              </p>
            </div>
            <button
              type="button"
              onClick={requestClose}
              disabled={isBusy}
              aria-label="Close event editor"
              className="grid size-10 shrink-0 place-items-center rounded-xl border border-outline-strong bg-surface text-muted transition-colors hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
            >
              <X aria-hidden="true" className="size-5" />
            </button>
          </div>

          <form
            ref={formRef}
            onSubmit={handleSubmit}
            noValidate
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6 sm:py-6">
              {serverError ? (
                <div
                  role="alert"
                  className="mb-5 rounded-xl border border-error/35 bg-error-container/60 px-4 py-3 text-sm text-on-error-container"
                >
                  {serverError}
                </div>
              ) : null}

              {!isEdit ? (
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-outline bg-surface-muted/45 px-4 py-3.5">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-on-surface">
                      Saved workout
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted">
                      Load a saved workout to fill this event.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLibraryOpen(true)}
                    disabled={isBusy}
                    className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-outline-strong bg-surface px-3.5 text-sm font-medium text-on-surface transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
                  >
                    <Library aria-hidden="true" className="size-4" strokeWidth={1.8} />
                    Get from library
                  </button>
                </div>
              ) : null}

              {!isEdit && libraryMessage ? (
                <p
                  role="status"
                  className="mb-5 rounded-xl border border-secondary/30 bg-secondary-container/40 px-4 py-2.5 text-xs font-medium text-on-surface"
                >
                  {libraryMessage}
                </p>
              ) : null}

              <div className="space-y-6">
                <FormSection title="Details">
                <Field
                  label="Type"
                  htmlFor={`${formId}-category`}
                  error={errors.category}
                  errorId={errorId("category")}
                >
                  <select
                    id={`${formId}-category`}
                    name="category"
                    value={values.category}
                    onChange={(event) =>
                      handleCategoryChange(
                        event.target.value as EventFormValues["category"],
                      )
                    }
                    disabled={isBusy}
                    aria-invalid={errors.category ? true : undefined}
                    className={fieldClass(Boolean(errors.category))}
                  >
                    {EVENT_CATEGORY_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </Field>

                {showsSport ? (
                  <Field
                    label="Sport / activity"
                    htmlFor={`${formId}-type`}
                    error={errors.type}
                    errorId={errorId("type")}
                  >
                    <select
                      id={`${formId}-type`}
                      name="type"
                      value={values.type}
                      onChange={(event) => setField("type", event.target.value)}
                      disabled={isBusy}
                      aria-invalid={errors.type ? true : undefined}
                      className={fieldClass(Boolean(errors.type))}
                    >
                      {sportOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                ) : null}

                <Field
                  label="Name"
                  htmlFor={`${formId}-name`}
                  error={errors.name}
                  errorId={errorId("name")}
                  className="sm:col-span-2"
                >
                  <input
                    ref={nameInputRef}
                    id={`${formId}-name`}
                    name="name"
                    type="text"
                    value={values.name}
                    onChange={(event) => setField("name", event.target.value)}
                    maxLength={160}
                    disabled={isBusy}
                    required
                    autoComplete="off"
                    placeholder={
                      isNote
                        ? "e.g. Travel week"
                        : values.category === "HOLIDAY"
                          ? "e.g. Family holiday"
                          : values.category === "SICK"
                            ? "e.g. Flu"
                            : values.category === "INJURED"
                              ? "e.g. Shin pain"
                              : values.category === "TARGET"
                                ? "e.g. Sub-3:30 marathon"
                                : values.category === "PLAN"
                                  ? "e.g. Base phase"
                                  : values.category.startsWith("RACE_")
                                    ? "e.g. Autumn half marathon"
                                    : "e.g. Easy run"
                    }
                    aria-invalid={errors.name ? true : undefined}
                    aria-describedby={describedBy("name")}
                    className={fieldClass(Boolean(errors.name))}
                  />
                </Field>
                </FormSection>

                <FormSection title="Schedule">
                <Field
                  label="Date"
                  htmlFor={`${formId}-startDate`}
                  error={errors.startDate}
                  errorId={errorId("startDate")}
                >
                  <input
                    id={`${formId}-startDate`}
                    name="startDate"
                    type="date"
                    value={values.startDate}
                    min={MIN_DATE_KEY}
                    max={MAX_DATE_KEY}
                    onChange={(event) =>
                      setField("startDate", event.target.value)
                    }
                    disabled={isBusy}
                    required
                    aria-invalid={errors.startDate ? true : undefined}
                    aria-describedby={describedBy("startDate")}
                    className={cn(fieldClass(Boolean(errors.startDate)), "tnum")}
                  />
                </Field>

                {!values.allDay ? (
                  <Field
                    label="Start time"
                    htmlFor={`${formId}-startTime`}
                    error={errors.startTime}
                    errorId={errorId("startTime")}
                  >
                    <input
                      id={`${formId}-startTime`}
                      name="startTime"
                      type="time"
                      value={values.startTime}
                      onChange={(event) =>
                        setField("startTime", event.target.value)
                      }
                      disabled={isBusy}
                      required
                      aria-invalid={errors.startTime ? true : undefined}
                      aria-describedby={describedBy("startTime")}
                      className={cn(
                        fieldClass(Boolean(errors.startTime)),
                        "tnum",
                      )}
                    />
                  </Field>
                ) : null}

                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-outline bg-surface-muted/60 px-3.5 py-3 text-sm sm:col-span-2">
                  <input
                    type="checkbox"
                    name="allDay"
                    checked={values.allDay}
                    onChange={(event) => {
                      setField("allDay", event.target.checked);
                      clearError("startTime");
                    }}
                    disabled={isBusy}
                    className="mt-0.5 size-4 accent-[var(--primary)]"
                  />
                  <span>
                    <span className="block font-semibold text-on-surface">
                      All day
                    </span>
                    <span className="mt-0.5 block text-xs text-muted">
                      No start time. Midnight events from intervals.icu show as
                      all day.
                    </span>
                  </span>
                </label>

                {!isEdit ? (
                  <>
                    <Field
                      label="Repeat"
                      htmlFor={`${formId}-repeat`}
                      error={errors.repeat}
                      errorId={errorId("repeat")}
                    >
                      <select
                        id={`${formId}-repeat`}
                        name="repeat"
                        value={values.repeat}
                        onChange={(event) =>
                          handleRepeatChange(
                            event.target.value as EventRepeatFrequency,
                          )
                        }
                        disabled={isBusy}
                        className={fieldClass(Boolean(errors.repeat))}
                      >
                        {EVENT_REPEAT_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </Field>

                    {values.repeat !== "none" ? (
                      <Field
                        label="Repeat until"
                        htmlFor={`${formId}-repeatUntil`}
                        error={errors.repeatUntil}
                        errorId={errorId("repeatUntil")}
                        hint={repeatHint}
                      >
                        <input
                          id={`${formId}-repeatUntil`}
                          name="repeatUntil"
                          type="date"
                          value={values.repeatUntil}
                          min={
                            values.startDate && isValidDateKey(values.startDate)
                              ? values.startDate
                              : MIN_DATE_KEY
                          }
                          max={MAX_DATE_KEY}
                          onChange={(event) =>
                            setField("repeatUntil", event.target.value)
                          }
                          disabled={isBusy}
                          required
                          aria-invalid={errors.repeatUntil ? true : undefined}
                          aria-describedby={describedBy(
                            "repeatUntil",
                            repeatHint,
                          )}
                          className={cn(
                            fieldClass(Boolean(errors.repeatUntil)),
                            "tnum",
                          )}
                        />
                      </Field>
                    ) : (
                      <div className="hidden sm:block" aria-hidden="true" />
                    )}
                  </>
                ) : null}

                {showsEndDate ? (
                  <Field
                    label="End date"
                    htmlFor={`${formId}-endDate`}
                    error={errors.endDate}
                    errorId={errorId("endDate")}
                    hint="Leave empty for a single day. The last day is included."
                    optional
                    className="sm:col-span-2"
                  >
                    <input
                      id={`${formId}-endDate`}
                      name="endDate"
                      type="date"
                      value={values.endDate}
                      min={
                        values.startDate && isValidDateKey(values.startDate)
                          ? values.startDate
                          : MIN_DATE_KEY
                      }
                      max={endMax}
                      onChange={(event) =>
                        setField("endDate", event.target.value)
                      }
                      disabled={isBusy}
                      aria-invalid={errors.endDate ? true : undefined}
                      aria-describedby={describedBy(
                        "endDate",
                        "Leave empty for a single day. The last day is included.",
                      )}
                      className={cn(fieldClass(Boolean(errors.endDate)), "tnum")}
                    />
                  </Field>
                ) : null}
                </FormSection>

                {showsTargets ? (
                  <FormSection title="Targets" columns={3}>
                    <Field
                      label="Duration"
                      htmlFor={`${formId}-durationMinutes`}
                      error={errors.durationMinutes}
                      errorId={errorId("durationMinutes")}
                      optional
                    >
                      <div className="relative">
                        <input
                          id={`${formId}-durationMinutes`}
                          name="durationMinutes"
                          type="number"
                          inputMode="decimal"
                          min="1"
                          max="10080"
                          step="any"
                          value={values.durationMinutes}
                          onChange={(event) =>
                            setField("durationMinutes", event.target.value)
                          }
                          disabled={isBusy}
                          placeholder="60"
                          aria-invalid={
                            errors.durationMinutes ? true : undefined
                          }
                          aria-describedby={describedBy("durationMinutes")}
                          className={cn(
                            fieldClass(Boolean(errors.durationMinutes)),
                            "tnum pr-12",
                          )}
                        />
                        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-muted">
                          min
                        </span>
                      </div>
                    </Field>

                    <Field
                      label={`Distance (${distanceUnit})`}
                      htmlFor={`${formId}-distance`}
                      error={errors.distance}
                      errorId={errorId("distance")}
                      optional
                    >
                      <div className="relative">
                        <input
                          id={`${formId}-distance`}
                          name="distance"
                          type="number"
                          inputMode="decimal"
                          min="0"
                          step="any"
                          value={values.distance}
                          onChange={(event) =>
                            setField("distance", event.target.value)
                          }
                          disabled={isBusy}
                          placeholder={distanceUnit === "mi" ? "6.2" : "10"}
                          aria-invalid={errors.distance ? true : undefined}
                          aria-describedby={describedBy("distance")}
                          className={cn(
                            fieldClass(Boolean(errors.distance)),
                            "tnum pr-10",
                          )}
                        />
                        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-muted">
                          {distanceUnit}
                        </span>
                      </div>
                    </Field>

                    <Field
                      label="Planned load"
                      htmlFor={`${formId}-load`}
                      error={errors.load}
                      errorId={errorId("load")}
                      optional
                    >
                      <input
                        id={`${formId}-load`}
                        name="load"
                        type="number"
                        inputMode="numeric"
                        min="1"
                        max="10000"
                        step="1"
                        value={values.load}
                        onChange={(event) =>
                          setField("load", event.target.value)
                        }
                        disabled={isBusy}
                        placeholder="80"
                        aria-invalid={errors.load ? true : undefined}
                        aria-describedby={describedBy("load")}
                        className={cn(
                          fieldClass(Boolean(errors.load)),
                          "tnum",
                        )}
                      />
                    </Field>
                  </FormSection>
                ) : null}

                <FormSection title="Notes">
                <Field
                  label="Description"
                  htmlFor={`${formId}-description`}
                  error={errors.description}
                  errorId={errorId("description")}
                  hint={descriptionHint}
                  optional
                  className="sm:col-span-2"
                >
                  <textarea
                    id={`${formId}-description`}
                    name="description"
                    rows={3}
                    value={values.description}
                    onChange={(event) =>
                      setField("description", event.target.value)
                    }
                    maxLength={1000}
                    disabled={isBusy}
                    placeholder="Session notes, cues, or reminders."
                    aria-invalid={errors.description ? true : undefined}
                    aria-describedby={describedBy(
                      "description",
                      descriptionHint,
                    )}
                    className={cn(
                      "min-h-24 w-full resize-y rounded-xl border bg-surface px-3 py-2.5 text-sm leading-relaxed text-on-surface outline-none transition-colors placeholder:text-muted/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60",
                      errors.description ? "border-error" : "border-outline",
                    )}
                  />
                </Field>
                </FormSection>

                {!isEdit ? (
                  <section
                    aria-labelledby={`${formId}-sync`}
                    className="space-y-3"
                  >
                    <h3
                      id={`${formId}-sync`}
                      className="text-[0.72rem] font-medium text-muted"
                    >
                      Sync to
                    </h3>
                    <ul className="divide-y divide-outline overflow-hidden rounded-xl border border-outline bg-surface-muted/35">
                      <SyncTargetRow
                        icon={CalendarCheck}
                        label="Google Calendar"
                        connected={syncTargets.googleCalendar}
                        checked={syncEnabled.googleCalendar}
                        onToggle={(next) =>
                          setSyncEnabled((previous) => ({
                            ...previous,
                            googleCalendar: next,
                          }))
                        }
                        detail="Planned workouts and races copy to your Google Calendar after you save."
                        missingDetail="Connect Google Calendar in Settings to copy planned workouts and races."
                      />
                      <SyncTargetRow
                        icon={Activity}
                        label="intervals.icu calendar"
                        connected={syncTargets.intervals}
                        checked={syncEnabled.intervals}
                        onToggle={(next) =>
                          setSyncEnabled((previous) => ({
                            ...previous,
                            intervals: next,
                          }))
                        }
                        detail="New events save to your intervals.icu calendar."
                        missingDetail="New events stay in your zone2 calendar."
                      />
                    </ul>
                  </section>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 border-t border-outline bg-surface px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 sm:px-6">
              {canDelete ? (
                confirmingDelete ? (
                  <div
                    role="group"
                    aria-label="Confirm delete"
                    className="flex flex-wrap items-center gap-2 rounded-xl border border-error/40 bg-error-container/50 px-3 py-2 text-xs text-on-error-container"
                  >
                    <span className="font-medium">Delete this event?</span>
                    <button
                      type="button"
                      autoFocus
                      onClick={() => setConfirmingDelete(false)}
                      disabled={isBusy}
                      className="h-8 rounded-lg border border-outline-strong bg-surface px-3 text-xs font-medium text-on-surface transition-colors hover:bg-surface-muted disabled:opacity-50"
                    >
                      Keep
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete()}
                      disabled={isBusy}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full bg-error px-3 text-xs font-semibold text-surface transition-opacity hover:opacity-90 disabled:opacity-50"
                    >
                      {isBusy ? (
                        <LoaderCircle
                          aria-hidden="true"
                          className="size-3.5 animate-spin"
                        />
                      ) : null}
                      Delete
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(true)}
                    disabled={isBusy}
                    className="inline-flex h-10 items-center gap-1.5 rounded-full border border-error/50 px-4 text-sm font-semibold text-error transition-colors hover:bg-error-container/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                    Delete
                  </button>
                )
              ) : null}

              <div className="ml-auto flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={requestClose}
                  disabled={isBusy}
                  className="inline-flex h-10 items-center justify-center rounded-xl border border-outline-strong bg-surface px-4 text-sm font-medium text-on-surface transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isBusy}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-on-surface px-5 text-sm font-semibold text-surface transition-colors hover:bg-on-surface/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
                >
                  {isBusy ? (
                    <LoaderCircle
                      aria-hidden="true"
                      className="size-4 animate-spin"
                    />
                  ) : null}
                  {isEdit ? "Save changes" : "Add event"}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </dialog>
    <EventLibraryPicker
      open={libraryOpen}
      unitSystem={unitSystem}
      onClose={() => setLibraryOpen(false)}
      onSelect={handleLibrarySelect}
    />
    </>
  );
}
