"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  BellRing,
  Check,
  Footprints,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  TriangleAlert,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { inputClassName } from "@/components/ui/secret-input";
import { Skeleton } from "@/components/ui/skeleton";
import { useRecentRunActivities, useShoes } from "@/hooks/use-shoes";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import { getActivityDateKey } from "@/lib/calendar";
import { formatDayShort } from "@/lib/calendar-format";
import {
  autoAssignShoe,
  buildShoeInput,
  computeShoeStats,
  describeShoeAuto,
  formatShoeDistance,
  isManualAssignment,
  paceSecondsToInput,
  perKmPaceToDisplay,
  shoeDistanceInput,
  type Shoe,
  type ShoePaceRule,
  type ShoeStat,
} from "@/lib/shoes";
import {
  distanceUnitLabel,
  formatDistanceShort,
  formatPace,
} from "@/lib/units";
import { cn } from "@/lib/utils";

type Draft = {
  id: string | null;
  name: string;
  starting: string;
  alert: string;
  autoAssign: boolean;
  paceRule: ShoePaceRule;
  pace: string;
};

type FormError = { message: string; field?: string };

const STATUS_LABEL: Record<ShoeStat["status"], string> = {
  ok: "On track",
  near: "Near alert",
  alert: "Alert",
};

const STATUS_PILL: Record<ShoeStat["status"], string> = {
  ok: "bg-secondary-container/60 text-on-secondary-container",
  near: "bg-primary-container text-on-primary-container",
  alert: "bg-error-container text-on-error-container",
};

const STATUS_BAR: Record<ShoeStat["status"], string> = {
  ok: "bg-secondary",
  near: "bg-primary",
  alert: "bg-error",
};

const labelClassName = "block text-sm font-medium text-on-surface";
const fieldHintClassName = "mt-1.5 text-xs text-muted";

