import { Bike, Footprints, Package, X, type LucideIcon } from "lucide-react";
import {
  GEAR_KINDS,
  gearKindLabel,
  type GearKind,
  type GearStatus,
} from "@/lib/gear";
import { cn } from "@/lib/utils";

const GEAR_KIND_ICONS: Record<GearKind, LucideIcon> = {
  shoes: Footprints,
  bike: Bike,
  other: Package,
};

export const GEAR_KIND_OPTIONS: readonly { value: GearKind; label: string }[] =
  GEAR_KINDS.map((kind) => ({ value: kind, label: gearKindLabel(kind) }));

export const GEAR_STATUS_LABEL: Record<GearStatus, string> = {
  ok: "On track",
  near: "Near alert",
  alert: "Alert",
};

export const GEAR_STATUS_PILL: Record<GearStatus, string> = {
  ok: "bg-secondary-container/60 text-on-secondary-container",
  near: "bg-primary-container text-on-primary-container",
  alert: "bg-error-container text-on-error-container",
};

const GEAR_STATUS_BAR: Record<GearStatus, string> = {
  ok: "bg-secondary",
  near: "bg-primary",
  alert: "bg-error",
};

/** Small sport-neutral mark for a gear kind. Decorative only. */
export function GearKindIcon({
  kind,
  className,
}: {
  kind: GearKind;
  className?: string;
}) {
  const Icon = GEAR_KIND_ICONS[kind];
  return (
    <Icon
      aria-hidden="true"
      className={cn("size-4 shrink-0", className)}
      strokeWidth={1.75}
    />
  );
}

/** Thin mileage bar used on gear cards and activity pages. */
export function GearProgressBar({
  name,
  percent,
  status,
  className,
}: {
  name: string;
  percent: number;
  status: GearStatus;
  className?: string;
}) {
  return (
    <div
      role="progressbar"
      aria-label={`${name} mileage to alert`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className={cn(
        "h-1.5 overflow-hidden rounded-full bg-surface-container",
        className,
      )}
    >
      <span
        className={cn(
          "block h-full rounded-full transition-[width] duration-300",
          GEAR_STATUS_BAR[status],
        )}
        style={{ width: `${Math.max(percent, 2)}%` }}
      />
    </div>
  );
}

/** Gear name chip with an optional remove button. */
export function GearChip({
  name,
  kind,
  onRemove,
  removeLabel,
}: {
  name: string;
  kind: GearKind;
  onRemove?: () => void;
  removeLabel?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1 rounded-full border border-outline bg-surface-muted/60 py-0.5 pl-2 text-xs font-medium text-on-surface",
        onRemove ? "pr-1" : "pr-2",
      )}
    >
      <GearKindIcon kind={kind} className="size-3 text-muted" />
      <span className="max-w-36 truncate">{name}</span>
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          aria-label={removeLabel ?? `Remove ${name}`}
          className="grid size-5 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-surface-container hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <X aria-hidden="true" className="size-3" strokeWidth={2} />
        </button>
      ) : null}
    </span>
  );
}
