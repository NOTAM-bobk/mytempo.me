"use client";

import {
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { Bike, Check, Footprints, Package, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  GEAR_KIND_OPTIONS,
  GearKindIcon,
  GearProgressBar,
} from "@/components/ui/gear-mark";
import { InlineAlert } from "@/components/ui/inline-alert";
import { inputClassName } from "@/components/ui/secret-input";
import { useGear, useRecentGearActivities } from "@/hooks/use-gear";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import {
  buildQuickGearInput,
  computeGearStats,
  defaultAlertDistance,
  defaultKindForActivity,
  defaultQuickGearDraft,
  describeGearAuto,
  formatGearDistance,
  gearKindLabel,
  isManualAssignment,
  resolveGearForActivity,
  type GearActivity,
  type GearKind,
  type QuickGearDraftValues,
} from "@/lib/gear";
import { getSportGroup } from "@/lib/sports";
import { distanceUnitLabel } from "@/lib/units";

type QuickFormError = { message: string; field?: string };

const FIELD_LABEL_CLASS = "block text-xs font-medium text-on-surface";

/**
 * Gear picker shown on an activity page. It shows the shoe, bike, or other
 * gear that counts for the activity, with mileage so far. More than one item
 * can be added to the same activity; the distance is then split evenly.
 * Manual choices override automatic rules. New gear can be added right here.
 */
export function ActivityGearCard({
  activity,
}: {
  activity: GearActivity & { id: string; name: string };
}) {
  const { state, addGear, setActivityGear } = useGear();
  const unitSystem = useUnitSystem();
  const unitLabel = distanceUnitLabel(unitSystem);
  const todayKey = useTodayKey();
  const { gear, assignments } = state;
  const hasGear = gear.length > 0;

  const {
    activities,
    isPending: activitiesPending,
    isError: activitiesError,
  } = useRecentGearActivities(hasGear);

  const resolved = resolveGearForActivity(gear, assignments, activity);
  const resolvedIds = resolved.map((item) => item.id);
  const manual = isManualAssignment(assignments, activity.id);

  const stats = useMemo(
    () =>
      hasGear
        ? computeGearStats(gear, assignments, activities, { today: todayKey })
        : null,
    [assignments, activities, gear, hasGear, todayKey],
  );

  const group = getSportGroup(activity.type);
  const SportIcon = group === "ride" ? Bike : group === "run" ? Footprints : Package;

  const nameInputRef = useRef<HTMLInputElement>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<QuickGearDraftValues>(() =>
    defaultQuickGearDraft(defaultKindForActivity(activity), unitSystem),
  );
  const [formError, setFormError] = useState<QuickFormError | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // With no gear yet the add form is always shown, so the athlete can start
  // tracking from the activity itself.
  const formVisible = !hasGear || formOpen;

  function updateDraft<K extends keyof QuickGearDraftValues>(
    field: K,
    value: QuickGearDraftValues[K],
  ) {
    setDraft((previous) => ({ ...previous, [field]: value }));
    setFormError((previous) =>
      previous?.field === field ? null : previous,
    );
  }

  function changeDraftKind(kind: GearKind) {
    setDraft((previous) => ({
      ...previous,
      kind,
      alert: defaultAlertDistance(kind, unitSystem),
    }));
    setFormError(null);
  }

  function openForm() {
    setDraft(defaultQuickGearDraft(defaultKindForActivity(activity), unitSystem));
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
    setDraft(defaultQuickGearDraft(defaultKindForActivity(activity), unitSystem));
  }

  function handleAddExisting(event: ChangeEvent<HTMLSelectElement>) {
    const value = event.target.value;
    setStatusMessage(null);
    if (!value) return;
    if (value === "__none__") {
      setActivityGear(activity.id, []);
      return;
    }
    setActivityGear(activity.id, [...resolvedIds, value]);
  }

  function removeFromActivity(gearId: string) {
    setStatusMessage(null);
    setActivityGear(
      activity.id,
      resolvedIds.filter((id) => id !== gearId),
    );
  }

  function handleAddGear(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const built = buildQuickGearInput(draft, unitSystem);
    if (!built.ok) {
      setFormError({ message: built.error, field: built.field });
      return;
    }
    const item = addGear(built.input);
    // Give the new item to this activity at once, next to anything already on it.
    setActivityGear(activity.id, [...resolvedIds, item.id]);
    setFormError(null);
    setStatusMessage(`Added ${item.name} and selected it for this activity.`);
    setFormOpen(false);
    setDraft(defaultQuickGearDraft(defaultKindForActivity(activity), unitSystem));
  }

  const addable = gear.filter((item) => !resolvedIds.includes(item.id));

  return (
    <section
      aria-labelledby="activity-gear-heading"
      className="rounded-xl border border-outline bg-surface px-4 py-3.5 shadow-panel sm:px-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 basis-60 items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface-container text-muted">
            <SportIcon aria-hidden="true" className="size-4" strokeWidth={1.75} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <h2
                id="activity-gear-heading"
                className="text-xs font-medium text-muted"
              >
                Gear
              </h2>
              {manual ? (
                <span className="rounded-full bg-primary-container/50 px-1.5 py-0.5 text-[0.62rem] font-semibold uppercase tracking-wide text-on-primary-container">
                  Manual
                </span>
              ) : null}
            </div>

            {resolved.length === 0 ? (
              <>
                <p className="mt-0.5 break-words text-sm font-semibold text-on-surface">
                  {hasGear ? "No gear assigned" : "No gear tracked yet."}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted">
                  {!hasGear
                    ? "Add a shoe, a bike, or other gear below to track its mileage and select it for this activity."
                    : manual
                      ? "Set to no gear on this activity."
                      : "No automatic rule matches this activity. Add gear below."}
                </p>
              </>
            ) : (
              <ul className="mt-1.5 space-y-2.5">
                {resolved.map((item) => {
                  const stat = stats?.[item.id] ?? null;
                  const showStat = stat && !activitiesPending && !activitiesError;
                  const percent = showStat
                    ? Math.min(100, Math.max(0, Math.round(stat.progress * 100)))
                    : 0;
                  return (
                    <li key={item.id} className="min-w-0">
                      <div className="flex items-center gap-2">
                        <GearKindIcon
                          kind={item.kind}
                          className="size-3.5 shrink-0 text-muted"
                        />
                        <span className="min-w-0 flex-1 break-words text-sm font-semibold text-on-surface">
                          {item.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeFromActivity(item.id)}
                          aria-label={`Remove ${item.name} from this activity`}
                          className="grid size-6 shrink-0 place-items-center rounded-md text-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          <X aria-hidden="true" className="size-3.5" strokeWidth={2} />
                        </button>
                      </div>
                      {showStat ? (
                        <div className="mt-1 max-w-[18rem]">
                          <div className="flex items-baseline justify-between gap-3 text-[0.68rem] font-medium text-muted">
                            <span className="tnum truncate">
                              {formatGearDistance(stat.totalMeters, unitSystem)} of{" "}
                              {formatGearDistance(item.alertMeters, unitSystem)}
                            </span>
                            <span className="tnum shrink-0">{percent}%</span>
                          </div>
                          <GearProgressBar
                            name={item.name}
                            percent={percent}
                            status={stat.status}
                            className="mt-1"
                          />
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}

            <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-muted">
              {resolved.length > 1
                ? "Distance is split evenly across this gear. "
                : ""}
              {manual
                ? "Set on this activity."
                : resolved[0]
                  ? `${describeGearAuto(resolved[0], unitSystem)}.`
                  : hasGear
                    ? "Automatic rules count shoes on runs and bikes on rides."
                    : "New shoes count every run and new bikes count every ride."}
            </p>
          </div>
        </div>

        {hasGear ? (
          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            <label htmlFor="activity-gear-add-select" className="sr-only">
              Add gear to this activity
            </label>
            <select
              id="activity-gear-add-select"
              value=""
              onChange={handleAddExisting}
              disabled={addable.length === 0 && manual}
              className={inputClassName(
                false,
                "h-9 w-auto min-w-36 max-w-full py-0 text-xs",
              )}
            >
              <option value="">Add gear…</option>
              {addable.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} · {gearKindLabel(item.kind)}
                </option>
              ))}
              {resolvedIds.length > 0 && !manual ? (
                <option value="__none__">No gear</option>
              ) : null}
            </select>
            {manual ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setStatusMessage(null);
                  setActivityGear(activity.id, undefined);
                }}
                className="h-9"
              >
                Use auto
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={formOpen ? closeForm : openForm}
              aria-expanded={formOpen}
              aria-controls="activity-gear-add-form"
              className="h-9"
            >
              {formOpen ? (
                <X aria-hidden="true" className="size-3.5" strokeWidth={1.9} />
              ) : (
                <Plus aria-hidden="true" className="size-3.5" strokeWidth={2} />
              )}
              {formOpen ? "Close" : "New gear"}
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
          id="activity-gear-add-form"
          onSubmit={handleAddGear}
          noValidate
          aria-label="Add gear"
          className="mt-3.5 border-t border-outline/70 pt-3.5"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h3 className="text-xs font-semibold text-on-surface">
              {hasGear ? "New gear" : "Add your first gear"}
            </h3>
            <p className="text-[0.68rem] text-muted">
              Distances are in {unitSystem === "imperial" ? "miles" : "km"}.
            </p>
          </div>

          <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <label htmlFor="activity-gear-add-name" className={FIELD_LABEL_CLASS}>
                Name
              </label>
              <input
                ref={nameInputRef}
                id="activity-gear-add-name"
                type="text"
                value={draft.name}
                onChange={(event) => updateDraft("name", event.target.value)}
                maxLength={80}
                autoComplete="off"
                placeholder={
                  draft.kind === "bike"
                    ? "e.g. Canyon Endurace"
                    : draft.kind === "shoes"
                      ? "e.g. Pegasus 41"
                      : "e.g. Blue wetsuit"
                }
                aria-invalid={formError?.field === "name" ? true : undefined}
                className={inputClassName(
                  formError?.field === "name",
                  "mt-1.5 h-9 text-sm",
                )}
              />
            </div>
            <div className="min-w-0">
              <label htmlFor="activity-gear-add-kind" className={FIELD_LABEL_CLASS}>
                Type
              </label>
              <select
                id="activity-gear-add-kind"
                value={draft.kind}
                onChange={(event) =>
                  changeDraftKind(event.target.value as GearKind)
                }
                className={inputClassName(false, "mt-1.5 h-9 text-sm")}
              >
                {GEAR_KIND_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-0">
              <label
                htmlFor="activity-gear-add-starting"
                className={FIELD_LABEL_CLASS}
              >
                Starting ({unitLabel})
              </label>
              <input
                id="activity-gear-add-starting"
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
              <label htmlFor="activity-gear-add-alert" className={FIELD_LABEL_CLASS}>
                Alert at ({unitLabel})
              </label>
              <input
                id="activity-gear-add-alert"
                type="text"
                inputMode="decimal"
                value={draft.alert}
                onChange={(event) => updateDraft("alert", event.target.value)}
                placeholder={defaultAlertDistance(draft.kind, unitSystem)}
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
              Add gear
            </Button>
            {hasGear ? (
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
              New shoes count every run and new bikes count every ride.
            </p>
          </div>
        </form>
      ) : null}
    </section>
  );
}
