"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { LoaderCircle, Upload, X } from "lucide-react";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { useAutomationRules } from "@/hooks/use-automation";
import { useImportedCalendar } from "@/hooks/use-imported-calendar";
import { useUnitSystem } from "@/hooks/use-unit-system";
import { ApiClientError, apiJson } from "@/lib/api-client";
import {
  ACTIVITY_FILE_ACCEPT,
  ACTIVITY_UPLOAD_MAX_LABEL,
  buildManualActivityInput,
  defaultManualActivityForm,
  MANUAL_ACTIVITY_SPORT_OPTIONS,
  stravaUploadTypeForFile,
  validateActivityUploadFile,
  type ManualActivityFormErrors,
  type ManualActivityFormField,
  type ManualActivityFormValues,
} from "@/lib/activity-upload";
import {
  buildImportedCalendar,
  CalendarImportError,
  MAX_IMPORT_BYTES,
} from "@/lib/calendar-import";
import {
  dateKeyFromLocalDate,
  isValidDateKey,
  MAX_DATE_KEY,
  MIN_DATE_KEY,
} from "@/lib/date-keys";
import { distanceUnitLabel } from "@/lib/units";
import { cn } from "@/lib/utils";

type UploadMode = "file" | "manual" | "calendar";

const MODE_OPTIONS: readonly { value: UploadMode; label: string }[] = [
  { value: "file", label: "Upload file" },
  { value: "manual", label: "Manual entry" },
  { value: "calendar", label: "Upload calendar" },
];

const FIELD_TO_ERROR: Record<string, ManualActivityFormField> = {
  name: "name",
  type: "type",
  date: "date",
  time: "time",
  durationMinutes: "durationMinutes",
  distance: "distance",
  load: "load",
  description: "description",
};

function fieldClass(hasError: boolean): string {
  return cn(
    "h-11 w-full rounded-xl border bg-surface px-3 text-sm text-on-surface outline-none transition-colors placeholder:text-muted/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60",
    hasError ? "border-error" : "border-outline",
  );
}

