"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import dynamic from "next/dynamic";
import {
  CalendarClock,
  Dumbbell,
  Library,
  Users,
  WandSparkles,
  type LucideIcon,
} from "lucide-react";
import { ScrollEdgeMask } from "@/components/ui/scroll-edge-mask";
import { Skeleton } from "@/components/ui/skeleton";
import { useScrollEdges } from "@/hooks/use-scroll-edges";
import type { WorkoutBuilderLoadRequest } from "@/components/planning/workout-builder";
import { useWorkoutLibrary } from "@/hooks/use-workout-library";
import type { ProviderStatus } from "@/lib/providers";
import type { WorkoutLibraryEntry } from "@/lib/workout-library";
import { cn } from "@/lib/utils";

type PlanningMode = "race" | "ai" | "workout" | "library";

const PLANNING_MODES: readonly {
  id: PlanningMode;
  label: string;
  icon: LucideIcon;
}[] = [
  { id: "race", label: "Race plan", icon: CalendarClock },
  { id: "ai", label: "Plan with AI", icon: WandSparkles },
  { id: "workout", label: "Workout builder", icon: Dumbbell },
  { id: "library", label: "Workout library", icon: Library },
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
  const {
    ref: tabsScrollerRef,
    edges: tabEdges,
    onScroll: onTabsScroll,
    revealActive: revealActiveTab,
  } = useScrollEdges<HTMLDivElement>(mode);
  useEffect(() => {
    revealActiveTab('[role="tab"][aria-selected="true"]');
  }, [revealActiveTab, mode]);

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
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 max-w-full">
          <div
            ref={tabsScrollerRef}
            role="tablist"
            aria-label="Planning tools"
            onScroll={onTabsScroll}
            className="scrollbar-none inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl surface-3d p-1 shadow-panel sm:flex-wrap sm:overflow-visible"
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
        <button
          type="button"
          aria-disabled="true"
          title="Community plans are coming soon"
          className="inline-flex h-9 shrink-0 cursor-default items-center gap-1.5 rounded-2xl border border-dashed border-outline bg-surface/60 px-3 text-[0.8125rem] font-medium text-muted sm:h-10"
        >
          <Users aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={1.8} />
          Community plans
          <span className="rounded-full bg-secondary-container/70 px-2 py-0.5 text-[0.65rem] font-semibold text-on-secondary-container">
            Coming soon
          </span>
        </button>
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
