"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import dynamic from "next/dynamic";
import {
  CalendarClock,
  Dumbbell,
  Library,
  WandSparkles,
  type LucideIcon,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import type { WorkoutBuilderLoadRequest } from "@/components/planning/workout-builder";
import { useWorkoutLibrary } from "@/hooks/use-workout-library";
import type { ProviderStatus } from "@/lib/providers";
import type { WorkoutLibraryEntry } from "@/lib/workout-library";
import { cn } from "@/lib/utils";

type PlanningMode = "race" | "ai" | "workout" | "library";

const PLANNING_MODES: readonly {
  id: PlanningMode;
  label: string;
  description: string;
  icon: LucideIcon;
}[] = [
  {
    id: "race",
    label: "Race plan",
    description: "Build a week-by-week plan for a race or event.",
    icon: CalendarClock,
  },
  {
    id: "ai",
    label: "Plan with AI",
    description: "Describe your goal in your own words.",
    icon: WandSparkles,
  },
  {
    id: "workout",
    label: "Workout builder",
    description: "Create one structured session and save it for later.",
    icon: Dumbbell,
  },
  {
    id: "library",
    label: "Workout library",
    description: "Reuse saved workouts in the builder or on your calendar.",
    icon: Library,
  },
];

function PlannerPanelSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading planning tool"
      className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
    >
      <span className="sr-only">Loading planning tool...</span>
      <div aria-hidden="true">
        <Skeleton className="h-6 w-44" rounded="md" />
        <Skeleton className="mt-2 h-4 w-72 max-w-full" rounded="md" />
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <Skeleton className="h-11 w-full" rounded="lg" />
          <Skeleton className="h-11 w-full" rounded="lg" />
        </div>
        <Skeleton className="mt-4 h-32 w-full" rounded="xl" />
      </div>
    </div>
  );
}

const planBuilder = dynamic(
  () => import("@/components/planning/plan-builder").then((mod) => mod.PlanBuilder),
  { loading: () => <PlannerPanelSkeleton /> },
);
const aiPlanBuilder = dynamic(
  () =>
    import("@/components/planning/ai-plan-builder").then(
      (mod) => mod.AiPlanBuilder,
    ),
  { loading: () => <PlannerPanelSkeleton /> },
);
const workoutBuilder = dynamic(
  () =>
    import("@/components/planning/workout-builder").then(
      (mod) => mod.WorkoutBuilder,
    ),
  { loading: () => <PlannerPanelSkeleton /> },
);
const workoutLibrary = dynamic(
  () =>
    import("@/components/planning/workout-library").then(
      (mod) => mod.WorkoutLibrary,
    ),
  { loading: () => <PlannerPanelSkeleton /> },
);

/**
 * Planning hub with four clear modes: a race plan template, an AI plan from
 * a prompt, a structured workout for intervals.icu or Garmin, and a library
 * of saved workouts. Each panel loads on first visit and stays mounted after
 * that, so a generated plan survives switching tabs.
 */
export function WorkoutPlanner({ providers }: { providers: ProviderStatus }) {
  const canUseCalendar = providers.intervals;
  const [mode, setMode] = useState<PlanningMode>("race");
  const [visited, setVisited] = useState<ReadonlySet<PlanningMode>>(
    () => new Set(["race"]),
  );
  const { entries, saveWorkout, removeWorkout } = useWorkoutLibrary();
  const [loadedWorkout, setLoadedWorkout] =
    useState<WorkoutBuilderLoadRequest | null>(null);
  const loadTokenRef = useRef(0);
  const tabRefs = useRef<Record<PlanningMode, HTMLButtonElement | null>>({
    race: null,
    ai: null,
    workout: null,
    library: null,
  });

  function selectMode(next: PlanningMode) {
    setMode(next);
    setVisited((current) =>
      current.has(next) ? current : new Set(current).add(next),
    );
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const order = PLANNING_MODES.map((item) => item.id);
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

  function handleLoadWorkout(entry: WorkoutLibraryEntry) {
    loadTokenRef.current += 1;
    setLoadedWorkout({ form: entry.form, token: loadTokenRef.current });
    selectMode("workout");
  }

  const PlanBuilder = planBuilder;
  const AiPlanBuilder = aiPlanBuilder;
  const WorkoutBuilder = workoutBuilder;
  const WorkoutLibrary = workoutLibrary;

  return (
    <div className="space-y-5 sm:space-y-6">
      <div
        role="tablist"
        aria-label="Planning tools"
        className="grid grid-cols-2 gap-2 lg:grid-cols-4"
      >
        {PLANNING_MODES.map((item) => {
          const active = item.id === mode;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              ref={(node) => {
                tabRefs.current[item.id] = node;
              }}
              id={`planning-tab-${item.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={`planning-panel-${item.id}`}
              tabIndex={active ? 0 : -1}
              onClick={() => selectMode(item.id)}
              onKeyDown={handleTabKeyDown}
              className={cn(
                "flex min-h-[3.25rem] items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left transition-[border-color,background-color,box-shadow] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:gap-3 sm:px-3.5 sm:py-3",
                active
                  ? "border-primary bg-primary-container/25 shadow-panel"
                  : "border-outline bg-surface hover:border-outline-strong hover:bg-surface-muted/60",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "grid size-8 shrink-0 place-items-center rounded-xl transition-colors duration-150 sm:size-9",
                  active
                    ? "bg-primary text-on-primary"
                    : "bg-surface-container text-muted",
                )}
              >
                <Icon className="size-4 sm:size-4.5" strokeWidth={1.9} />
              </span>
              <span className="min-w-0">
                <span className="block text-[0.8125rem] font-semibold leading-tight text-on-surface sm:text-sm">
                  {item.label}
                </span>
                <span className="mt-0.5 hidden text-xs leading-snug text-muted sm:block">
                  {item.description}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {visited.has("race") ? (
        <div
          id="planning-panel-race"
          role="tabpanel"
          aria-labelledby="planning-tab-race"
          tabIndex={0}
          hidden={mode !== "race"}
          className="focus-visible:outline-none"
        >
          <PlanBuilder canAddToCalendar={canUseCalendar} />
        </div>
      ) : null}

      {visited.has("ai") ? (
        <div
          id="planning-panel-ai"
          role="tabpanel"
          aria-labelledby="planning-tab-ai"
          tabIndex={0}
          hidden={mode !== "ai"}
          className="focus-visible:outline-none"
        >
          <AiPlanBuilder canAddToCalendar={canUseCalendar} />
        </div>
      ) : null}

      {visited.has("workout") ? (
        <div
          id="planning-panel-workout"
          role="tabpanel"
          aria-labelledby="planning-tab-workout"
          tabIndex={0}
          hidden={mode !== "workout"}
          className="focus-visible:outline-none"
        >
          <WorkoutBuilder
            key={loadedWorkout ? `loaded-${loadedWorkout.token}` : "builder"}
            providers={providers}
            loadedWorkout={loadedWorkout}
            onSaveToLibrary={saveWorkout}
          />
        </div>
      ) : null}

      {visited.has("library") ? (
        <div
          id="planning-panel-library"
          role="tabpanel"
          aria-labelledby="planning-tab-library"
          tabIndex={0}
          hidden={mode !== "library"}
          className="focus-visible:outline-none"
        >
          <WorkoutLibrary
            workouts={entries}
            canUseCalendar={canUseCalendar}
            onLoad={handleLoadWorkout}
            onDelete={removeWorkout}
            onOpenBuilder={() => selectMode("workout")}
          />
        </div>
      ) : null}
    </div>
  );
}
