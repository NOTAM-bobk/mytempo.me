"use client";

import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  GEAR_STATUS_LABEL,
  GEAR_STATUS_PILL,
  GearKindIcon,
  GearProgressBar,
} from "@/components/ui/gear-mark";
import {
  describeGearAuto,
  formatGearDistance,
  type Gear,
  type GearStat,
} from "@/lib/gear";
import type { UnitSystem } from "@/lib/units";
import { cn } from "@/lib/utils";

/** One gear card in the tracker: mileage, alert status, stats, and actions. */
export function GearCard({
  item,
  stat,
  confirming,
  unitSystem,
  onEdit,
  onAskDelete,
  onCancelDelete,
  onDelete,
}: {
  item: Gear;
  stat: GearStat;
  confirming: boolean;
  unitSystem: UnitSystem;
  onEdit: () => void;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onDelete: () => void;
}) {
  const percent = Math.min(100, Math.max(0, Math.round(stat.progress * 100)));

  return (
    <article className="rounded-xl border border-outline bg-surface p-4 shadow-panel sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface-container text-muted">
            <GearKindIcon kind={item.kind} />
          </span>
          <h4 className="min-w-0 break-words text-[0.95rem] font-semibold text-on-surface">
            {item.name}
          </h4>
        </div>
        <span
          className={cn(
            "shrink-0 rounded-full px-2 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wide",
            GEAR_STATUS_PILL[stat.status],
          )}
        >
          {GEAR_STATUS_LABEL[stat.status]}
        </span>
      </div>

      <div className="mt-4 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <p className="display-number tnum text-[1.7rem] leading-none text-on-surface">
          {formatGearDistance(stat.totalMeters, unitSystem)}
        </p>
        <p className="tnum text-xs text-muted">
          of {formatGearDistance(item.alertMeters, unitSystem)} alert
        </p>
      </div>

      <GearProgressBar
        name={item.name}
        percent={percent}
        status={stat.status}
        className="mt-2.5 h-2"
      />
      <p className="tnum mt-1.5 text-xs text-muted">
        {stat.remainingMeters > 0
          ? `${formatGearDistance(stat.remainingMeters, unitSystem)} left before the alert`
          : `Over the alert by ${formatGearDistance(Math.abs(stat.remainingMeters), unitSystem)}`}
      </p>

      <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-outline/70 pt-3 text-xs">
        <div className="min-w-0">
          <dt className="text-muted">Activities counted</dt>
          <dd className="tnum mt-0.5 font-medium text-on-surface">
            {stat.activityCount}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-muted">Started at</dt>
          <dd className="tnum mt-0.5 font-medium text-on-surface">
            {formatGearDistance(item.startingMeters, unitSystem)}
          </dd>
        </div>
      </dl>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        {describeGearAuto(item, unitSystem)}
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-1.5">
        {confirming ? (
          <>
            <Button variant="danger" size="sm" onClick={onDelete}>
              Delete gear
            </Button>
            <Button variant="ghost" size="sm" onClick={onCancelDelete}>
              Keep
            </Button>
          </>
        ) : (
          <>
            <Button variant="outline" size="sm" onClick={onEdit}>
              <Pencil
                aria-hidden="true"
                className="size-3.5"
                strokeWidth={1.8}
              />
              Edit
            </Button>
            <Button variant="ghost" size="sm" onClick={onAskDelete}>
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
}
