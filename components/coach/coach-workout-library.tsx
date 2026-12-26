"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Dumbbell, Library, Plus } from "lucide-react";
import { PageHeading } from "@/components/app/page-heading";
import { WorkoutBuilder } from "@/components/planning/workout-builder";
import { WorkoutLibrary } from "@/components/planning/workout-library";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { MascotBadge } from "@/components/ui/mascot";
import { ScrollEdgeMask } from "@/components/ui/scroll-edge-mask";
import { useScrollEdges } from "@/hooks/use-scroll-edges";
import {
  useCoachWorkouts,
  useDeleteCoachWorkout,
  useSaveCoachWorkout,
} from "@/hooks/use-coach";
import type { ProviderStatus } from "@/lib/providers";
import type { WorkoutLibraryEntry } from "@/lib/workout-library";
import { cn } from "@/lib/utils";

const COACHING_MIGRATION =
  "supabase/migrations/20261224000000_zone2_coaching.sql";

type CoachLibraryMode = "workout" | "library";

const MODES: readonly {
  id: CoachLibraryMode;
  label: string;
  icon: typeof Dumbbell;
}[] = [
  { id: "workout", label: "Workout builder", icon: Dumbbell },
  { id: "library", label: "Workout library", icon: Library },
];

function pageError(caught: unknown, fallback: string): string {
  return caught instanceof Error ? caught.message : fallback;
}

/**
 * Coach workout tools: the same tabbed Workout builder and Workout library
 * as the athlete Planning page. Saved workouts live on the server for the
 * coach account, and the planned activity form can fill itself from one.
 */
