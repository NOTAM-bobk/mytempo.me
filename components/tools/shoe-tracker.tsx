"use client";

import { useMemo, useState, type FormEvent } from "react";
import { Footprints, Pencil, Plus, Trash2 } from "lucide-react";
import { EmptyPanel } from "@/components/fitness/empty-panel";
import { SectionError } from "@/components/fitness/section-error";
import { Button } from "@/components/ui/button";
import { inputClassName } from "@/components/ui/secret-input";
import { useTodayKey } from "@/hooks/use-today-key";
import { useRecentRunActivities, useShoes } from "@/hooks/use-shoes";
import { useUnitSystem } from "@/hooks/use-unit-system";
import { getActivityDateKey } from "@/lib/calendar";
import { formatActivityDate } from "@/lib/calendar-format";
import {
  autoAssignShoe,
  buildShoeInput,
  computeShoeStats,
  describeShoeAuto,
  formatShoeDistance,
  isManualAssignment,
  paceSecondsToInput,
  perKmPaceToDisplay,
  resolveShoeForActivity,
  shoeDistanceInput,
  type Shoe,
  type ShoePaceRule,
  type ShoeStatus,
} from "@/lib/shoes";
import {
  formatDistanceShort,
  formatDurationShort,
  type UnitSystem,
} from "@/lib/units";
import { cn } from "@/lib/utils";

type ShoeDraft = {
  name: string;
  starting: string;
  alert: string;
  autoAssign: boolean;
  paceRule: ShoePaceRule;
  pace: string;
};

type FormError = {
  field: "name" | "starting" | "alert" | "pace";
  message: string;
} | null;

const STATUS_STYLES: Record<
  ShoeStatus,
  { label: string; badge: string; bar: string }
> = {
  ok: {
    label: "On track",
    badge: "bg-secondary-container text-on-secondary-container",
    bar: "bg-secondary",
  },
  near: {
    label: "Near alert",
    badge: "bg-[var(--lane-citron)] text-[var(--on-lane)]",
    bar: "bg-[var(--lane-papaya)]",
  },
  alert: {
    label: "Replace soon",
    badge: "bg-error-surface text-on-error-surface",
    bar: "bg-error",
  },
};

function defaultDraft(units: UnitSystem): ShoeDraft {
  return {
    name: "",
    starting: "",
    alert: units === "imperial" ? "400" : "650",
    autoAssign: true,
    paceRule: "any",
    pace: "",
  };
}

function draftFromShoe(shoe: Shoe, units: UnitSystem): ShoeDraft {
  return {
    name: shoe.name,
    starting: shoeDistanceInput(shoe.startingMeters, units),
    alert: shoeDistanceInput(shoe.alertMeters, units),
    autoAssign: shoe.autoAssign,
    paceRule: shoe.paceRule,
    pace:
      shoe.paceSecondsPerKm !== null
        ? paceSecondsToInput(perKmPaceToDisplay(shoe.paceSecondsPerKm, units))
        : "",
  };
}

