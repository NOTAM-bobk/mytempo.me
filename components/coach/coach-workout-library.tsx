"use client";

import { useRef, useState } from "react";
import { Dumbbell, LoaderCircle, Pencil, Plus, Trash2 } from "lucide-react";
import { PageHeading } from "@/components/app/page-heading";
import { WorkoutBuilder } from "@/components/planning/workout-builder";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { MascotBadge } from "@/components/ui/mascot";
import {
  useCoachWorkouts,
  useDeleteCoachWorkout,
  useSaveCoachWorkout,
} from "@/hooks/use-coach";
import { useUnitSystem } from "@/hooks/use-unit-system";
import {
  buildGarminWorkoutPlan,
  describeWorkoutPlan,
  getWorkoutSportLabel,
  type WorkoutFormValues,
} from "@/lib/garmin-mcp/workout-spec";
import type { ProviderStatus } from "@/lib/providers";
import {
  formatDistanceShort,
  formatDurationShort,
  type UnitSystem,
} from "@/lib/units";
import { summarizeWorkoutPlan } from "@/lib/workout-planning";
import type { WorkoutLibraryEntry } from "@/lib/workout-library";

const COACHING_MIGRATION = "supabase/migrations/20261224000000_zone2_coaching.sql";

function pageError(caught: unknown, fallback: string): string {
  return caught instanceof Error ? caught.message : fallback;
}