export function ShoeTracker() {
  const { state, addShoe, updateShoe, deleteShoe, setActivityShoe } = useShoes();
  const hasShoes = state.shoes.length > 0;
  const {
    activities: runs,
    isPending,
    isError,
    error,
    isFetching,
    refetch,
  } = useRecentRunActivities(hasShoes);
  const unitSystem = useUnitSystem();
  const todayKey = useTodayKey();
  const unitLabel = distanceUnitLabel(unitSystem);

  const stats = useMemo(
    () =>
      computeShoeStats(state.shoes, state.assignments, runs, {
        today: todayKey,
      }),
    [state.shoes, state.assignments, runs, todayKey],
  );

  const [draft, setDraft] = useState<Draft | null>(null);
  const [formError, setFormError] = useState<FormError | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const alertShoes = state.shoes.filter(
    (shoe) => stats[shoe.id]?.status === "alert",
  );
  const nearShoes = state.shoes.filter(
    (shoe) => stats[shoe.id]?.status === "near",
  );
  const totalRunsCounted = state.shoes.reduce(
    (sum, shoe) => sum + (stats[shoe.id]?.activityCount ?? 0),
    0,
  );

  function openAdd() {
    setFormError(null);
    setStatusMessage(null);
    setConfirmDeleteId(null);
    setDraft({
      id: null,
      name: "",
      starting: "0",
      alert: unitSystem === "imperial" ? "400" : "650",
      autoAssign: true,
      paceRule: "any",
      pace: "",
    });
    window.setTimeout(() => {
      document
        .getElementById("shoe-form")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
      document.getElementById("shoe-name")?.focus({ preventScroll: true });
    }, 0);
  }

  function openEdit(shoe: Shoe) {
    setFormError(null);
    setStatusMessage(null);
    setConfirmDeleteId(null);
    setDraft({
      id: shoe.id,
      name: shoe.name,
      starting: shoeDistanceInput(shoe.startingMeters, unitSystem),
      alert: shoeDistanceInput(shoe.alertMeters, unitSystem),
      autoAssign: shoe.autoAssign,
      paceRule: shoe.paceRule,
      pace:
        shoe.paceRule !== "any" && shoe.paceSecondsPerKm !== null
          ? paceSecondsToInput(
              perKmPaceToDisplay(shoe.paceSecondsPerKm, unitSystem),
            )
          : "",
    });
    window.setTimeout(() => {
      document
        .getElementById("shoe-form")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
      document.getElementById("shoe-name")?.focus({ preventScroll: true });
    }, 0);
  }

  function closeDraft() {
    setDraft(null);
    setFormError(null);
  }

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;
    const result = buildShoeInput(
      {
        name: draft.name,
        starting: draft.starting,
        alert: draft.alert,
        autoAssign: draft.autoAssign,
        paceRule: draft.paceRule,
        pace: draft.pace,
      },
      unitSystem,
    );
    if (!result.ok) {
      setFormError({ message: result.error, field: result.field });
      return;
    }
    if (draft.id) {
      updateShoe(draft.id, result.input);
      setStatusMessage(`Updated ${result.input.name}.`);
    } else {
      addShoe(result.input);
      setStatusMessage(`Added ${result.input.name}.`);
    }
    setDraft(null);
    setFormError(null);
  }

  function handleDelete(shoe: Shoe) {
    deleteShoe(shoe.id);
    setConfirmDeleteId(null);
    if (draft?.id === shoe.id) setDraft(null);
    setStatusMessage(`Deleted ${shoe.name}.`);
  }

  return (
    <div className="space-y-6">
      <section aria-labelledby="shoe-tracker-heading" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="shoe-tracker-heading"
              className="display-title text-[1.35rem] text-on-surface"
            >
              Shoe mileage
            </h2>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
              Add each pair you run in. Track mileage from your running
              activities, pick a pace rule for each shoe, and get an alert at
              your set mileage.
            </p>
          </div>
          <Button size="sm" onClick={openAdd} disabled={draft !== null}>
            <Plus aria-hidden="true" className="size-3.5" strokeWidth={2} />
            Add shoe
          </Button>
        </div>

        {statusMessage ? (
          <p
            role="status"
            className="flex items-center gap-2 rounded-lg border border-[color-mix(in_oklab,var(--data)_30%,transparent)] bg-surface px-3.5 py-2.5 text-sm text-on-surface"
          >
            <Check
              aria-hidden="true"
              className="size-4 shrink-0 text-secondary"
              strokeWidth={2}
            />
            {statusMessage}
          </p>
        ) : null}

        {alertShoes.length > 0 || nearShoes.length > 0 ? (
          <div className="space-y-2">
            {alertShoes.map((shoe) => {
              const stat = stats[shoe.id];
              if (!stat) return null;
              return (
                <div
                  key={shoe.id}
                  role="status"
                  className="flex items-start gap-2.5 rounded-xl border border-[color-mix(in_oklab,var(--error)_35%,transparent)] bg-error-container/50 px-4 py-3 text-sm text-on-error-container"
                >
                  <TriangleAlert
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0"
                    strokeWidth={1.9}
                  />
                  <p className="min-w-0 leading-relaxed">
                    <span className="font-semibold">{shoe.name}</span> reached
                    its alert mileage ({formatShoeDistance(stat.totalMeters, unitSystem)}{" "}
                    of {formatShoeDistance(shoe.alertMeters, unitSystem)}). Time
                    to rotate or raise the alert.
                  </p>
                </div>
              );
            })}
            {nearShoes.map((shoe) => {
              const stat = stats[shoe.id];
              if (!stat) return null;
              return (
                <div
                  key={shoe.id}
                  role="status"
                  className="flex items-start gap-2.5 rounded-xl border border-[color-mix(in_oklab,var(--primary)_30%,transparent)] bg-primary-container/30 px-4 py-3 text-sm text-on-surface"
                >
                  <BellRing
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0 text-primary"
                    strokeWidth={1.9}
                  />
                  <p className="min-w-0 leading-relaxed">
                    <span className="font-semibold">{shoe.name}</span> is at{" "}
                    {Math.round(stat.progress * 100)}% of its alert mileage (
                    {formatShoeDistance(stat.totalMeters, unitSystem)} of{" "}
                    {formatShoeDistance(shoe.alertMeters, unitSystem)}).
                  </p>
                </div>
              );
            })}
          </div>
        ) : null}

        {hasShoes ? (
          <dl className="grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-outline bg-surface px-4 py-3 shadow-panel">
              <dt className="text-xs font-medium text-muted">Shoes</dt>
              <dd className="display-number tnum mt-1 text-lg text-on-surface">
                {state.shoes.length}
              </dd>
            </div>
            <div className="rounded-xl border border-outline bg-surface px-4 py-3 shadow-panel">
              <dt className="text-xs font-medium text-muted">Runs counted</dt>
              <dd className="display-number tnum mt-1 text-lg text-on-surface">
                {totalRunsCounted}
              </dd>
            </div>
            <div className="rounded-xl border border-outline bg-surface px-4 py-3 shadow-panel">
              <dt className="text-xs font-medium text-muted">Alerts</dt>
              <dd className="display-number tnum mt-1 text-lg text-on-surface">
                {alertShoes.length > 0
                  ? `${alertShoes.length} reached`
                  : nearShoes.length > 0
                    ? `${nearShoes.length} near`
                    : "None"}
              </dd>
            </div>
          </dl>
        ) : null}
      </section>

      {draft ? (
        <section
          id="shoe-form"
          aria-labelledby="shoe-form-heading"
          className="scroll-mt-20 rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2
                id="shoe-form-heading"
                className="display-title text-[1.35rem] text-on-surface"
              >
                {draft.id ? "Edit shoe" : "Add shoe"}
              </h2>
              <p className={fieldHintClassName}>
                Distances are in {unitSystem === "imperial" ? "miles" : "kilometres"}.
              </p>
            </div>
            <button
              type="button"
              onClick={closeDraft}
              aria-label="Close shoe form"
              className="grid size-9 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </div>

          <form onSubmit={handleSave} noValidate className="mt-5 space-y-5">
            <div>
              <label htmlFor="shoe-name" className={labelClassName}>
                Shoe name
              </label>
              <input
                id="shoe-name"
                type="text"
                value={draft.name}
                onChange={(event) =>
                  setDraft({ ...draft, name: event.target.value })
                }
                maxLength={80}
                placeholder="Pegasus 41 — daily trainer"
                aria-invalid={
                  formError?.field === "name" ? true : undefined
                }
                className={inputClassName(
                  formError?.field === "name",
                  "mt-1.5",
                )}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="shoe-starting" className={labelClassName}>
                  Starting mileage ({unitLabel})
                </label>
                <input
                  id="shoe-starting"
                  type="text"
                  inputMode="decimal"
                  value={draft.starting}
                  onChange={(event) =>
                    setDraft({ ...draft, starting: event.target.value })
                  }
                  placeholder="0"
                  aria-invalid={
                    formError?.field === "starting" ? true : undefined
                  }
                  className={inputClassName(
                    formError?.field === "starting",
                    "mt-1.5",
                  )}
                />
                <p className={fieldHintClassName}>
                  Distance already on the shoe before today.
                </p>
              </div>
              <div>
                <label htmlFor="shoe-alert" className={labelClassName}>
                  Alert at mileage ({unitLabel})
                </label>
                <input
                  id="shoe-alert"
                  type="text"
                  inputMode="decimal"
                  value={draft.alert}
                  onChange={(event) =>
                    setDraft({ ...draft, alert: event.target.value })
                  }
                  placeholder={unitSystem === "imperial" ? "400" : "650"}
                  aria-invalid={
                    formError?.field === "alert" ? true : undefined
                  }
                  className={inputClassName(
                    formError?.field === "alert",
                    "mt-1.5",
                  )}
                />
                <p className={fieldHintClassName}>
                  You get an alert when total mileage reaches this value.
                </p>
              </div>
            </div>

            <fieldset className="space-y-3 rounded-lg border border-outline bg-surface-muted/40 p-4">
              <legend className="px-1 text-sm font-medium text-on-surface">
                Automatic counting
              </legend>
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={draft.autoAssign}
                  onChange={(event) =>
                    setDraft({ ...draft, autoAssign: event.target.checked })
                  }
                  className="mt-0.5 accent-[var(--primary)]"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-on-surface">
                    Count every matching running activity
                  </span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-muted">
                    New runs join this shoe automatically. Manual choices on an
                    activity always win.
                  </span>
                </span>
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="shoe-pace-rule" className={labelClassName}>
                    Pace rule
                  </label>
                  <select
                    id="shoe-pace-rule"
                    value={draft.paceRule}
                    onChange={(event) => {
                      const paceRule = event.target.value as ShoePaceRule;
                      setDraft({
                        ...draft,
                        paceRule,
                        pace:
                          paceRule !== "any" && !draft.pace
                            ? unitSystem === "imperial"
                              ? "8:00"
                              : "5:00"
                            : draft.pace,
                      });
                    }}
                    className={inputClassName(false, "mt-1.5")}
                  >
                    <option value="any">Every run (any pace)</option>
                    <option value="faster">Only runs faster than</option>
                    <option value="slower">Only runs slower than</option>
                  </select>
                </div>
                {draft.paceRule !== "any" ? (
                  <div>
                    <label htmlFor="shoe-pace" className={labelClassName}>
                      Pace threshold (per {unitLabel})
                    </label>
                    <input
                      id="shoe-pace"
                      type="text"
                      inputMode="decimal"
                      value={draft.pace}
                      onChange={(event) =>
                        setDraft({ ...draft, pace: event.target.value })
                      }
                      placeholder={unitSystem === "imperial" ? "8:00" : "5:00"}
                      aria-invalid={
                        formError?.field === "pace" ? true : undefined
                      }
                      className={inputClassName(
                        formError?.field === "pace",
                        "mt-1.5",
                      )}
                    />
                    <p className={fieldHintClassName}>
                      Use min:sec, like{" "}
                      {unitSystem === "imperial" ? "8:00" : "5:00"}.
                    </p>
                  </div>
                ) : null}
              </div>
            </fieldset>

            {formError ? (
              <InlineAlert tone="error">{formError.message}</InlineAlert>
            ) : null}

            <div className="flex flex-wrap items-center gap-2 border-t border-outline pt-4">
              <Button type="submit" size="md">
                {draft.id ? "Save shoe" : "Add shoe"}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="md"
                onClick={closeDraft}
              >
                Cancel
              </Button>
            </div>
          </form>
        </section>
      ) : null}

      {hasShoes ? (
        <section aria-labelledby="shoe-cards-heading" className="space-y-3">
          <h2 id="shoe-cards-heading" className="sr-only">
            Your shoes
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {state.shoes.map((shoe) => {
              const stat = stats[shoe.id];
              if (!stat) return null;
              const percent = Math.min(
                100,
                Math.max(0, Math.round(stat.progress * 100)),
              );
              const confirming = confirmDeleteId === shoe.id;
              return (
                <article
                  key={shoe.id}
                  className="rounded-xl border border-outline bg-surface p-4 shadow-panel sm:p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface-container text-muted">
                        <Footprints
                          aria-hidden="true"
                          className="size-4"
                          strokeWidth={1.75}
                        />
                      </span>
                      <h3 className="min-w-0 break-words text-[0.95rem] font-semibold text-on-surface">
                        {shoe.name}
                      </h3>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wide",
                        STATUS_PILL[stat.status],
                      )}
                    >
                      {STATUS_LABEL[stat.status]}
                    </span>
                  </div>

                  <div className="mt-4 flex items-baseline gap-2">
                    <p className="display-number tnum text-[1.7rem] leading-none text-on-surface">
                      {formatShoeDistance(stat.totalMeters, unitSystem)}
                    </p>
                    <p className="tnum text-xs text-muted">
                      of {formatShoeDistance(shoe.alertMeters, unitSystem)} alert
                    </p>
                  </div>

                  <div
                    className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-surface-container"
                    role="progressbar"
                    aria-label={`${shoe.name} mileage to alert`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={percent}
                  >
                    <span
                      className={cn(
                        "block h-full rounded-full",
                        STATUS_BAR[stat.status],
                      )}
                      style={{ width: `${Math.max(percent, 2)}%` }}
                    />
                  </div>
                  <p className="tnum mt-1.5 text-xs text-muted">
                    {stat.remainingMeters > 0
                      ? `${formatShoeDistance(stat.remainingMeters, unitSystem)} left before the alert`
                      : `Over the alert by ${formatShoeDistance(Math.abs(stat.remainingMeters), unitSystem)}`}
                  </p>

                  <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-outline/70 pt-3 text-xs">
                    <div className="min-w-0">
                      <dt className="text-muted">Runs counted</dt>
                      <dd className="tnum mt-0.5 font-medium text-on-surface">
                        {stat.activityCount}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-muted">Started at</dt>
                      <dd className="tnum mt-0.5 font-medium text-on-surface">
                        {formatShoeDistance(shoe.startingMeters, unitSystem)}
                      </dd>
                    </div>
                  </dl>
                  <p className="mt-2 text-xs leading-relaxed text-muted">
                    {describeShoeAuto(shoe, unitSystem)}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center gap-1.5">
                    {confirming ? (
                      <>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => handleDelete(shoe)}
                        >
                          Delete shoe
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          Keep
                        </Button>
                      </>
                    ) : (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openEdit(shoe)}
                        >
                          <Pencil
                            aria-hidden="true"
                            className="size-3.5"
                            strokeWidth={1.8}
                          />
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setConfirmDeleteId(shoe.id)}
                        >
                          <Trash2
                            aria-hidden="true"
                            className="size-3.5"
                            strokeWidth={1.8}
                          />
                          Delete
                        </Button>
                      </>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ) : null}

      {!hasShoes && !draft ? (
        <section
          aria-labelledby="shoe-empty-heading"
          className="rounded-xl border border-dashed border-outline-strong bg-surface px-5 py-8 text-center shadow-panel"
        >
          <span className="mx-auto grid size-11 place-items-center rounded-xl bg-surface-container text-muted">
            <Footprints
              aria-hidden="true"
              className="size-5"
              strokeWidth={1.75}
            />
          </span>
          <h2
            id="shoe-empty-heading"
            className="display-title mt-3 text-[1.15rem] text-on-surface"
          >
            Track your shoe mileage
          </h2>
          <p className="mx-auto mt-1 max-w-lg text-sm leading-relaxed text-muted">
            Add a pair with its starting mileage and alert mileage. Choose
            every run, or only runs faster or slower than a set pace. You can
            change the shoe on any run later.
          </p>
          <div className="mt-4">
            <Button size="sm" onClick={openAdd}>
              <Plus aria-hidden="true" className="size-3.5" strokeWidth={2} />
              Add your first shoe
            </Button>
          </div>
        </section>
      ) : null}

      {hasShoes ? (
        <section aria-labelledby="shoe-runs-heading" className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2
                id="shoe-runs-heading"
                className="display-title text-[1.25rem] text-on-surface"
              >
                Recent runs
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                Change the shoe for any run here. Manual choices override the
                pace rule.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void refetch()}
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
              aria-label="Loading runs"
              className="space-y-2 rounded-xl border border-outline bg-surface p-4 shadow-panel"
            >
              <span className="sr-only">Loading recent runs...</span>
              {Array.from({ length: 4 }, (_, index) => (
                <Skeleton key={index} className="h-12 w-full" rounded="lg" />
              ))}
            </div>
          ) : isError ? (
            <InlineAlert tone="error">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <span>
                  Could not load runs.{" "}
                  {error instanceof Error ? error.message : ""}
                </span>
                <button
                  type="button"
                  onClick={() => void refetch()}
                  className="rounded-md text-xs font-medium underline decoration-outline-strong underline-offset-2 hover:decoration-primary"
                >
                  Try again
                </button>
              </div>
            </InlineAlert>
          ) : runs.length === 0 ? (
            <p className="rounded-xl border border-dashed border-outline-strong bg-surface px-4 py-5 text-sm text-muted">
              No running activities in the last year. Sync or upload a run to
              start counting mileage.
            </p>
          ) : (
            <ul className="divide-y divide-outline overflow-hidden rounded-xl border border-outline bg-surface shadow-panel">
              {runs.slice(0, 25).map((activity) => {
                const day = getActivityDateKey(activity);
                const distance =
                  activity.distanceMeters !== null
                    ? formatDistanceShort(activity.distanceMeters, unitSystem)
                    : null;
                const pace =
                  activity.averageSpeedMps !== null
                    ? formatPace(1000 / activity.averageSpeedMps, unitSystem)
                    : null;
                const meta = [
                  day ? formatDayShort(day) : null,
                  distance,
                  pace,
                ].filter(Boolean) as string[];
                const manual = isManualAssignment(
                  state.assignments,
                  activity.id,
                );
                const assignedId = state.assignments[activity.id];
                const auto = autoAssignShoe(state.shoes, activity);
                const selectValue = manual
                  ? assignedId &&
                    state.shoes.some((shoe) => shoe.id === assignedId)
                    ? assignedId
                    : ""
                  : "auto";
                return (
                  <li
                    key={activity.id}
                    className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3"
                  >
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
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {manual ? (
                        <button
                          type="button"
                          onClick={() =>
                            setActivityShoe(activity.id, undefined)
                          }
                          className="rounded-md px-1.5 py-1 text-[0.68rem] font-medium text-muted underline-offset-2 transition-colors hover:text-on-surface hover:underline"
                        >
                          Use auto
                        </button>
                      ) : null}
                      <label
                        htmlFor={`shoe-for-${activity.id}`}
                        className="sr-only"
                      >
                        Shoe for {activity.name}
                      </label>
                      <select
                        id={`shoe-for-${activity.id}`}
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
                        className={inputClassName(false, "h-8 w-auto min-w-36 py-0 text-xs")}
                      >
                        <option value="auto">
                          Auto — {auto ? auto.name : "none"}
                        </option>
                        <option value="">No shoe</option>
                        {state.shoes.map((shoe) => (
                          <option key={shoe.id} value={shoe.id}>
                            {shoe.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}

      <p className="text-xs leading-relaxed text-muted">
        Shoes, rules, and manual choices are stored in this browser. Only
        running activities from the last year are counted toward mileage.
      </p>
    </div>
  );
}
