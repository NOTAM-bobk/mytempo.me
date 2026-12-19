"use client";

import type { ChangeEvent } from "react";
import Link from "next/link";
import { ChevronRight, Footprints } from "lucide-react";
import { inputClassName } from "@/components/ui/secret-input";
import { useShoes } from "@/hooks/use-shoes";
import { useUnitSystem } from "@/hooks/use-unit-system";
import {
  autoAssignShoe,
  describeShoeAuto,
  isManualAssignment,
  resolveShoeForActivity,
  type ShoeActivity,
} from "@/lib/shoes";

/**
 * Shoe picker shown on a run's activity page. A manual choice is stored for
 * that activity and overrides the automatic pace rules.
 */
export function ActivityShoeCard({
  activity,
}: {
  activity: ShoeActivity & { name: string };
}) {
  const { state, setActivityShoe } = useShoes();
  const unitSystem = useUnitSystem();
  const { shoes, assignments } = state;

  const effective = resolveShoeForActivity(shoes, assignments, activity);
  const manual = isManualAssignment(assignments, activity.id);
  const auto = autoAssignShoe(shoes, activity);
  const assignedId = assignments[activity.id];
  const selectValue = manual
    ? assignedId && shoes.some((shoe) => shoe.id === assignedId)
      ? assignedId
      : ""
    : "auto";

  function handleChange(event: ChangeEvent<HTMLSelectElement>) {
    const value = event.target.value;
    if (value === "auto") setActivityShoe(activity.id, undefined);
    else if (value === "") setActivityShoe(activity.id, null);
    else setActivityShoe(activity.id, value);
  }

  if (shoes.length === 0) {
    return (
      <section
        aria-labelledby="activity-shoe-heading"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-outline bg-surface px-4 py-3.5 shadow-panel sm:px-5"
      >
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface-container text-muted">
            <Footprints
              aria-hidden="true"
              className="size-4"
              strokeWidth={1.75}
            />
          </span>
          <div className="min-w-0">
            <p
              id="activity-shoe-heading"
              className="text-xs font-medium text-muted"
            >
              Shoe
            </p>
            <p className="mt-0.5 text-sm text-on-surface">
              No shoes tracked yet.
            </p>
            <p className="mt-0.5 text-xs text-muted">
              Add a shoe in Tools to track mileage for this run.
            </p>
          </div>
        </div>
        <Link
          href="/tools?tool=shoes"
          className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium text-muted transition-colors hover:bg-surface-muted hover:text-on-surface"
        >
          Open Shoe tracker
          <ChevronRight aria-hidden="true" className="size-3.5" />
        </Link>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="activity-shoe-heading"
      className="rounded-xl border border-outline bg-surface px-4 py-3.5 shadow-panel sm:px-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface-container text-muted">
            <Footprints
              aria-hidden="true"
              className="size-4"
              strokeWidth={1.75}
            />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <p
                id="activity-shoe-heading"
                className="text-xs font-medium text-muted"
              >
                Shoe
              </p>
              {manual ? (
                <span className="rounded-full bg-primary-container/50 px-1.5 py-0.5 text-[0.62rem] font-semibold uppercase tracking-wide text-on-primary-container">
                  Manual
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 break-words text-sm font-semibold text-on-surface">
              {effective ? effective.name : "No shoe assigned"}
            </p>
            <p className="mt-0.5 text-xs text-muted">
              {manual
                ? "Set on this activity"
                : effective
                  ? describeShoeAuto(effective, unitSystem)
                  : "Choose a shoe or let a rule assign one."}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          <label htmlFor="activity-shoe-select" className="sr-only">
            Shoe for this activity
          </label>
          <select
            id="activity-shoe-select"
            value={selectValue}
            onChange={handleChange}
            className={inputClassName(
              false,
              "h-9 w-auto min-w-40 py-0 text-xs",
            )}
          >
            <option value="auto">Auto — {auto ? auto.name : "none"}</option>
            <option value="">No shoe</option>
            {shoes.map((shoe) => (
              <option key={shoe.id} value={shoe.id}>
                {shoe.name}
              </option>
            ))}
          </select>
          <Link
            href="/tools?tool=shoes"
            className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium text-muted transition-colors hover:bg-surface-muted hover:text-on-surface"
          >
            Manage
            <ChevronRight aria-hidden="true" className="size-3.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}