export function CoachWorkoutLibrary({
  providers,
}: {
  providers: ProviderStatus;
}) {
  const workoutsQuery = useCoachWorkouts(true);
  const saveWorkout = useSaveCoachWorkout();
  const deleteWorkout = useDeleteCoachWorkout();

  const tabRefs = useRef<Record<CoachLibraryMode, HTMLButtonElement | null>>({
    workout: null,
    library: null,
  });
  const [mode, setMode] = useState<CoachLibraryMode>("library");
  const {
    ref: tabsScrollerRef,
    edges: tabEdges,
    onScroll: onTabsScroll,
    revealActive: revealActiveTab,
  } = useScrollEdges<HTMLDivElement>(mode);
  useEffect(() => {
    revealActiveTab('[role="tab"][aria-selected="true"]');
  }, [revealActiveTab, mode]);
  const [visited, setVisited] = useState<ReadonlySet<CoachLibraryMode>>(
    () => new Set<CoachLibraryMode>(["library"]),
  );
  const [editing, setEditing] = useState<WorkoutLibraryEntry | null>(null);
  const [builderToken, setBuilderToken] = useState(0);
  const [loadedWorkout, setLoadedWorkout] = useState<{
    form: WorkoutLibraryEntry["form"];
    token: number;
  } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const configured = workoutsQuery.data?.configured !== false;
  const workouts = workoutsQuery.data?.workouts ?? [];
  const deleting = deleteWorkout.isPending;

  function selectMode(next: CoachLibraryMode) {
    setMode(next);
    setVisited((current) =>
      current.has(next) ? current : new Set(current).add(next),
    );
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const order = MODES.map((item) => item.id);
    const current = order.indexOf(mode);
    let next = current;
    if (event.key === "ArrowRight") next = (current + 1) % order.length;
    else if (event.key === "ArrowLeft")
      next = (current - 1 + order.length) % order.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = order.length - 1;
    else return;
    event.preventDefault();
    const nextMode = order[next]!;
    selectMode(nextMode);
    tabRefs.current[nextMode]?.focus();
  }

  function resetMessages() {
    setNotice(null);
    setActionError(null);
  }

  function startNew() {
    resetMessages();
    setEditing(null);
    setLoadedWorkout(null);
    setBuilderToken((value) => value + 1);
    selectMode("workout");
  }

  function startEdit(entry: WorkoutLibraryEntry) {
    resetMessages();
    const token = builderToken + 1;
    setEditing(entry);
    setBuilderToken(token);
    setLoadedWorkout({ form: entry.form, token });
    selectMode("workout");
  }

  async function handleSave(form: WorkoutLibraryEntry["form"]) {
    resetMessages();
    const saved = await saveWorkout.mutateAsync({ id: editing?.id, form });
    setEditing(saved.workout);
    return saved;
  }

  async function handleDelete(id: string) {
    if (deleting) return;
    resetMessages();
    const entry = workouts.find((item) => item.id === id);
    try {
      await deleteWorkout.mutateAsync({ workoutId: id });
      if (editing?.id === id) {
        setEditing(null);
        setLoadedWorkout(null);
        setBuilderToken((value) => value + 1);
      }
      setNotice(
        `Removed "${entry?.name ?? "workout"}" from your workout library.`,
      );
    } catch (caught) {
      setActionError(
        pageError(caught, "Could not remove the saved workout. Try again."),
      );
    }
  }

  if (workoutsQuery.isPending && !workoutsQuery.data) {
    return (
      <div
        aria-busy="true"
        aria-label="Loading workout library"
        className="space-y-5"
      >
        <span className="skeleton block h-12 w-72 max-w-full rounded-2xl" />
        <span className="skeleton block h-64 w-full rounded-2xl" />
      </div>
    );
  }

  if (workoutsQuery.isError && !workoutsQuery.data) {
    return (
      <div className="space-y-5">
        <PageHeading title="Workout library" />
        <div className="rounded-2xl surface-3d p-6 text-center shadow-panel">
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
      </div>
    );
  }

  if (!configured) {
    return (
      <div className="space-y-5">
        <PageHeading title="Workout library" />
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
            <li className="rounded-2xl surface-3d px-3.5 py-2.5">
              1. Run{" "}
              <code className="rounded bg-surface-container px-1.5 py-0.5 font-mono text-[0.72rem]">
                {COACHING_MIGRATION}
              </code>{" "}
              in the Supabase SQL editor.
            </li>
            <li className="rounded-2xl surface-3d px-3.5 py-2.5">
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
      </div>
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 max-w-full">
          <div
            ref={tabsScrollerRef}
            role="tablist"
            aria-label="Workout tools"
            onScroll={onTabsScroll}
            className="scrollbar-none inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl surface-3d p-1 shadow-panel sm:flex-wrap sm:overflow-visible"
          >
          {MODES.map((item) => {
            const active = item.id === mode;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                ref={(node) => {
                  tabRefs.current[item.id] = node;
                }}
                id={`coach-workout-tab-${item.id}`}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls={`coach-workout-panel-${item.id}`}
                tabIndex={active ? 0 : -1}
                onClick={() => selectMode(item.id)}
                onKeyDown={handleTabKeyDown}
                className={cn(
                  "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[0.8125rem] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:h-8",
                  active
                    ? "bg-on-surface font-semibold text-surface"
                    : "text-muted hover:bg-surface-muted hover:text-on-surface",
                )}
              >
                <Icon
                  aria-hidden="true"
                  className="size-3.5 shrink-0"
                  strokeWidth={1.9}
                />
                {item.label}
              </button>
            );
          })}
          </div>
          <ScrollEdgeMask
            edges={tabEdges}
            tone="surface"
            radius="2xl"
            className="sm:hidden"
          />
        </div>
        {mode === "workout" && editing ? (
          <Button variant="outline" className="sm:ml-auto" onClick={startNew}>
            <Plus aria-hidden="true" className="size-4" strokeWidth={2} />
            New workout
          </Button>
        ) : null}
      </div>

      {notice ? (
        <p
          role="status"
          className="rounded-xl border border-[color-mix(in_oklab,var(--data)_30%,transparent)] bg-data-soft px-3.5 py-2.5 text-sm text-on-surface"
        >
          {notice}
        </p>
      ) : null}
      {actionError ? <InlineAlert tone="error">{actionError}</InlineAlert> : null}

      {visited.has("workout") ? (
        <div
          id="coach-workout-panel-workout"
          role="tabpanel"
          aria-labelledby="coach-workout-tab-workout"
          tabIndex={0}
          hidden={mode !== "workout"}
          className="focus-visible:outline-none"
        >
          {editing ? (
            <p className="mb-2 text-xs font-medium text-muted">
              Editing &quot;{editing.name}&quot;. Saving updates this saved
              workout.
            </p>
          ) : null}
          <WorkoutBuilder
            key={builderToken}
            providers={providers}
            libraryMode
            loadedWorkout={loadedWorkout}
            onSaveToLibrary={handleSave}
          />
        </div>
      ) : null}

      {visited.has("library") ? (
        <div
          id="coach-workout-panel-library"
          role="tabpanel"
          aria-labelledby="coach-workout-tab-library"
          tabIndex={0}
          hidden={mode !== "library"}
          className="focus-visible:outline-none"
        >
          <WorkoutLibrary
            workouts={workouts}
            canUseCalendar={false}
            description="Saved workouts for your athletes, stored on your account. Open one in the builder to change it, or pick one when you plan an activity."
            onLoad={startEdit}
            onDelete={(id) => void handleDelete(id)}
            onOpenBuilder={startNew}
          />
        </div>
      ) : null}
    </div>
  );
}
