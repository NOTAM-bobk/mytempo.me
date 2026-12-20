"use client";

import Link from "next/link";
import { CalendarPlus, Check, LoaderCircle } from "lucide-react";
import type { usePlanCalendar } from "@/components/planning/use-plan-calendar";
import { Button, buttonClassName } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import type { PlanWeek } from "@/lib/plan-templates";

/**
 * Add-to-calendar button and status for a generated plan. When intervals.icu
 * is not connected it explains where to connect it instead.
 */
export function PlanCalendarAction({
  canAdd,
  weeks,
  planTitle,
  calendar,
}: {
  canAdd: boolean;
  weeks: readonly PlanWeek[];
  planTitle: string;
  calendar: ReturnType<typeof usePlanCalendar>;
}) {
  const { state, addPlan } = calendar;

  if (!canAdd) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface-muted/60 px-3.5 py-3">
        <p className="text-xs leading-relaxed text-muted">
          Connect intervals.icu to add this plan to your calendar as planned
          workouts.
        </p>
        <Link
          href="/settings"
          className={buttonClassName({ variant: "outline", size: "sm" })}
        >
          Open settings
        </Link>
      </div>
    );
  }

  const adding = state.status === "adding";
  const succeeded = state.status === "success";
  const blockedAfterPartial = state.status === "error" && state.added > 0;
  const disabled = adding || succeeded || blockedAfterPartial || weeks.length === 0;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2.5">
        <Button
          variant="primary"
          size="md"
          onClick={() => void addPlan(weeks, planTitle)}
          disabled={disabled}
        >
          {adding ? (
            <LoaderCircle
              aria-hidden="true"
              className="size-4 animate-spin motion-reduce:animate-none"
              strokeWidth={1.75}
            />
          ) : succeeded ? (
            <Check aria-hidden="true" className="size-4" strokeWidth={2} />
          ) : (
            <CalendarPlus aria-hidden="true" className="size-4" strokeWidth={1.75} />
          )}
          {adding
            ? `Adding ${state.added} of ${state.total}...`
            : succeeded
              ? "Added to calendar"
              : blockedAfterPartial
                ? "Partly added"
                : "Add plan to calendar"}
        </Button>
        <span className="text-xs text-muted">
          Adds each session as a planned workout on its date.
        </span>
      </div>

      {adding && state.note ? (
        <p role="status" className="text-xs leading-relaxed text-muted">
          {state.note}
        </p>
      ) : null}

      {state.status === "success" ? (
        <InlineAlert tone="success">{state.message}</InlineAlert>
      ) : null}
      {state.status === "error" ? (
        <InlineAlert tone="error">{state.message}</InlineAlert>
      ) : null}
    </div>
  );
}
