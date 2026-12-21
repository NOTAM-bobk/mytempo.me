"use client";

import { useState } from "react";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GearChip } from "@/components/ui/gear-mark";
import { InlineAlert } from "@/components/ui/inline-alert";
import { inputClassName } from "@/components/ui/secret-input";
import { Skeleton } from "@/components/ui/skeleton";
import { SportTile } from "@/components/ui/sport-mark";
import { getActivityDateKey } from "@/lib/calendar";
import { formatDayShort } from "@/lib/calendar-format";
import {
  autoAssignGear,
  gearKindLabel,
  isManualAssignment,
  resolveGearForActivity,
  type Gear,
} from "@/lib/gear";
import type { ActivitySummary } from "@/lib/intervals/types";
import { getSportGroup } from "@/lib/sports";
import {
  formatDistanceShort,
  formatDuration,
  type UnitSystem,
} from "@/lib/units";
import { cn } from "@/lib/utils";

const REVEAL_LIMIT = 30;

/**
 * Recent activities with the gear each one uses. One or more items can be
 * added by hand; manual choices override the automatic rules.
 */
export function GearActivityList({
  gear,
  assignments,
  activities,
  unitSystem,
  isPending,
  isError,
  error,
  isFetching,
  onRefresh,
  onSetActivityGear,
}: {
  gear: readonly Gear[];
  assignments: Readonly<Record<string, string[]>>;
  activities: readonly ActivitySummary[];
  unitSystem: UnitSystem;
  isPending: boolean;
  isError: boolean;
  error: unknown;
  isFetching: boolean;
  onRefresh: () => void;
  onSetActivityGear: (
    activityId: string,
    gearIds: string[] | undefined,
  ) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const visible = showAll
    ? activities
    : activities.slice(0, REVEAL_LIMIT);

  return (
    <section aria-labelledby="gear-activities-heading" className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2
            id="gear-activities-heading"
            className="display-title text-[1.25rem] text-on-surface"
          >
            Recent activities
          </h2>
          <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-muted">
            Add one or more items to any activity. When two or more are added,
            the distance is split evenly. Manual choices override the auto
            rules.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={onRefresh}
          disabled={isFetching}
        >
          <RefreshCw
            aria-hidden="true"
            className={cn("size-3.5", isFetching && "animate-spin")}
            strokeWidth={1.8}
          />
          Refresh
        </Button>
      </div>

      {isPending ? (
        <div
          aria-busy="true"
          aria-label="Loading activities"
          className="space-y-2 rounded-xl border border-outline bg-surface p-4 shadow-panel"
        >
          <span className="sr-only">Loading recent activities...</span>
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-12 w-full" rounded="lg" />
          ))}
        </div>
      ) : isError ? (
        <InlineAlert tone="error">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span>
              Could not load activities.{" "}
              {error instanceof Error ? error.message : ""}
            </span>
            <button
              type="button"
              onClick={onRefresh}
              className="rounded-md text-xs font-medium underline decoration-outline-strong underline-offset-2 hover:decoration-primary"
            >
              Try again
            </button>
          </div>
        </InlineAlert>
      ) : activities.length === 0 ? (
        <p className="rounded-xl border border-dashed border-outline-strong bg-surface px-4 py-5 text-sm text-muted">
          No activities in the last year. Sync or upload an activity to start
          counting mileage.
        </p>
      ) : (
        <ul className="divide-y divide-outline overflow-hidden rounded-xl border border-outline bg-surface shadow-panel">
          {visible.map((activity) => {
            const day = getActivityDateKey(activity);
            const distance =
              activity.distanceMeters !== null
                ? formatDistanceShort(activity.distanceMeters, unitSystem)
                : null;
            const duration =
              activity.movingTimeSeconds !== null
                ? formatDuration(activity.movingTimeSeconds)
                : null;
            const meta = [
              day ? formatDayShort(day) : null,
              distance,
              duration,
            ].filter(Boolean) as string[];
            const manual = isManualAssignment(assignments, activity.id);
            const assigned = resolveGearForActivity(gear, assignments, activity);
            const assignedIds = assigned.map((item) => item.id);
            const auto = autoAssignGear(gear, activity);
            const addable = gear.filter(
              (item) => !assignedIds.includes(item.id),
            );
            const selectId = `gear-for-${activity.id}`;
            return (
              <li
                key={activity.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-2.5 px-4 py-3"
              >
                <SportTile group={getSportGroup(activity.type)} size="sm" />
                <div className="min-w-0 flex-1 basis-48">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link
                      href={`/activities/${encodeURIComponent(activity.id)}`}
                      className="min-w-0 break-words text-sm font-medium text-on-surface transition-colors hover:text-primary"
                    >
                      {activity.name}
                    </Link>
                    {manual ? (
                      <span className="rounded-full bg-surface-container px-1.5 py-0.5 text-[0.62rem] font-semibold uppercase tracking-wide text-muted">
                        Manual
                      </span>
                    ) : null}
                  </div>
                  <p className="tnum mt-0.5 text-xs text-muted">
                    {meta.join(" · ")}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {assigned.length === 0 ? (
                      <span className="text-xs text-muted">No gear</span>
                    ) : (
                      assigned.map((item) => (
                        <GearChip
                          key={item.id}
                          name={item.name}
                          kind={item.kind}
                          removeLabel={`Remove ${item.name} from ${activity.name}`}
                          onRemove={() =>
                            onSetActivityGear(
                              activity.id,
                              assignedIds.filter((id) => id !== item.id),
                            )
                          }
                        />
                      ))
                    )}
                    {assigned.length > 1 ? (
                      <span className="text-[0.68rem] text-muted">
                        Split evenly
                      </span>
                    ) : null}
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  {manual ? (
                    <button
                      type="button"
                      onClick={() =>
                        onSetActivityGear(activity.id, undefined)
                      }
                      className="rounded-md px-1.5 py-1 text-[0.68rem] font-medium text-muted underline-offset-2 transition-colors hover:text-on-surface hover:underline"
                    >
                      Use auto
                    </button>
                  ) : null}
                  <label htmlFor={selectId} className="sr-only">
                    Add gear to {activity.name}
                  </label>
                  <select
                    id={selectId}
                    value=""
                    onChange={(event) => {
                      const value = event.target.value;
                      if (!value) return;
                      if (value === "__none__") {
                        onSetActivityGear(activity.id, []);
                      } else {
                        onSetActivityGear(activity.id, [...assignedIds, value]);
                      }
                    }}
                    title={
                      !manual && auto
                        ? `Automatic: ${auto.name}`
                        : undefined
                    }
                    className={inputClassName(
                      false,
                      "h-8 w-auto min-w-36 max-w-full py-0 text-xs",
                    )}
                  >
                    <option value="">Add gear…</option>
                    {addable.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} · {gearKindLabel(item.kind)}
                      </option>
                    ))}
                    {assignedIds.length > 0 && !manual ? (
                      <option value="__none__">No gear</option>
                    ) : null}
                  </select>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {!isPending && !isError && activities.length > REVEAL_LIMIT ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted">
            Showing{" "}
            {showAll ? `all ${activities.length}` : `the ${REVEAL_LIMIT} most recent`}{" "}
            activities.
          </p>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowAll((value) => !value)}
            aria-expanded={showAll}
          >
            {showAll ? "Show fewer" : `Show all ${activities.length}`}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
