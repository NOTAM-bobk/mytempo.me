"use client";

import {
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { Check, Footprints, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { inputClassName } from "@/components/ui/secret-input";
import { useRecentRunActivities, useShoes } from "@/hooks/use-shoes";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import {
  autoAssignShoe,
  buildQuickShoeInput,
  computeShoeStats,
  defaultQuickShoeDraft,
  describeShoeAuto,
  formatShoeDistance,
  isManualAssignment,
  resolveShoeForActivity,
  type QuickShoeDraftValues,
  type ShoeActivity,
  type ShoeStat,
} from "@/lib/shoes";
import { distanceUnitLabel } from "@/lib/units";
import { cn } from "@/lib/utils";

type QuickFormError = { message: string; field?: string };

const STATUS_BAR: Record<ShoeStat["status"], string> = {
  ok: "bg-secondary",
  near: "bg-primary",
  alert: "bg-error",
};

const FIELD_LABEL_CLASS = "block text-xs font-medium text-on-surface";

/**
 * Shoe picker shown on a run's activity page. A manual choice is stored for
 * that activity and overrides the automatic pace rules. Shoes can be added
 * right here, without leaving the activity.
 */
export function ActivityShoeCard({
  activity,
}: {
  activity: ShoeActivity & { name: string };
}) {
  const { state, addShoe, setActivityShoe } = useShoes();
  const unitSystem = useUnitSystem();
  const unitLabel = distanceUnitLabel(unitSystem);
  const todayKey = useTodayKey();
  const { shoes, assignments } = state;
  const hasShoes = shoes.length > 0;

  const {
    activities: runs,
    isPending: runsPending,
    isError: runsError,
  } = useRecentRunActivities(hasShoes);

  const effective = resolveShoeForActivity(shoes, assignments, activity);
  const manual = isManualAssignment(assignments, activity.id);
  const auto = autoAssignShoe(shoes, activity);
  const assignedId = assignments[activity.id];
  const selectValue = manual
    ? assignedId && shoes.some((shoe) => shoe.id === assignedId)
      ? assignedId
      : ""
    : "auto";

  const stats = useMemo(
    () =>
      hasShoes
        ? computeShoeStats(shoes, assignments, runs, { today: todayKey })
        : null,
    [assignments, hasShoes, runs, shoes, todayKey],
  );
  const effectiveStat =
    effective && stats && !runsPending && !runsError
      ? stats[effective.id] ?? null
      : null;

  const nameInputRef = useRef<HTMLInputElement>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<QuickShoeDraftValues>(() =>
    defaultQuickShoeDraft(unitSystem),
  );
  const [formError, setFormError] = useState<QuickFormError | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // With no shoes yet the add form is always shown, so the athlete can start
  // tracking from the activity itself.
  const formVisible = !hasShoes || formOpen;

  function updateDraft<K extends keyof QuickShoeDraftValues>(
    field: K,
    value: QuickShoeDraftValues[K],
  ) {
    setDraft((previous) => ({ ...previous, [field]: value }));
    setFormError((previous) =>
      previous?.field === field ? null : previous,
    );
  }

  function openForm() {
    setDraft(defaultQuickShoeDraft(unitSystem));
    setFormError(null);
    setStatusMessage(null);
    setFormOpen(true);
    window.requestAnimationFrame(() => {
      nameInputRef.current?.focus();
    });
  }

  function closeForm() {
    setFormOpen(false);
    setFormError(null);
    setDraft(defaultQuickShoeDraft(unitSystem));
  }

  function handleChange(event: ChangeEvent<HTMLSelectElement>) {
    const value = event.target.value;
    setStatusMessage(null);
    if (value === "auto") setActivityShoe(activity.id, undefined);
    else if (value === "") setActivityShoe(activity.id, null);
    else setActivityShoe(activity.id, value);
  }

  function handleAddShoe(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const built = buildQuickShoeInput(draft, unitSystem);
    if (!built.ok) {
      setFormError({ message: built.error, field: built.field });
      return;
    }
    const shoe = addShoe(built.input);
    // Assign the new shoe to this activity at once, so the picker shows it as
    // the manual choice for this run.
    setActivityShoe(activity.id, shoe.id);
    setFormError(null);
    setStatusMessage(`Added ${shoe.name} and selected it for this activity.`);
    setFormOpen(false);
    setDraft(defaultQuickShoeDraft(unitSystem));
  }

  const statPercent = effectiveStat
    ? Math.min(100, Math.max(0, Math.round(effectiveStat.progress * 100)))
    : 0;

  return (
    <section
      aria-labelledby="activity-shoe-heading"
      className="rounded-xl border border-outline bg-surface px-4 py-3.5 shadow-panel sm:px-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 basis-60 items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface-container text-muted">
            <Footprints
              aria-hidden="true"
              className="size-4"
              strokeWidth={1.75}
            />
          </span>
          <div className="min-w-0 flex-1">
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
              {effective
                ? effective.name
                : hasShoes
                  ? "No shoe assigned"
                  : "No shoes tracked yet."}
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-muted">
              {!hasShoes
                ? "Add a shoe below to track its mileage and select it for this run."
                : manual
                  ? "Set on this activity"
                  : effective
                    ? describeShoeAuto(effective, unitSystem)
                    : "Choose a shoe or let a rule assign one."}
            </p>

            {effective && effectiveStat ? (
              <div className="mt-2 max-w-[16rem]">
                <div className="flex items-baseline justify-between gap-3 text-[0.68rem] font-medium text-muted">
                  <span className="tnum truncate">
                    {formatShoeDistance(effectiveStat.totalMeters, unitSystem)}{" "}
                    of {formatShoeDistance(effective.alertMeters, unitSystem)}
                  </span>
                  <span className="tnum shrink-0">{statPercent}%</span>
                </div>
                <div
                  role="progressbar"
                  aria-label={`${effective.name} mileage to alert`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={statPercent}
                  className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-container"
                >
                  <span
                    className={cn(
                      "block h-full rounded-full transition-[width] duration-300",
                      STATUS_BAR[effectiveStat.status],
                    )}
                    style={{ width: `${Math.max(statPercent, 2)}%` }}
                  />
                </div>
              </div>
            ) : null}
          </div>
        </div>

        {hasShoes ? (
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
                "h-9 w-auto min-w-40 max-w-full py-0 text-xs",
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
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={formOpen ? closeForm : openForm}
              aria-expanded={formOpen}
              aria-controls="activity-shoe-add-form"
              className="h-9"
            >
              {formOpen ? (
                <X aria-hidden="true" className="size-3.5" strokeWidth={1.9} />
              ) : (
                <Plus aria-hidden="true" className="size-3.5" strokeWidth={2} />
              )}
              {formOpen ? "Close" : "Add shoe"}
            </Button>
          </div>
        ) : null}
      </div>

      {statusMessage ? (
        <p
          role="status"
          className="mt-3 flex items-start gap-1.5 text-xs font-medium text-secondary"
        >
          <Check
            aria-hidden="true"
            className="mt-0.5 size-3.5 shrink-0"
            strokeWidth={2.2}
          />
          <span className="min-w-0 break-words">{statusMessage}</span>
        </p>
      ) : null}

      {formVisible ? (
        <form
          id="activity-shoe-add-form"
          onSubmit={handleAddShoe}
          noValidate
          aria-label="Add a shoe"
          className="mt-3.5 border-t border-outline/70 pt-3.5"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h3 className="text-xs font-semibold text-on-surface">
              {hasShoes ? "Add a shoe" : "Add your first shoe"}
            </h3>
            <p className="text-[0.68rem] text-muted">
              Distances are in {unitSystem === "imperial" ? "miles" : "km"}.
            </p>
          </div>

          <div className="mt-2.5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_8.5rem_8.5rem]">
            <div className="min-w-0">
              <label
                htmlFor="activity-shoe-add-name"
                className={FIELD_LABEL_CLASS}
              >
                Shoe name
              </label>
              <input
                ref={nameInputRef}
                id="activity-shoe-add-name"
                type="text"
                value={draft.name}
                onChange={(event) => updateDraft("name", event.target.value)}
                maxLength={80}
                autoComplete="off"
                placeholder="e.g. Pegasus 41"
                aria-invalid={formError?.field === "name" ? true : undefined}
                className={inputClassName(
                  formError?.field === "name",
                  "mt-1.5 h-9 text-sm",
                )}
              />
            </div>
            <div className="min-w-0">
              <label
                htmlFor="activity-shoe-add-starting"
                className={FIELD_LABEL_CLASS}
              >
                Starting ({unitLabel})
              </label>
              <input
                id="activity-shoe-add-starting"
                type="text"
                inputMode="decimal"
                value={draft.starting}
                onChange={(event) =>
                  updateDraft("starting", event.target.value)
                }
                placeholder="0"
                aria-invalid={
                  formError?.field === "starting" ? true : undefined
                }
                className={inputClassName(
                  formError?.field === "starting",
                  "tnum mt-1.5 h-9 text-sm",
                )}
              />
            </div>
            <div className="min-w-0">
              <label
                htmlFor="activity-shoe-add-alert"
                className={FIELD_LABEL_CLASS}
              >
                Alert at ({unitLabel})
              </label>
              <input
                id="activity-shoe-add-alert"
                type="text"
                inputMode="decimal"
                value={draft.alert}
                onChange={(event) => updateDraft("alert", event.target.value)}
                placeholder={unitSystem === "imperial" ? "400" : "650"}
                aria-invalid={formError?.field === "alert" ? true : undefined}
                className={inputClassName(
                  formError?.field === "alert",
                  "tnum mt-1.5 h-9 text-sm",
                )}
              />
            </div>
          </div>

          {formError ? (
            <InlineAlert tone="error" className="mt-3">
              {formError.message}
            </InlineAlert>
          ) : null}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button type="submit" size="sm">
              <Plus aria-hidden="true" className="size-3.5" strokeWidth={2} />
              Add shoe
            </Button>
            {hasShoes ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={closeForm}
              >
                Cancel
              </Button>
            ) : null}
            <p className="text-[0.68rem] leading-relaxed text-muted">
              New shoes count every matching run automatically.
            </p>
          </div>
        </form>
      ) : null}
    </section>
  );
}
