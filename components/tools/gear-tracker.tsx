"use client";

import { useMemo, useState } from "react";
import { BellRing, Check, Package, Plus, TriangleAlert } from "lucide-react";
import { GearActivityList } from "@/components/tools/gear/gear-activity-list";
import { GearCard } from "@/components/tools/gear/gear-card";
import { GearForm } from "@/components/tools/gear/gear-form";
import { Button } from "@/components/ui/button";
import { GearKindIcon } from "@/components/ui/gear-mark";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { useGear, useRecentGearActivities } from "@/hooks/use-gear";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import {
  GEAR_KINDS,
  computeGearStats,
  countGearActivities,
  defaultGearDraft,
  formatGearDistance,
  gearKindLabel,
  gearToDraft,
  type Gear,
  type GearDraft,
  type GearInput,
  type GearKind,
} from "@/lib/gear";

type KindFilter = "all" | GearKind;
type FormSeed = { key: number; draft: GearDraft };

/**
 * Gear tracker: shoes, bikes, and other gear with mileage, alert rules, and
 * per-activity choices. The add/edit form, gear cards, and recent activity
 * list live in their own components.
 */
export function GearTracker() {
  const { state, addGear, updateGear, deleteGear, setActivityGear } = useGear();
  const hasGear = state.gear.length > 0;
  const { activities, isPending, isError, error, isFetching, refetch } =
    useRecentGearActivities(hasGear);
  const unitSystem = useUnitSystem();
  const todayKey = useTodayKey();

  const stats = useMemo(
    () =>
      computeGearStats(state.gear, state.assignments, activities, {
        today: todayKey,
      }),
    [state.gear, state.assignments, activities, todayKey],
  );
  const countedActivities = useMemo(
    () =>
      countGearActivities(state.gear, state.assignments, activities, {
        today: todayKey,
      }),
    [state.gear, state.assignments, activities, todayKey],
  );

  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  const [form, setForm] = useState<FormSeed | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const presentKinds = useMemo(
    () =>
      GEAR_KINDS.filter((kind) =>
        state.gear.some((item) => item.kind === kind),
      ),
    [state.gear],
  );
  const activeFilter: KindFilter =
    kindFilter === "all" || presentKinds.includes(kindFilter)
      ? kindFilter
      : "all";
  const visibleKinds = activeFilter === "all" ? presentKinds : [activeFilter];
  const filterOptions: readonly { value: KindFilter; label: string }[] = [
    { value: "all", label: `All (${state.gear.length})` },
    ...presentKinds.map((kind) => ({
      value: kind as KindFilter,
      label: `${gearKindLabel(kind)} (${state.gear.filter((item) => item.kind === kind).length})`,
    })),
  ];

  const alertGear = state.gear.filter(
    (item) => stats[item.id]?.status === "alert",
  );
  const nearGear = state.gear.filter(
    (item) => stats[item.id]?.status === "near",
  );

  function openForm(draft: GearDraft) {
    setStatusMessage(null);
    setConfirmDeleteId(null);
    setForm((previous) => ({
      key: (previous?.key ?? 0) + 1,
      draft,
    }));
    window.setTimeout(() => {
      document
        .getElementById("gear-form")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
      document.getElementById("gear-name")?.focus({ preventScroll: true });
    }, 0);
  }

  function openAdd() {
    const kind: GearKind = activeFilter === "all" ? "shoes" : activeFilter;
    openForm({ id: null, ...defaultGearDraft(kind, unitSystem) });
  }

  function openEdit(item: Gear) {
    openForm(gearToDraft(item, unitSystem));
  }

  function handleSaved(draft: GearDraft, input: GearInput) {
    if (draft.id) {
      updateGear(draft.id, input);
      setStatusMessage(`Updated ${input.name}.`);
    } else {
      addGear(input);
      setStatusMessage(`Added ${input.name}.`);
    }
    setForm(null);
  }

  function handleDelete(item: Gear) {
    deleteGear(item.id);
    setConfirmDeleteId(null);
    if (form?.draft.id === item.id) setForm(null);
    setStatusMessage(`Deleted ${item.name}.`);
  }

  return (
    <div className="space-y-6">
      <section aria-labelledby="gear-tracker-heading" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="gear-tracker-heading"
              className="display-title text-[1.35rem] text-on-surface"
            >
              Gear mileage
            </h2>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
              Add each pair of shoes, bike, or other gear you train with. Track
              mileage from your activities, choose which runs or rides count
              automatically, and get an alert at your set mileage.
            </p>
          </div>
          <Button size="sm" onClick={openAdd} disabled={form !== null}>
            <Plus aria-hidden="true" className="size-3.5" strokeWidth={2} />
            Add gear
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

        {alertGear.length > 0 || nearGear.length > 0 ? (
          <div className="space-y-2">
            {alertGear.map((item) => {
              const stat = stats[item.id];
              if (!stat) return null;
              return (
                <div
                  key={item.id}
                  role="status"
                  className="flex items-start gap-2.5 rounded-xl border border-[color-mix(in_oklab,var(--error)_35%,transparent)] bg-error-container/50 px-4 py-3 text-sm text-on-error-container"
                >
                  <TriangleAlert
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0"
                    strokeWidth={1.9}
                  />
                  <p className="min-w-0 leading-relaxed">
                    <span className="font-semibold">{item.name}</span> reached
                    its alert mileage (
                    {formatGearDistance(stat.totalMeters, unitSystem)} of{" "}
                    {formatGearDistance(item.alertMeters, unitSystem)}). Time to
                    replace it or raise the alert.
                  </p>
                </div>
              );
            })}
            {nearGear.map((item) => {
              const stat = stats[item.id];
              if (!stat) return null;
              return (
                <div
                  key={item.id}
                  role="status"
                  className="flex items-start gap-2.5 rounded-xl border border-[color-mix(in_oklab,var(--primary)_30%,transparent)] bg-primary-container/30 px-4 py-3 text-sm text-on-surface"
                >
                  <BellRing
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0 text-primary"
                    strokeWidth={1.9}
                  />
                  <p className="min-w-0 leading-relaxed">
                    <span className="font-semibold">{item.name}</span> is at{" "}
                    {Math.round(stat.progress * 100)}% of its alert mileage (
                    {formatGearDistance(stat.totalMeters, unitSystem)} of{" "}
                    {formatGearDistance(item.alertMeters, unitSystem)}).
                  </p>
                </div>
              );
            })}
          </div>
        ) : null}

        {hasGear ? (
          <dl className="grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-outline bg-surface px-4 py-3 shadow-panel">
              <dt className="text-xs font-medium text-muted">Gear</dt>
              <dd className="display-number tnum mt-1 text-lg text-on-surface">
                {state.gear.length}
              </dd>
            </div>
            <div className="rounded-xl border border-outline bg-surface px-4 py-3 shadow-panel">
              <dt className="text-xs font-medium text-muted">
                Activities counted
              </dt>
              <dd className="display-number tnum mt-1 text-lg text-on-surface">
                {countedActivities}
              </dd>
            </div>
            <div className="rounded-xl border border-outline bg-surface px-4 py-3 shadow-panel">
              <dt className="text-xs font-medium text-muted">Alerts</dt>
              <dd className="display-number tnum mt-1 text-lg text-on-surface">
                {alertGear.length > 0
                  ? `${alertGear.length} reached`
                  : nearGear.length > 0
                    ? `${nearGear.length} near`
                    : "None"}
              </dd>
            </div>
          </dl>
        ) : null}

        {presentKinds.length > 1 ? (
          <div className="flex flex-wrap items-center gap-2">
            <span
              id="gear-filter-label"
              className="text-xs font-medium text-muted"
            >
              Show
            </span>
            <SegmentedControl<KindFilter>
              name="gearKindFilter"
              labelledBy="gear-filter-label"
              value={activeFilter}
              options={filterOptions}
              onChange={setKindFilter}
            />
          </div>
        ) : null}
      </section>

      {form ? (
        <GearForm
          key={form.key}
          seed={form.draft}
          unitSystem={unitSystem}
          onSave={handleSaved}
          onClose={() => setForm(null)}
        />
      ) : null}

      {hasGear ? (
        <section aria-labelledby="gear-cards-heading" className="space-y-4">
          <h2 id="gear-cards-heading" className="sr-only">
            Your gear
          </h2>
          {visibleKinds.map((kind) => {
            const items = state.gear.filter((item) => item.kind === kind);
            if (items.length === 0) return null;
            return (
              <div key={kind} className="space-y-2.5">
                <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.09em] text-muted">
                  <GearKindIcon kind={kind} className="size-3.5" />
                  {gearKindLabel(kind)}
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  {items.map((item) => {
                    const stat = stats[item.id];
                    if (!stat) return null;
                    return (
                      <GearCard
                        key={item.id}
                        item={item}
                        stat={stat}
                        confirming={confirmDeleteId === item.id}
                        unitSystem={unitSystem}
                        onEdit={() => openEdit(item)}
                        onAskDelete={() => setConfirmDeleteId(item.id)}
                        onCancelDelete={() => setConfirmDeleteId(null)}
                        onDelete={() => handleDelete(item)}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}
        </section>
      ) : null}

      {!hasGear && !form ? (
        <section
          aria-labelledby="gear-empty-heading"
          className="rounded-xl border border-dashed border-outline-strong bg-surface px-5 py-8 text-center shadow-panel"
        >
          <span className="mx-auto grid size-11 place-items-center rounded-xl bg-surface-container text-muted">
            <Package aria-hidden="true" className="size-5" strokeWidth={1.75} />
          </span>
          <h2
            id="gear-empty-heading"
            className="display-title mt-3 text-[1.15rem] text-on-surface"
          >
            Track your gear mileage
          </h2>
          <p className="mx-auto mt-1 max-w-lg text-sm leading-relaxed text-muted">
            Add shoes, a bike, or other gear with its starting mileage and alert
            mileage. Shoes count runs, bikes count rides, and you can add any
            gear to an activity by hand.
          </p>
          <div className="mt-4">
            <Button size="sm" onClick={openAdd}>
              <Plus aria-hidden="true" className="size-3.5" strokeWidth={2} />
              Add your first gear
            </Button>
          </div>
        </section>
      ) : null}

      {hasGear ? (
        <GearActivityList
          gear={state.gear}
          assignments={state.assignments}
          activities={activities}
          unitSystem={unitSystem}
          isPending={isPending}
          isError={isError}
          error={error}
          isFetching={isFetching}
          onRefresh={() => void refetch()}
          onSetActivityGear={setActivityGear}
        />
      ) : null}

      <p className="text-xs leading-relaxed text-muted">
        Gear, rules, and manual choices are stored in this browser. Activities
        from the last year are counted toward mileage. Automatic rules pick one
        item for an activity; add more by hand to split the distance evenly.
      </p>
    </div>
  );
}