function savedDateLabel(value: string): string | null {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function entryPreview(
  entry: WorkoutLibraryEntry,
  unitSystem: UnitSystem,
): { totals: string[]; lines: string } | null {
  const built = buildGarminWorkoutPlan(entry.form, unitSystem);
  if (!built.ok) return null;
  const totals: string[] = [];
  const summary = summarizeWorkoutPlan(built.plan);
  if (summary.movingTimeSeconds !== null) {
    totals.push(formatDurationShort(summary.movingTimeSeconds));
  }
  if (summary.distanceMeters !== null) {
    totals.push(formatDistanceShort(summary.distanceMeters, unitSystem));
  }
  const lines = describeWorkoutPlan(built.plan, unitSystem).join(" · ");
  return { totals, lines };
}

/**
 * Coach workout library: build a structured workout, save it on the server,
 * edit or delete saved workouts, and reuse them when planning athlete
 * activities.
 */
export function CoachWorkoutLibrary({ providers }: { providers: ProviderStatus }) {
  const unitSystem = useUnitSystem();
  const workoutsQuery = useCoachWorkouts(true);
  const saveWorkout = useSaveCoachWorkout();
  const deleteWorkout = useDeleteCoachWorkout();

  const builderRef = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState<WorkoutLibraryEntry | null>(null);
  const [builderVersion, setBuilderVersion] = useState(0);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const configured = workoutsQuery.data?.configured !== false;
  const workouts = workoutsQuery.data?.workouts ?? [];
  const deleting = deleteWorkout.isPending;

  function scrollToBuilder() {
    window.requestAnimationFrame(() => {
      builderRef.current?.scrollIntoView({ block: "start" });
    });
  }

  function startNew() {
    setEditing(null);
    setBuilderVersion((value) => value + 1);
    setNotice(null);
    setActionError(null);
    scrollToBuilder();
  }

  function startEdit(entry: WorkoutLibraryEntry) {
    setEditing(entry);
    setBuilderVersion((value) => value + 1);
    setNotice(null);
    setActionError(null);
    setConfirmDeleteId(null);
    scrollToBuilder();
  }

  async function handleSave(form: WorkoutFormValues) {
    setNotice(null);
    setActionError(null);
    const saved = await saveWorkout.mutateAsync({ id: editing?.id, form });
    // Keep the builder as it is, and point the next save at this same entry.
    setEditing(saved.workout);
  }

  async function handleDelete(entry: WorkoutLibraryEntry) {
    if (deleting) return;
    setActionError(null);
    setNotice(null);
    try {
      await deleteWorkout.mutateAsync({ workoutId: entry.id });
      setConfirmDeleteId(null);
      if (editing?.id === entry.id) {
        setEditing(null);
        setBuilderVersion((value) => value + 1);
      }
      setNotice(`Removed "${entry.name}" from your workout library.`);
    } catch (caught) {
      setActionError(
        pageError(caught, "Could not remove the saved workout. Try again."),
      );
    }
  }

  return (
    <div className="space-y-5">
      <PageHeading title="Workout library">
        {editing ? (
          <Button variant="outline" onClick={startNew}>
            <Plus aria-hidden="true" className="size-4" strokeWidth={2} />
            New workout
          </Button>
        ) : null}
      </PageHeading>

      <p className="max-w-2xl text-sm leading-relaxed text-muted">
        Save structured workouts here. Pick one when you plan an activity for an
        athlete, so the session lands on their calendar with the steps and
        targets filled in.
      </p>

      {notice ? (
        <p
          role="status"
          className="rounded-xl border border-[color-mix(in_oklab,var(--data)_30%,transparent)] bg-data-soft px-3.5 py-2.5 text-sm text-on-surface"
        >
          {notice}
        </p>
      ) : null}
      {actionError ? <InlineAlert tone="error">{actionError}</InlineAlert> : null}

      {workoutsQuery.isPending ? (
        <div aria-busy="true" aria-label="Loading workout library" className="space-y-3">
          <span className="skeleton block h-9 w-48 rounded-lg" />
          <span className="skeleton block h-56 w-full rounded-2xl" />
        </div>
      ) : workoutsQuery.isError ? (
        <div className="rounded-2xl border border-outline bg-surface p-6 text-center shadow-panel">
          <MascotBadge pose="oops" size={56} className="mx-auto" />
          <h2 className="display-title mt-3 text-xl text-on-surface">
            Could not load your workout library
          </h2>
          <InlineAlert tone="error" className="mt-3 text-left">
            {pageError(
              workoutsQuery.error,
              "Could not load your workout library. Try again.",
            )}
          </InlineAlert>
          <Button
            className="mt-4"
            variant="outline"
            onClick={() => void workoutsQuery.refetch()}
            disabled={workoutsQuery.isFetching}
          >
            {workoutsQuery.isFetching ? "Trying again..." : "Try again"}
          </Button>
        </div>
      ) : !configured ? (
        <div className="rounded-2xl border border-dashed border-outline bg-surface-muted/40 p-5 sm:p-6">
          <MascotBadge pose="plan" size={52} />
          <h2 className="display-title mt-3 text-xl text-on-surface">
            Workout library storage is not set up yet
          </h2>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-muted">
            Saved coach workouts need the same server storage as athletes and
            planned activities. Add it once, then build and save workouts here.
          </p>
          <ol className="mt-4 space-y-2 text-sm text-on-surface">
            <li className="rounded-xl border border-outline bg-surface px-3.5 py-2.5">
              1. Run{" "}
              <code className="rounded bg-surface-container px-1.5 py-0.5 font-mono text-[0.72rem]">
                {COACHING_MIGRATION}
              </code>{" "}
              in the Supabase SQL editor.
            </li>
            <li className="rounded-xl border border-outline bg-surface px-3.5 py-2.5">
              2. Set{" "}
              <code className="rounded bg-surface-container px-1.5 py-0.5 font-mono text-[0.72rem]">
                SUPABASE_URL
              </code>{" "}
              and{" "}
              <code className="rounded bg-surface-container px-1.5 py-0.5 font-mono text-[0.72rem]">
                SUPABASE_SERVICE_ROLE_KEY
              </code>{" "}
              for this deployment, then reload this page.
            </li>
          </ol>
        </div>
      ) : (
        <>
          <div ref={builderRef} className="scroll-mt-20">
            {editing ? (
              <p className="mb-2 text-xs font-medium text-muted">
                Editing &quot;{editing.name}&quot;. Saving updates this saved
                workout.
              </p>
            ) : null}
            <WorkoutBuilder
              key={builderVersion}
              providers={providers}
              libraryMode
              loadedWorkout={
                editing ? { form: editing.form, token: builderVersion } : null
              }
              onSaveToLibrary={handleSave}
            />
          </div>

          <section
            aria-labelledby="saved-workouts-heading"
            className="space-y-3"
          >
            <div className="flex items-center gap-2">
              <h2
                id="saved-workouts-heading"
                className="display-title text-[1.25rem] text-on-surface"
              >
                Saved workouts
              </h2>
              <span className="tnum rounded-full bg-surface-container px-2.5 py-1 text-xs font-semibold text-muted">
                {workouts.length}
              </span>
            </div>

            {workouts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-outline bg-surface-muted/40 px-5 py-8 text-center">
                <Dumbbell
                  aria-hidden="true"
                  className="mx-auto size-6 text-muted"
                  strokeWidth={1.75}
                />
                <p className="mt-2 text-sm font-semibold text-on-surface">
                  No saved workouts yet
                </p>
                <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-muted">
                  Build a workout above and press Save to library. It stays here
                  for every athlete you plan for.
                </p>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {workouts.map((entry) => {
                  const preview = entryPreview(entry, unitSystem);
                  const savedLabel = savedDateLabel(entry.savedAt);
                  const confirming = confirmDeleteId === entry.id;
                  const isEditing = editing?.id === entry.id;
                  return (
                    <li
                      key={entry.id}
                      className="rounded-2xl border border-outline bg-surface p-4 shadow-panel"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex min-w-0 flex-wrap items-center gap-2">
                            <h3 className="min-w-0 break-words text-sm font-semibold text-on-surface">
                              {entry.name}
                            </h3>
                            {isEditing ? (
                              <span className="rounded-full border border-outline bg-surface-muted px-2 py-0.5 text-[0.62rem] font-semibold uppercase tracking-[0.06em] text-muted">
                                Editing
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-0.5 text-xs text-muted">
                            {getWorkoutSportLabel(entry.form.sport)}
                            {savedLabel ? ` · Saved ${savedLabel}` : ""}
                          </p>
                          {preview && preview.totals.length > 0 ? (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {preview.totals.map((total) => (
                                <span
                                  key={total}
                                  className="tnum rounded-full bg-surface-container px-2.5 py-0.5 text-[0.7rem] font-semibold text-on-surface"
                                >
                                  {total}
                                </span>
                              ))}
                            </div>
                          ) : null}
                          {preview?.lines ? (
                            <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-muted">
                              {preview.lines}
                            </p>
                          ) : null}
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                          {confirming ? (
                            <>
                              <Button
                                variant="danger"
                                size="sm"
                                disabled={deleting}
                                onClick={() => void handleDelete(entry)}
                              >
                                {deleting ? (
                                  <LoaderCircle
                                    aria-hidden="true"
                                    className="size-3.5 animate-spin motion-reduce:animate-none"
                                  />
                                ) : null}
                                {deleting ? "Removing..." : "Remove"}
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                disabled={deleting}
                                onClick={() => setConfirmDeleteId(null)}
                              >
                                Keep
                              </Button>
                            </>
                          ) : (
                            <>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => startEdit(entry)}
                                aria-label={`Edit ${entry.name}`}
                              >
                                <Pencil
                                  aria-hidden="true"
                                  className="size-3.5"
                                  strokeWidth={1.8}
                                />
                                Edit
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setConfirmDeleteId(entry.id)}
                                aria-label={`Delete ${entry.name}`}
                              >
                                <Trash2
                                  aria-hidden="true"
                                  className="size-3.5"
                                  strokeWidth={1.8}
                                />
                                Delete
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                      {confirming ? (
                        <p
                          role="status"
                          className="mt-3 rounded-xl border border-outline bg-surface-muted/60 px-3 py-2 text-xs leading-relaxed text-muted"
                        >
                          Remove &quot;{entry.name}&quot; from your library?
                          Athletes who already got it planned still keep their
                          activity.
                        </p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
