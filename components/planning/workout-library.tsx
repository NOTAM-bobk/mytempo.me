"use client";

import { useId, useState } from "react";
import {
  CalendarPlus,
  Library,
  LoaderCircle,
  Pencil,
  Trash2,
} from "lucide-react";
import { InlineAlert } from "@/components/ui/inline-alert";
import { MascotBadge } from "@/components/ui/mascot";
import { Button } from "@/components/ui/button";
import { inputClassName } from "@/components/ui/secret-input";
import { useEventMutations } from "@/hooks/use-planning";
import { useUnitSystem } from "@/hooks/use-unit-system";
import { ApiClientError } from "@/lib/api-client";
import { formatDayShort } from "@/lib/calendar-format";
import { isValidDateKey, MAX_DATE_KEY, MIN_DATE_KEY } from "@/lib/date-keys";
import {
  buildGarminWorkoutPlan,
  describeWorkoutPlan,
  getWorkoutSportLabel,
} from "@/lib/garmin-mcp/workout-spec";
import { buildWorkoutEventInput } from "@/lib/workout-planning";
import type { WorkoutLibraryEntry } from "@/lib/workout-library";

function WorkoutLibraryCard({
  entry,
  canUseCalendar,
  onLoad,
  onDelete,
}: {
  entry: WorkoutLibraryEntry;
  canUseCalendar: boolean;
  onLoad: (entry: WorkoutLibraryEntry) => void;
  onDelete: (id: string) => void;
}) {
  const unitSystem = useUnitSystem();
  const { createEvent } = useEventMutations();
  const dateId = useId();
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  const built = buildGarminWorkoutPlan(entry.form, unitSystem);
  const lines = built.ok ? describeWorkoutPlan(built.plan, unitSystem) : [];
  const savedDay = entry.savedAt.slice(0, 10);

  async function handleAddToCalendar() {
    if (busy || !built.ok) return;
    const day = date.trim();
    if (!isValidDateKey(day) || day < MIN_DATE_KEY || day > MAX_DATE_KEY) {
      setMessage({ tone: "error", text: "Choose a date for this workout." });
      return;
    }
    const eventInput = buildWorkoutEventInput(
      { ...built.plan, scheduleDate: day },
      unitSystem,
    );
    if (!eventInput.ok) {
      setMessage({ tone: "error", text: eventInput.message });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await createEvent({ input: eventInput.input });
      setMessage({
        tone: "success",
        text: `Added "${built.plan.name}" for ${formatDayShort(day)}.`,
      });
      setDate("");
    } catch (caught) {
      setMessage({
        tone: "error",
        text:
          caught instanceof ApiClientError
            ? caught.message
            : "Could not add the workout to your calendar. Try again.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="rounded-2xl surface-3d p-4 shadow-panel sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="break-words text-base font-semibold text-on-surface">
            {entry.name}
          </h3>
          <p className="mt-0.5 text-xs text-muted">
            {built.ok ? getWorkoutSportLabel(built.plan.sport) : "Workout"}
            {isValidDateKey(savedDay) ? ` · Saved ${savedDay}` : ""}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => onLoad(entry)}>
            <Pencil aria-hidden="true" className="size-3.5" />
            Edit in builder
          </Button>
          {confirming ? (
            <span className="inline-flex items-center gap-1.5">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setConfirming(false)}
              >
                Keep
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => onDelete(entry.id)}
              >
                Remove
              </Button>
            </span>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirming(true)}
              className="text-error hover:bg-error-surface hover:text-error"
            >
              <Trash2 aria-hidden="true" className="size-3.5" />
              Delete
            </Button>
          )}
        </div>
      </div>

      {lines.length > 0 ? (
        <ul className="mt-3 space-y-1 border-t border-outline pt-3 text-[0.8125rem] leading-relaxed text-on-surface">
          {lines.map((line, index) => (
            <li key={`${index}-${line}`} className="tnum break-words">
              {line}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 border-t border-outline pt-3 text-xs leading-relaxed text-muted">
          This saved workout has an error. Open it in the builder to fix it.
        </p>
      )}

      {built.ok && entry.form.description.trim() ? (
        <p className="mt-2 break-words text-xs leading-relaxed text-muted">
          {entry.form.description.trim()}
        </p>
      ) : null}

      {canUseCalendar && built.ok ? (
        <div className="mt-4 flex flex-col gap-2 border-t border-outline pt-3 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <label
              htmlFor={dateId}
              className="block text-xs font-semibold text-on-surface"
            >
              Add to calendar
            </label>
            <input
              id={dateId}
              type="date"
              value={date}
              min={MIN_DATE_KEY}
              max={MAX_DATE_KEY}
              onChange={(event) => {
                setDate(event.target.value);
                setMessage(null);
              }}
              disabled={busy}
              className={`${inputClassName(false)} tnum mt-1.5 h-9`}
            />
          </div>
          <Button
            size="sm"
            onClick={() => void handleAddToCalendar()}
            disabled={busy}
            className="h-9 shrink-0"
          >
            {busy ? (
              <LoaderCircle
                aria-hidden="true"
                className="size-3.5 animate-spin motion-reduce:animate-none"
              />
            ) : (
              <CalendarPlus aria-hidden="true" className="size-3.5" />
            )}
            {busy ? "Adding..." : "Add"}
          </Button>
        </div>
      ) : null}

      {message ? (
        <InlineAlert
          tone={message.tone}
          className="mt-3"
          role={message.tone === "error" ? "alert" : "status"}
        >
          {message.text}
        </InlineAlert>
      ) : null}
    </li>
  );
}

/**
 * Saved workout templates on this device. Load one in the builder to change
 * it, or add a dated copy to the intervals.icu calendar.
 */
export function WorkoutLibrary({
  workouts,
  canUseCalendar,
  description = "Saved workouts on this device. Open one in the builder to change it, or add a dated copy to your intervals.icu calendar.",
  onLoad,
  onDelete,
  onOpenBuilder,
}: {
  workouts: readonly WorkoutLibraryEntry[];
  canUseCalendar: boolean;
  /** Header copy. Defaults to the athlete library text. */
  description?: string;
  onLoad: (entry: WorkoutLibraryEntry) => void;
  onDelete: (id: string) => void;
  onOpenBuilder: () => void;
}) {
  return (
    <div className="overflow-hidden rounded-2xl surface-3d shadow-panel">
      <div className="flex items-start gap-3 px-5 py-5 sm:px-6 sm:py-6">
        <span
          aria-hidden="true"
          className="hidden size-10 shrink-0 place-items-center rounded-xl bg-surface-container text-muted sm:grid"
        >
          <Library className="size-5" strokeWidth={1.8} />
        </span>
        <div className="min-w-0">
          <h2 className="display-title text-[1.3rem] text-on-surface">
            Workout library
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
            {description}
          </p>
        </div>
        <MascotBadge
          pose="plan"
          size={52}
          className="ml-auto hidden shrink-0 sm:inline-grid"
        />
      </div>

      <div className="border-t border-outline px-5 py-5 sm:px-6 sm:py-6">
        {workouts.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-outline bg-surface-muted/40 px-5 py-8 text-center">
            <Library
              aria-hidden="true"
              className="size-7 text-muted"
              strokeWidth={1.6}
            />
            <div>
              <p className="text-sm font-semibold text-on-surface">
                No saved workouts yet
              </p>
              <p className="mt-1 max-w-md text-xs leading-relaxed text-muted">
                Build a workout, then use Save to library to keep it here for
                later.
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={onOpenBuilder}>
              Open workout builder
            </Button>
          </div>
        ) : (
          <ul className="space-y-4">
            {workouts.map((entry) => (
              <WorkoutLibraryCard
                key={entry.id}
                entry={entry}
                canUseCalendar={canUseCalendar}
                onLoad={onLoad}
                onDelete={onDelete}
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
