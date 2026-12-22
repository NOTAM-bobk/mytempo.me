"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Clock, Library, Search, X } from "lucide-react";
import { useWorkoutLibrary } from "@/hooks/use-workout-library";
import { formatDayShort } from "@/lib/calendar-format";
import {
  buildGarminWorkoutPlan,
  describeWorkoutPlan,
  getWorkoutSportLabel,
} from "@/lib/garmin-mcp/workout-spec";
import type { UnitSystem } from "@/lib/units";
import {
  estimateWorkoutLibraryMinutes,
  libraryEntrySavedDay,
  type WorkoutLibraryEntry,
} from "@/lib/workout-library";

function entrySummary(
  entry: WorkoutLibraryEntry,
  unitSystem: UnitSystem,
): {
  valid: boolean;
  sport: string;
  lines: string[];
  minutes: number | null;
} {
  const sport = getWorkoutSportLabel(entry.form.sport);
  const built = buildGarminWorkoutPlan(entry.form, unitSystem);
  if (!built.ok) {
    return { valid: false, sport, lines: [], minutes: null };
  }
  return {
    valid: true,
    sport,
    lines: describeWorkoutPlan(built.plan, unitSystem),
    minutes: estimateWorkoutLibraryMinutes(entry, unitSystem),
  };
}

/**
 * Saved-workout picker for the New Event form. Selecting an entry fills the
 * event fields; the editor decides what to do with the choice.
 */
export function EventLibraryPicker({
  open,
  unitSystem,
  onClose,
  onSelect,
}: {
  open: boolean;
  unitSystem: UnitSystem;
  onClose: () => void;
  onSelect: (entry: WorkoutLibraryEntry) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const { entries } = useWorkoutLibrary();
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    const frame = window.requestAnimationFrame(() => {
      searchRef.current?.focus();
    });
    return () => {
      window.cancelAnimationFrame(frame);
      if (dialog.open) dialog.close();
    };
  }, [open]);

  const sorted = useMemo(
    () =>
      [...entries].sort((a, b) => b.savedAt.localeCompare(a.savedAt)),
    [entries],
  );
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return sorted;
    return sorted.filter((entry) => {
      const haystack = [
        entry.name,
        entry.form.description,
        getWorkoutSportLabel(entry.form.sport),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [query, sorted]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      className="sheet-dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="pointer-events-none flex h-full w-full items-end justify-center sm:items-center sm:p-6">
        <div className="sheet-panel pointer-events-auto flex max-h-[90dvh] w-full max-w-[560px] flex-col overflow-hidden rounded-t-2xl border border-outline bg-surface text-on-surface shadow-panel sm:max-h-[85dvh] sm:rounded-xl">
          <div className="flex items-start justify-between gap-4 border-b border-outline px-5 pb-4 pt-5 sm:px-6">
            <div className="min-w-0">
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-muted">
                Workout library
              </p>
              <h2
                id={titleId}
                className="display-title mt-0.5 text-[1.35rem] text-on-surface"
              >
                Get from library
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                Pick a saved workout. It fills this event, and you can still
                change any field.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close workout library"
              className="grid size-9 shrink-0 place-items-center rounded-xl border border-outline-strong bg-surface text-muted transition-colors hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <X aria-hidden="true" className="size-4" strokeWidth={1.9} />
            </button>
          </div>

          <div className="border-b border-outline px-5 py-3 sm:px-6">
            <label htmlFor={`${titleId}-search`} className="sr-only">
              Search saved workouts
            </label>
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
                strokeWidth={1.9}
              />
              <input
                ref={searchRef}
                id={`${titleId}-search`}
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search saved workouts"
                autoComplete="off"
                spellCheck={false}
                className="h-10 w-full rounded-xl border border-outline bg-surface pl-9 pr-3 text-sm text-on-surface outline-none transition-colors placeholder:text-muted/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6">
            {sorted.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-outline-strong px-4 py-6 text-center">
                <Library
                  aria-hidden="true"
                  className="mx-auto size-6 text-muted"
                  strokeWidth={1.75}
                />
                <p className="mt-2 text-sm font-semibold text-on-surface">
                  No saved workouts yet
                </p>
                <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-muted">
                  Save a workout in Planning → Workout library, then come back
                  to add it to your calendar.
                </p>
                <Link
                  href="/planning"
                  className="mt-3 inline-flex h-9 items-center rounded-xl border border-outline-strong bg-surface px-3.5 text-xs font-medium text-on-surface transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  Open Planning
                </Link>
              </div>
            ) : filtered.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-outline px-4 py-5 text-center text-sm text-muted">
                No saved workouts match “{query.trim()}”.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {filtered.map((entry) => {
                  const summary = entrySummary(entry, unitSystem);
                  const savedDay = libraryEntrySavedDay(entry);
                  const hint = summary.lines.slice(0, 2).join(" · ");
                  return (
                    <li key={entry.id}>
                      <button
                        type="button"
                        disabled={!summary.valid}
                        onClick={() => onSelect(entry)}
                        className="group flex w-full items-start gap-3 rounded-2xl border border-outline bg-surface-muted/35 px-3.5 py-3 text-left transition-colors hover:border-outline-strong hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <span
                          aria-hidden="true"
                          className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-surface-container text-muted transition-colors group-hover:text-on-surface"
                        >
                          <Library className="size-4" strokeWidth={1.8} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                            <span className="min-w-0 break-words text-sm font-semibold text-on-surface">
                              {entry.name}
                            </span>
                            {summary.minutes !== null ? (
                              <span className="tnum inline-flex items-center gap-1 whitespace-nowrap text-xs text-muted">
                                <Clock
                                  aria-hidden="true"
                                  className="size-3"
                                  strokeWidth={1.8}
                                />
                                {summary.minutes} min
                              </span>
                            ) : null}
                          </span>
                          <span className="mt-0.5 block text-xs text-muted">
                            {[
                              summary.sport,
                              savedDay ? `Saved ${formatDayShort(savedDay)}` : null,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                          {hint ? (
                            <span className="mt-1 block truncate text-xs text-muted">
                              {hint}
                            </span>
                          ) : null}
                          {!summary.valid ? (
                            <span className="mt-1 block text-xs font-medium text-error">
                              This saved workout is incomplete. Update it in the
                              Workout library first.
                            </span>
                          ) : null}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-outline bg-surface px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 sm:px-6">
            <p className="text-xs text-muted">
              {sorted.length === 1
                ? "1 saved workout"
                : `${sorted.length} saved workouts`}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-10 items-center justify-center rounded-xl border border-outline-strong bg-surface px-4 text-sm font-medium text-on-surface transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