function Field({
  label,
  htmlFor,
  error,
  hint,
  optional = false,
  className,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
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
        <p className="mt-1.5 text-xs font-medium text-error">{error}</p>
      ) : hint ? (
        <p className="mt-1.5 text-[0.68rem] leading-relaxed text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

type UploadTarget = "strava" | "intervals";

type UploadResult = {
  ok: true;
  uploadedTo: UploadTarget[];
  stravaActivityId?: string | null;
  intervalsActivityId?: string | null;
  automation?: { ran: boolean; updated: number };
  warnings?: string[];
};

function targetsLabel(targets: readonly UploadTarget[]): string {
  return targets.length > 1
    ? "Strava and intervals.icu"
    : targets[0] === "strava"
      ? "Strava"
      : "intervals.icu";
}

function uploadMessage(base: string, data: UploadResult): string {
  const parts: string[] = [base];
  const updated = data.automation?.updated ?? 0;
  if (updated > 0) {
    parts.push(
      `Automation updated ${updated} ${
        updated === 1 ? "activity" : "activities"
      }.`,
    );
  }
  for (const warning of data.warnings ?? []) parts.push(warning);
  return parts.join(" ");
}

async function postActivityFile(formData: FormData): Promise<UploadResult> {
  let response: Response;
  try {
    response = await fetch("/api/activities", {
      method: "POST",
      body: formData,
      credentials: "same-origin",
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
  } catch {
    throw new ApiClientError(
      0,
      "network",
      "Could not reach the server. Check your connection and try again.",
    );
  }
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  if (!response.ok) {
    const error = (
      body as { error?: { code?: unknown; message?: unknown; field?: unknown } } | null
    )?.error;
    throw new ApiClientError(
      response.status,
      typeof error?.code === "string" ? error.code : "unknown",
      typeof error?.message === "string"
        ? error.message
        : "The upload failed. Try again.",
      typeof error?.field === "string" ? error.field : undefined,
    );
  }
  return body as UploadResult;
}

/**
 * Add an activity from the calendar: upload a FIT, TCX, GPX, or ZIP file, or
 * enter a manual session. Both paths save to intervals.icu through the app
 * proxy so the API key stays on the server. A third mode imports an .ics
 * calendar file from the device and saves its dates on this device.
 */
export function ActivityUploadDialog({
  defaultDate,
  stravaConnected = false,
  intervalsConnected = true,
  onClose,
  onDone,
}: {
  defaultDate: string;
  stravaConnected?: boolean;
  intervalsConnected?: boolean;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const formId = useId();
  const unitSystem = useUnitSystem();
  const { rules } = useAutomationRules();
  const { saveCalendar } = useImportedCalendar();
  const initialDate =
    defaultDate && isValidDateKey(defaultDate)
      ? defaultDate
      : dateKeyFromLocalDate(new Date());

  const [mode, setMode] = useState<UploadMode>("file");
  const [isBusy, setIsBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  // Defaults: intervals.icu (the old behavior), or Strava when it is the only
  // connected account. The Strava check box is always opt-in.
  const [targetStrava, setTargetStrava] = useState(
    stravaConnected && !intervalsConnected,
  );
  const [targetIntervals, setTargetIntervals] = useState(intervalsConnected);

  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | undefined>();
  const [uploadName, setUploadName] = useState("");
  const [uploadNameError, setUploadNameError] = useState<string | undefined>();
  const [uploadDescription, setUploadDescription] = useState("");
  const [uploadDescriptionError, setUploadDescriptionError] = useState<
    string | undefined
  >();

  const [calendarFile, setCalendarFile] = useState<File | null>(null);
  const [calendarFileError, setCalendarFileError] = useState<
    string | undefined
  >();

  const [values, setValues] = useState<ManualActivityFormValues>(() =>
    defaultManualActivityForm(initialDate),
  );
  const [errors, setErrors] = useState<ManualActivityFormErrors>({});

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    const previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    fileInputRef.current?.focus();
    return () => {
      if (dialog.open) dialog.close();
      document.documentElement.style.overflow = previousOverflow;
    };
  }, []);

  function clearErrors() {
    setServerError(null);
    setFileError(undefined);
    setUploadNameError(undefined);
    setUploadDescriptionError(undefined);
    setCalendarFileError(undefined);
    setErrors({});
  }

  function switchMode(next: UploadMode) {
    if (isBusy || next === mode) return;
    setMode(next);
    clearErrors();
  }

  function setField<K extends keyof ManualActivityFormValues>(
    field: K,
    value: ManualActivityFormValues[K],
  ) {
    setValues((previous) => ({ ...previous, [field]: value }));
    setServerError(null);
    setErrors((previous) => {
      if (!(field in previous)) return previous;
      const next = { ...previous };
      delete next[field as ManualActivityFormField];
      return next;
    });
  }

  function requestClose() {
    if (!isBusy) onClose();
  }

  function handleApiError(error: unknown, fallback: string, modeAtSubmit: UploadMode) {
    if (error instanceof ApiClientError) {
      if (modeAtSubmit === "file" && error.field) {
        if (error.field === "file") {
          setFileError(error.message);
          return;
        }
        if (error.field === "name") {
          setUploadNameError(error.message);
          return;
        }
        if (error.field === "description") {
          setUploadDescriptionError(error.message);
          return;
        }
      }
      if (modeAtSubmit === "manual" && error.field) {
        const mapped = FIELD_TO_ERROR[error.field];
        if (mapped) {
          setErrors({ [mapped]: error.message });
          return;
        }
      }
      setServerError(error.message);
      return;
    }
    setServerError(fallback);
  }

  async function handleFileSubmit() {
    clearErrors();
    const fileProblem = validateActivityUploadFile(
      file ? { name: file.name, size: file.size } : null,
    );
    if (fileProblem) {
      setFileError(fileProblem);
      fileInputRef.current?.focus();
      return;
    }
    if (!file) return;
    if (uploadName.trim().length > 160) {
      setUploadNameError("Keep the name to 160 characters or fewer.");
      return;
    }
    if (uploadDescription.trim().length > 1000) {
      setUploadDescriptionError("Keep the description to 1,000 characters or fewer.");
      return;
    }

    const targets: UploadTarget[] = [
      ...(stravaConnected && targetStrava ? (["strava"] as const) : []),
      ...(intervalsConnected && targetIntervals
        ? (["intervals"] as const)
        : []),
    ];
    if (targets.length === 0) {
      setServerError("Choose at least one place to upload this activity.");
      return;
    }
    if (targets.includes("strava") && !stravaUploadTypeForFile(file.name)) {
      setFileError(
        "Strava accepts FIT, TCX, or GPX files. Unzip the file, or clear the Upload to Strava check box.",
      );
      fileInputRef.current?.focus();
      return;
    }

    const formData = new FormData();
    formData.append("file", file, file.name);
    if (uploadName.trim().length > 0) formData.append("name", uploadName.trim());
    if (uploadDescription.trim().length > 0) {
      formData.append("description", uploadDescription.trim());
    }
    formData.append("targets", targets.join(","));
    formData.append("units", unitSystem);
    if (rules.length > 0) formData.append("rules", JSON.stringify(rules));

    setIsBusy(true);
    try {
      const data = await postActivityFile(formData);
      onDone(
        uploadMessage(
          `Uploaded "${uploadName.trim() || file.name}" to ${targetsLabel(targets)}.`,
          data,
        ),
      );
    } catch (error) {
      handleApiError(error, "Could not upload the activity file. Try again.", "file");
    } finally {
      setIsBusy(false);
    }
  }

  async function handleManualSubmit() {
    clearErrors();
    const result = buildManualActivityInput(values, unitSystem);
    if (!result.ok) {
      setErrors(result.errors);
      const first = (
        [
          "name",
          "type",
          "date",
          "time",
          "durationMinutes",
          "distance",
          "load",
          "description",
        ] as const
      ).find((field) => result.errors[field]);
      if (first) {
        window.requestAnimationFrame(() => {
          const element = dialogRef.current?.querySelector<HTMLElement>(
            `[name="${first}"]`,
          );
          element?.focus();
        });
      }
      return;
    }

    const targets: UploadTarget[] = [
      ...(stravaConnected && targetStrava ? (["strava"] as const) : []),
      ...(intervalsConnected && targetIntervals
        ? (["intervals"] as const)
        : []),
    ];
    if (targets.length === 0) {
      setServerError("Choose at least one place to upload this activity.");
      return;
    }
    if (targets.includes("strava") && values.durationMinutes.trim().length === 0) {
      setErrors({
        durationMinutes: "Add a duration to upload a manual session to Strava.",
      });
      window.requestAnimationFrame(() => {
        dialogRef.current
          ?.querySelector<HTMLElement>('[name="durationMinutes"]')
          ?.focus();
      });
      return;
    }

    setIsBusy(true);
    try {
      const data = await apiJson<UploadResult>("/api/activities", {
        method: "POST",
        body: JSON.stringify({
          kind: "manual",
          activity: result.input,
          targets,
          rules,
          units: unitSystem,
          timezoneOffsetMinutes: new Date().getTimezoneOffset(),
        }),
      });
      onDone(
        uploadMessage(
          `Added "${result.input.name}" to ${targetsLabel(targets)}.`,
          data,
        ),
      );
    } catch (error) {
      handleApiError(error, "Could not add the activity. Try again.", "manual");
    } finally {
      setIsBusy(false);
    }
  }

  async function handleCalendarSubmit() {
    clearErrors();
    if (!calendarFile) {
      setCalendarFileError("Choose an .ics calendar file from your device.");
      return;
    }
    if (calendarFile.size > MAX_IMPORT_BYTES) {
      setCalendarFileError(
        "This file is larger than 1 MB. Choose a smaller .ics calendar file.",
      );
      return;
    }
    setIsBusy(true);
    try {
      const text = await calendarFile.text();
      const next = buildImportedCalendar(calendarFile.name, text);
      const saved = saveCalendar(next);
      if (!saved.ok) {
        setCalendarFileError(saved.error);
        return;
      }
      onDone(
        `Imported ${next.events.length} ${
          next.events.length === 1 ? "date" : "dates"
        } from ${next.fileName}.`,
      );
    } catch (error) {
      setCalendarFileError(
        error instanceof CalendarImportError
          ? error.message
          : "Could not read this file. Choose an .ics calendar file.",
      );
    } finally {
      setIsBusy(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isBusy) return;
    if (mode === "file") await handleFileSubmit();
    else if (mode === "calendar") await handleCalendarSubmit();
    else await handleManualSubmit();
  }

  const distanceUnit = distanceUnitLabel(unitSystem);
  const fileSummary = file
    ? `${file.name} · ${(file.size / 1024).toFixed(file.size < 10240 ? 1 : 0)} KB`
    : null;
  const calendarFileSummary = calendarFile
    ? `${calendarFile.name} · ${(calendarFile.size / 1024).toFixed(calendarFile.size < 10240 ? 1 : 0)} KB`
    : null;

  return (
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
        <div className="sheet-panel pointer-events-auto flex max-h-[92dvh] w-full max-w-[620px] flex-col overflow-hidden rounded-xl border border-outline bg-surface text-on-surface shadow-panel sm:max-h-[88dvh] sm:rounded-xl">
          <div className="flex items-start justify-between gap-4 border-b border-outline px-5 pb-4 pt-5 sm:px-6">
            <div className="min-w-0">
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-muted">
                Calendar
              </p>
              <h2
                id={`${formId}-title`}
                className="display-title mt-0.5 text-[clamp(1.4rem,5vw,1.75rem)] text-on-surface"
              >
                                  {mode === "calendar" ? "Upload calendar" : "Add activity"}
                </h2>
            </div>
            <button
              type="button"
              onClick={requestClose}
              disabled={isBusy}
              aria-label="Close activity upload"
              className="grid size-10 shrink-0 place-items-center rounded-xl border border-outline-strong bg-surface text-muted transition-colors hover:bg-surface-muted hover:text-on-surface disabled:opacity-50"
            >
              <X aria-hidden="true" className="size-5" />
            </button>
          </div>

          <div className="border-b border-outline px-5 py-3 sm:px-6">
            <SegmentedControl
              name="activityUploadMode"
              value={mode}
              options={MODE_OPTIONS}
              onChange={switchMode}
            />
          </div>

          <form
            onSubmit={handleSubmit}
            noValidate
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
              {serverError ? (
                <div
                  role="alert"
                  className="mb-4 rounded-xl border border-error/35 bg-error-container/60 px-3.5 py-3 text-sm text-on-error-container"
                >
                  {serverError}
                </div>
              ) : null}

              {mode === "file" ? (
                <div className="grid gap-4">
                  <Field
                    label="Activity file"
                    htmlFor={`${formId}-file`}
                    error={fileError}
                    hint={`FIT, TCX, GPX, or ZIP. Up to ${ACTIVITY_UPLOAD_MAX_LABEL}.`}
                  >
                    <input
                      ref={fileInputRef}
                      id={`${formId}-file`}
                      name="file"
                      type="file"
                      accept={ACTIVITY_FILE_ACCEPT}
                      disabled={isBusy}
                      onChange={(event) => {
                        const next = event.target.files?.[0] ?? null;
                        setFile(next);
                        setFileError(undefined);
                        setServerError(null);
                      }}
                      aria-invalid={fileError ? true : undefined}
                      className="block w-full cursor-pointer rounded-xl border border-outline bg-surface text-sm text-on-surface file:mr-3 file:cursor-pointer file:rounded-l-xl file:border-0 file:bg-surface-muted file:px-4 file:py-3 file:text-sm file:font-medium file:text-on-surface hover:file:bg-surface-strong disabled:opacity-60"
                    />
                    {fileSummary ? (
                      <p className="mt-2 flex items-center gap-1.5 text-xs text-muted">
                        <Upload aria-hidden="true" className="size-3.5 shrink-0" />
                        <span className="min-w-0 truncate">{fileSummary}</span>
                      </p>
                    ) : null}
                  </Field>

                  <Field
                    label="Name"
                    htmlFor={`${formId}-uploadName`}
                    error={uploadNameError}
                    hint="Leave empty to use the name inside the file."
                    optional
                  >
                    <input
                      id={`${formId}-uploadName`}
                      name="name"
                      type="text"
                      value={uploadName}
                      onChange={(event) => {
                        setUploadName(event.target.value);
                        setUploadNameError(undefined);
                        setServerError(null);
                      }}
                      maxLength={160}
                      disabled={isBusy}
                      autoComplete="off"
                      placeholder="e.g. Morning ride"
                      aria-invalid={uploadNameError ? true : undefined}
                      className={fieldClass(Boolean(uploadNameError))}
                    />
                  </Field>

                  <Field
                    label="Description"
                    htmlFor={`${formId}-uploadDescription`}
                    error={uploadDescriptionError}
                    optional
                  >
                    <textarea
                      id={`${formId}-uploadDescription`}
                      name="description"
                      rows={2}
                      value={uploadDescription}
                      onChange={(event) => {
                        setUploadDescription(event.target.value);
                        setUploadDescriptionError(undefined);
                        setServerError(null);
                      }}
                      maxLength={1000}
                      disabled={isBusy}
                      placeholder="Session notes."
                      aria-invalid={uploadDescriptionError ? true : undefined}
                      className={cn(
                        "min-h-20 w-full resize-y rounded-xl border bg-surface px-3 py-2.5 text-sm leading-relaxed text-on-surface outline-none transition-colors placeholder:text-muted/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60",
                        uploadDescriptionError ? "border-error" : "border-outline",
                      )}
                    />
                  </Field>
                </div>
              ) : mode === "calendar" ? (
                <div className="grid gap-4">
                  <Field
                    label="Calendar file"
                    htmlFor={`${formId}-calendar`}
                    error={calendarFileError}
                    hint="ICS calendar file, up to 1 MB. Its dates show on your calendar and stay on this device. This replaces any calendar you imported before."
                  >
                    <input
                      id={`${formId}-calendar`}
                      name="calendar"
                      type="file"
                      accept=".ics,text/calendar"
                      disabled={isBusy}
                      onChange={(event) => {
                        setCalendarFile(event.target.files?.[0] ?? null);
                        setCalendarFileError(undefined);
                        setServerError(null);
                      }}
                      aria-invalid={calendarFileError ? true : undefined}
                      className="block w-full cursor-pointer rounded-xl border border-outline bg-surface text-sm text-on-surface file:mr-3 file:cursor-pointer file:rounded-l-xl file:border-0 file:bg-surface-muted file:px-4 file:py-3 file:text-sm file:font-medium file:text-on-surface hover:file:bg-surface-strong disabled:opacity-60"
                    />
                    {calendarFileSummary ? (
                      <p className="mt-2 flex items-center gap-1.5 text-xs text-muted">
                        <Upload
                          aria-hidden="true"
                          className="size-3.5 shrink-0"
                        />
                        <span className="min-w-0 truncate">
                          {calendarFileSummary}
                        </span>
                      </p>
                    ) : null}
                  </Field>
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field
                    label="Sport"
                    htmlFor={`${formId}-type`}
                    error={errors.type}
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
                      {MANUAL_ACTIVITY_SPORT_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </Field>

                  <Field
                    label="Name"
                    htmlFor={`${formId}-name`}
                    error={errors.name}
                  >
                    <input
                      id={`${formId}-name`}
                      name="name"
                      type="text"
                      value={values.name}
                      onChange={(event) => setField("name", event.target.value)}
                      maxLength={160}
                      disabled={isBusy}
                      required
                      autoComplete="off"
                      placeholder="e.g. Easy run"
                      aria-invalid={errors.name ? true : undefined}
                      className={fieldClass(Boolean(errors.name))}
                    />
                  </Field>

                  <Field
                    label="Date"
                    htmlFor={`${formId}-date`}
                    error={errors.date}
                  >
                    <input
                      id={`${formId}-date`}
                      name="date"
                      type="date"
                      value={values.date}
                      min={MIN_DATE_KEY}
                      max={MAX_DATE_KEY}
                      onChange={(event) => setField("date", event.target.value)}
                      disabled={isBusy}
                      required
                      aria-invalid={errors.date ? true : undefined}
                      className={cn(fieldClass(Boolean(errors.date)), "tnum")}
                    />
                  </Field>

                  <Field
                    label="Start time"
                    htmlFor={`${formId}-time`}
                    error={errors.time}
                  >
                    <input
                      id={`${formId}-time`}
                      name="time"
                      type="time"
                      value={values.time}
                      onChange={(event) => setField("time", event.target.value)}
                      disabled={isBusy}
                      required
                      aria-invalid={errors.time ? true : undefined}
                      className={cn(fieldClass(Boolean(errors.time)), "tnum")}
                    />
                  </Field>

                  <Field
                    label="Duration"
                    htmlFor={`${formId}-durationMinutes`}
                    error={errors.durationMinutes}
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
                        aria-invalid={errors.durationMinutes ? true : undefined}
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
                    label="Training load"
                    htmlFor={`${formId}-load`}
                    error={errors.load}
                    optional
                    className="sm:col-span-2"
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
                      onChange={(event) => setField("load", event.target.value)}
                      disabled={isBusy}
                      placeholder="50"
                      aria-invalid={errors.load ? true : undefined}
                      className={cn(fieldClass(Boolean(errors.load)), "tnum")}
                    />
                  </Field>

                  <Field
                    label="Description"
                    htmlFor={`${formId}-description`}
                    error={errors.description}
                    optional
                    className="sm:col-span-2"
                  >
                    <textarea
                      id={`${formId}-description`}
                      name="description"
                      rows={2}
                      value={values.description}
                      onChange={(event) =>
                        setField("description", event.target.value)
                      }
                      maxLength={1000}
                      disabled={isBusy}
                      placeholder="Session notes."
                      aria-invalid={errors.description ? true : undefined}
                      className={cn(
                        "min-h-20 w-full resize-y rounded-xl border bg-surface px-3 py-2.5 text-sm leading-relaxed text-on-surface outline-none transition-colors placeholder:text-muted/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60",
                        errors.description ? "border-error" : "border-outline",
                      )}
                    />
                  </Field>
                </div>
              )}

              {mode !== "calendar" ? (
                <fieldset className="mt-5 rounded-xl border border-outline px-3.5 py-3">
                  <legend className="px-1 text-xs font-semibold text-on-surface">
                    Upload to
                  </legend>
                  {stravaConnected || intervalsConnected ? (
                    <div className="grid gap-2.5">
                      {stravaConnected ? (
                        <label className="flex cursor-pointer items-start gap-2.5 text-sm text-on-surface">
                          <input
                            type="checkbox"
                            checked={targetStrava}
                            onChange={(event) => {
                              setTargetStrava(event.target.checked);
                              setServerError(null);
                            }}
                            disabled={isBusy}
                            className="mt-0.5 size-4 accent-[var(--primary)]"
                          />
                          <span>
                            <span className="font-medium">Upload to Strava</span>
                            <span className="block text-xs leading-relaxed text-muted">
                              Automation rules can edit the new activity in Strava.
                            </span>
                          </span>
                        </label>
                      ) : null}
                      {intervalsConnected ? (
                        <label className="flex cursor-pointer items-start gap-2.5 text-sm text-on-surface">
                          <input
                            type="checkbox"
                            checked={targetIntervals}
                            onChange={(event) => {
                              setTargetIntervals(event.target.checked);
                              setServerError(null);
                            }}
                            disabled={isBusy}
                            className="mt-0.5 size-4 accent-[var(--primary)]"
                          />
                          <span>
                            <span className="font-medium">
                              Upload to intervals.icu
                            </span>
                            <span className="block text-xs leading-relaxed text-muted">
                              Automation rules can edit the new activity in
                              intervals.icu.
                            </span>
                          </span>
                        </label>
                      ) : null}
                      {mode === "manual" && targetStrava ? (
                        <p className="text-[0.68rem] leading-relaxed text-muted">
                          Strava manual uploads need a duration. They are sent as
                          a TCX file.
                        </p>
                      ) : null}
                      {mode === "file" && targetStrava ? (
                        <p className="text-[0.68rem] leading-relaxed text-muted">
                          Strava accepts FIT, TCX, or GPX files. ZIP files can
                          only go to intervals.icu.
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <p className="text-sm text-muted">
                      Connect Strava or intervals.icu in Settings to add
                      activities.
                    </p>
                  )}
                </fieldset>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-outline bg-surface px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 sm:px-6">
              <button
                type="button"
                onClick={requestClose}
                disabled={isBusy}
                className="inline-flex h-10 items-center justify-center rounded-xl border border-outline-strong bg-surface px-4 text-sm font-medium text-on-surface transition-colors hover:bg-surface-muted disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-hover disabled:opacity-60"
              >
                {isBusy ? (
                  <LoaderCircle
                    aria-hidden="true"
                    className="size-4 animate-spin"
                  />
                ) : null}
                {mode === "file"
                  ? "Upload activity"
                  : mode === "calendar"
                    ? "Upload calendar"
                    : "Add activity"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </dialog>
  );
}