export function ShoeTracker() {
  const unitSystem = useUnitSystem();
  const today = useTodayKey();
  const { state, addShoe, updateShoe, deleteShoe, setActivityShoe } = useShoes();
  const { shoes, assignments } = state;
  const runsQuery = useRecentRunActivities(shoes.length > 0);
  const activities = runsQuery.activities;

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<ShoeDraft>(() => defaultDraft(unitSystem));
  const [error, setError] = useState<FormError>(null);

  const distanceUnit = unitSystem === "imperial" ? "mi" : "km";

  const stats = useMemo(
    () => computeShoeStats(shoes, assignments, activities, { today }),
    [shoes, assignments, activities, today],
  );
  const recentRuns = useMemo(() => activities.slice(0, 12), [activities]);

  function openAdd() {
    setEditingId(null);
    setDraft(defaultDraft(unitSystem));
    setError(null);
    setFormOpen(true);
  }

  function openEdit(shoe: Shoe) {
    setEditingId(shoe.id);
    setDraft(draftFromShoe(shoe, unitSystem));
    setError(null);
    setFormOpen(true);
  }

  function closeForm() {
    setFormOpen(false);
    setEditingId(null);
    setError(null);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = buildShoeInput(draft, unitSystem);
    if (!result.ok) {
      setError({ field: result.field, message: result.error });
      return;
    }
    if (editingId) updateShoe(editingId, result.input);
    else addShoe(result.input);
    closeForm();
  }

  function handleRemove(shoe: Shoe) {
    if (
      !window.confirm(
        `Remove ${shoe.name}? Its mileage and run assignments will be removed too.`,
      )
    ) {
      return;
    }
    if (editingId === shoe.id) closeForm();
    deleteShoe(shoe.id);
  }

  return (
    <div className="space-y-4">
      <section
        aria-labelledby="shoes-heading"
        className="rounded-xl border border-outline bg-surface p-4 shadow-panel sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-container text-on-primary-container"
            >
              <Footprints className="size-5" strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <h2
                id="shoes-heading"
                className="display-title text-[1.35rem] text-on-surface"
              >
                Shoe tracker
              </h2>
              <p className="mt-0.5 text-sm text-muted">
                Track mileage for each pair and get a warning before it wears
                out. Shoes stay in this browser.
              </p>
            </div>
          </div>
          {formOpen ? null : (
            <Button type="button" size="sm" onClick={openAdd}>
              <Plus aria-hidden="true" className="size-4" />
              Add shoe
            </Button>
          )}
        </div>

        {formOpen ? (
          <form
            onSubmit={handleSubmit}
            noValidate
            className="mt-5 rounded-xl border border-outline bg-surface-muted/40 p-4"
          >
            <h3 className="text-sm font-semibold text-on-surface">
              {editingId ? "Edit shoe" : "New shoe"}
            </h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label
                  htmlFor="shoe-name"
                  className="block text-sm font-medium text-on-surface"
                >
                  Name
                </label>
                <input
                  id="shoe-name"
                  type="text"
                  value={draft.name}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      name: event.target.value,
                    }))
                  }
                  placeholder="Daily trainer"
                  autoComplete="off"
                  aria-invalid={
                    error?.field === "name" ? true : undefined
                  }
                  aria-describedby={error ? "shoe-form-error" : undefined}
                  className={inputClassName(error?.field === "name", "mt-1.5")}
                />
              </div>

              <div>
                <label
                  htmlFor="shoe-starting"
                  className="block text-sm font-medium text-on-surface"
                >
                  Starting mileage ({distanceUnit})
                </label>
                <input
                  id="shoe-starting"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  value={draft.starting}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      starting: event.target.value,
                    }))
                  }
                  placeholder="0"
                  aria-invalid={
                    error?.field === "starting" ? true : undefined
                  }
                  aria-describedby={error ? "shoe-form-error" : undefined}
                  className={inputClassName(
                    error?.field === "starting",
                    "mt-1.5",
                  )}
                />
              </div>

              <div>
                <label
                  htmlFor="shoe-alert"
                  className="block text-sm font-medium text-on-surface"
                >
                  Alert mileage ({distanceUnit})
                </label>
                <input
                  id="shoe-alert"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  value={draft.alert}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      alert: event.target.value,
                    }))
                  }
                  aria-invalid={error?.field === "alert" ? true : undefined}
                  aria-describedby={error ? "shoe-form-error" : undefined}
                  className={inputClassName(error?.field === "alert", "mt-1.5")}
                />
              </div>

              <div className="sm:col-span-2">
                <label className="flex items-start gap-2.5 text-sm text-on-surface">
                  <input
                    type="checkbox"
                    checked={draft.autoAssign}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        autoAssign: event.target.checked,
                      }))
                    }
                    className="mt-0.5 size-4 shrink-0 rounded border-outline-strong accent-primary"
                  />
                  <span>
                    Assign runs to this shoe automatically
                    <span className="mt-0.5 block text-xs text-muted">
                      Turn this off to pick this shoe by hand on each run.
                    </span>
                  </span>
                </label>
              </div>

              <div>
                <label
                  htmlFor="shoe-pace-rule"
                  className="block text-sm font-medium text-on-surface"
                >
                  Match pace
                </label>
                <select
                  id="shoe-pace-rule"
                  value={draft.paceRule}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      paceRule: event.target.value as ShoePaceRule,
                    }))
                  }
                  className={inputClassName(false, "mt-1.5")}
                >
                  <option value="any">Every run</option>
                  <option value="faster">Runs faster than</option>
                  <option value="slower">Runs slower than</option>
                </select>
              </div>

              {draft.paceRule === "any" ? null : (
                <div>
                  <label
                    htmlFor="shoe-pace"
                    className="block text-sm font-medium text-on-surface"
                  >
                    Pace threshold (per {distanceUnit})
                  </label>
                  <input
                    id="shoe-pace"
                    type="text"
                    inputMode="decimal"
                    value={draft.pace}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        pace: event.target.value,
                      }))
                    }
                    placeholder="5:00"
                    autoComplete="off"
                    spellCheck={false}
                    aria-invalid={error?.field === "pace" ? true : undefined}
                    aria-describedby={
                      error?.field === "pace"
                        ? "shoe-form-error"
                        : "shoe-pace-hint"
                    }
                    className={inputClassName(
                      error?.field === "pace",
                      "mt-1.5 tnum",
                    )}
                  />
                  <p id="shoe-pace-hint" className="mt-1 text-xs text-muted">
                    Enter a time like 5:00 or 4:30.
                  </p>
                </div>
              )}
            </div>

            {error ? (
              <p
                id="shoe-form-error"
                role="alert"
                className="mt-3 text-sm font-medium text-error"
              >
                {error.message}
              </p>
            ) : null}

            <div className="mt-4 flex flex-wrap gap-2">
              <Button type="submit" size="sm">
                {editingId ? "Save shoe" : "Add shoe"}
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={closeForm}>
                Cancel
              </Button>
            </div>
          </form>
        ) : null}

        {shoes.length === 0 ? (
          formOpen ? null : (
            <div className="mt-5">
              <EmptyPanel
                icon={Footprints}
                title="No shoes yet"
                body="Add a pair to track its mileage. The tracker counts running activities from the last year and warns you near the alert mileage."
              >
                <Button type="button" size="sm" onClick={openAdd}>
                  <Plus aria-hidden="true" className="size-4" />
                  Add your first shoe
                </Button>
              </EmptyPanel>
            </div>
          )
        ) : (
          <ul className="mt-5 grid gap-3 lg:grid-cols-2">
            {shoes.map((shoe) => {
              const stat = stats[shoe.id];
              if (!stat) return null;
              const style = STATUS_STYLES[stat.status];
              const percent = Math.min(
                100,
                Math.max(0, Math.round(stat.progress * 100)),
              );
              return (
                <li
                  key={shoe.id}
                  className="rounded-xl border border-outline bg-surface-muted/40 p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="break-words text-sm font-semibold text-on-surface">
                        {shoe.name}
                      </h3>
                      <p className="mt-0.5 text-xs text-muted">
                        {describeShoeAuto(shoe, unitSystem)}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2 py-0.5 text-[0.62rem] font-semibold uppercase tracking-wide",
                        style.badge,
                      )}
                    >
                      {style.label}
                    </span>
                  </div>

                  <div
                    role="progressbar"
                    aria-label={`${shoe.name} mileage toward alert`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={percent}
                    className="mt-3 h-2 overflow-hidden rounded-full bg-surface-strong"
                  >
                    <div
                      className={cn("h-full rounded-full", style.bar)}
                      style={{ width: `${percent}%` }}
                    />
                  </div>

                  <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <dt className="text-muted">Total</dt>
                      <dd className="tnum mt-0.5 font-semibold text-on-surface">
                        {formatShoeDistance(stat.totalMeters, unitSystem)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted">Runs</dt>
                      <dd className="tnum mt-0.5 font-semibold text-on-surface">
                        {stat.activityCount}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted">Alert at</dt>
                      <dd className="tnum mt-0.5 font-semibold text-on-surface">
                        {formatShoeDistance(shoe.alertMeters, unitSystem)}
                      </dd>
                    </div>
                  </dl>

                  <p
                    className={cn(
                      "mt-2 text-xs",
                      stat.status === "ok" ? "text-muted" : "text-on-surface",
                    )}
                  >
                    {stat.remainingMeters > 0
                      ? `${formatShoeDistance(
                          stat.remainingMeters,
                          unitSystem,
                        )} left before the alert.`
                      : `${formatShoeDistance(
                          Math.abs(stat.remainingMeters),
                          unitSystem,
                        )} past the alert.`}
                  </p>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => openEdit(shoe)}
                    >
                      <Pencil aria-hidden="true" className="size-3.5" />
                      Edit
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRemove(shoe)}
                    >
                      <Trash2 aria-hidden="true" className="size-3.5" />
                      Remove
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {shoes.length > 0 ? (
        <section
          aria-labelledby="shoe-runs-heading"
          className="rounded-xl border border-outline bg-surface p-4 shadow-panel sm:p-6"
        >
          <h2
            id="shoe-runs-heading"
            className="text-base font-semibold text-on-surface"
          >
            Recent runs
          </h2>
          <p className="mt-0.5 text-sm text-muted">
            Choose which shoe counts for each run. Auto follows the pace rules
            above. A manual choice stays on that run.
          </p>

          {runsQuery.isError && runsQuery.error ? (
            <div className="mt-4">
              <SectionError
                title="Could not load your runs"
                error={runsQuery.error}
                onRetry={() => void runsQuery.refetch()}
                isRetrying={runsQuery.isFetching}
              />
            </div>
          ) : runsQuery.isPending ? (
            <p
              className="mt-4 text-sm text-muted"
              role="status"
              aria-live="polite"
            >
              Loading recent runs...
            </p>
          ) : recentRuns.length === 0 ? (
            <p className="mt-4 text-sm text-muted">
              No running activities from the last year yet. New runs will show
              up here as they sync.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-outline rounded-xl border border-outline">
              {recentRuns.map((activity) => {
                const day = getActivityDateKey(activity);
                const manual = isManualAssignment(assignments, activity.id);
                const assignedId = assignments[activity.id];
                const auto = autoAssignShoe(shoes, activity);
                const effective = resolveShoeForActivity(
                  shoes,
                  assignments,
                  activity,
                );
                const selectValue = manual
                  ? assignedId &&
                    shoes.some((shoe) => shoe.id === assignedId)
                    ? assignedId
                    : ""
                  : "auto";
                const dateLabel = day
                  ? today
                    ? formatActivityDate(day, today)
                    : day
                  : null;
                const meta = [
                  dateLabel,
                  activity.distanceMeters !== null
                    ? formatDistanceShort(activity.distanceMeters, unitSystem)
                    : null,
                  activity.movingTimeSeconds !== null
                    ? formatDurationShort(activity.movingTimeSeconds)
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ");
                const selectId = `run-shoe-${activity.id}`;
                return (
                  <li
                    key={activity.id}
                    className="flex flex-wrap items-center gap-x-3 gap-y-2 p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-on-surface">
                        {activity.name}
                      </p>
                      {meta ? (
                        <p className="mt-0.5 truncate text-xs text-muted">
                          {meta}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex min-w-0 items-center gap-2">
                      {manual ? (
                        <span className="shrink-0 rounded-full bg-primary-container/50 px-1.5 py-0.5 text-[0.62rem] font-semibold uppercase tracking-wide text-on-primary-container">
                          Manual
                        </span>
                      ) : null}
                      <label htmlFor={selectId} className="sr-only">
                        Shoe for {activity.name}
                      </label>
                      <select
                        id={selectId}
                        value={selectValue}
                        onChange={(event) => {
                          const value = event.target.value;
                          if (value === "auto") {
                            setActivityShoe(activity.id, undefined);
                          } else if (value === "") {
                            setActivityShoe(activity.id, null);
                          } else {
                            setActivityShoe(activity.id, value);
                          }
                        }}
                        className={inputClassName(
                          false,
                          "h-9 w-auto min-w-44 py-0 text-xs",
                        )}
                      >
                        <option value="auto">
                          Auto — {auto ? auto.name : "none"}
                        </option>
                        <option value="">No shoe</option>
                        {shoes.map((shoe) => (
                          <option key={shoe.id} value={shoe.id}>
                            {shoe.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    {effective ? (
                      <p className="w-full text-[0.68rem] text-muted">
                        Counts toward {effective.name}.
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}
