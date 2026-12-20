"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import {
  CalendarClock,
  Dumbbell,
  WandSparkles,
  type LucideIcon,
} from "lucide-react";
import { AiPlanBuilder } from "@/components/planning/ai-plan-builder";
import { PlanBuilder } from "@/components/planning/plan-builder";
import { WorkoutBuilder } from "@/components/planning/workout-builder";
import { MascotBadge } from "@/components/ui/mascot";
import type { ProviderStatus } from "@/lib/providers";
import { cn } from "@/lib/utils";

type PlanningMode = "race" | "ai" | "workout";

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
    description: "Create one structured session.",
    icon: Dumbbell,
  },
];

/**
 * Planning hub with three clear modes: a race plan template, an AI plan from
 * a prompt, and a single structured workout for intervals.icu or Garmin.
 * All panels stay mounted, so a generated plan survives switching tabs.
 */
export function WorkoutPlanner({ providers }: { providers: ProviderStatus }) {
  const canUseCalendar = providers.intervals;
  const [mode, setMode] = useState<PlanningMode>("race");
  const tabRefs = useRef<Record<PlanningMode, HTMLButtonElement | null>>({
    race: null,
    ai: null,
    workout: null,
  });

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
    setMode(nextMode);
    tabRefs.current[nextMode]?.focus();
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <header className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="display-title text-[1.55rem] leading-tight text-on-surface sm:text-[1.85rem]">
            Planning
          </h1>
          <p className="mt-1 max-w-xl text-sm leading-relaxed text-muted">
            Pick a way to plan, fill in a few details, and add it to your
            calendar.
          </p>
        </div>
        <MascotBadge pose="plan" size={56} className="hidden sm:inline-grid" />
      </header>

      <div
        role="tablist"
        aria-label="Planning tools"
        className="grid gap-2 sm:grid-cols-3"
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
              onClick={() => setMode(item.id)}
              onKeyDown={handleTabKeyDown}
              className={cn(
                "flex items-center gap-3 rounded-2xl border px-3.5 py-3 text-left transition-[border-color,background-color,box-shadow] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                active
                  ? "border-primary bg-primary-container/25 shadow-panel"
                  : "border-outline bg-surface hover:border-outline-strong hover:bg-surface-muted/60",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "grid size-9 shrink-0 place-items-center rounded-xl transition-colors duration-150",
                  active
                    ? "bg-primary text-on-primary"
                    : "bg-surface-container text-muted",
                )}
              >
                <Icon className="size-4.5" strokeWidth={1.9} />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-on-surface">
                  {item.label}
                </span>
                <span className="mt-0.5 block text-xs leading-snug text-muted">
                  {item.description}
                </span>
              </span>
            </button>
          );
        })}
      </div>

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

      <div
        id="planning-panel-workout"
        role="tabpanel"
        aria-labelledby="planning-tab-workout"
        tabIndex={0}
        hidden={mode !== "workout"}
        className="focus-visible:outline-none"
      >
        <WorkoutBuilder providers={providers} />
      </div>
    </div>
  );
}
