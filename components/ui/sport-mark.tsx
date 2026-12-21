import {
  Activity,
  Bike,
  Dumbbell,
  Footprints,
  Mountain,
  Waves,
  type LucideIcon,
} from "lucide-react";
import type { SportGroupId } from "@/lib/sports";
import { cn } from "@/lib/utils";

export const SPORT_ICONS: Record<SportGroupId, LucideIcon> = {
  run: Footprints,
  ride: Bike,
  swim: Waves,
  strength: Dumbbell,
  walk: Mountain,
  other: Activity,
};

/** CSS variable per sport. Set as --sport on calendar blocks. */
export const SPORT_COLORS: Record<SportGroupId, string> = {
  run: "var(--sport-run)",
  ride: "var(--sport-ride)",
  swim: "var(--sport-swim)",
  strength: "var(--sport-strength)",
  walk: "var(--sport-walk)",
  other: "var(--sport-other)",
};

export type SportTone = {
  text: string;
  tile: string;
  bar: string;
  dot: string;
  ring: string;
  spine: string;
  chipActive: string;
  chipIdle: string;
};

/**
 * Static Tailwind classes per sport group. Every class lives in this map so
 * Tailwind can see it; the actual colours are CSS variables in globals.css.
 */
export const SPORT_TONES: Record<SportGroupId, SportTone> = {
  run: {
    text: "text-[color:var(--sport-run)]",
    tile: "bg-[color-mix(in_oklab,var(--sport-run)_12%,transparent)] text-[color:var(--sport-run)]",
    bar: "bg-[color:var(--sport-run)]",
    dot: "bg-[color:var(--sport-run)]",
    ring: "border-[color:var(--sport-run)]",
    spine: "bg-[color:var(--sport-run)]",
    chipActive:
      "border-transparent bg-[color:var(--sport-run)] font-semibold text-[color:var(--surface)] shadow-panel",
    chipIdle:
      "border-outline bg-transparent text-muted hover:border-outline-strong hover:bg-surface-muted hover:text-on-surface",
  },
  ride: {
    text: "text-[color:var(--sport-ride)]",
    tile: "bg-[color-mix(in_oklab,var(--sport-ride)_12%,transparent)] text-[color:var(--sport-ride)]",
    bar: "bg-[color:var(--sport-ride)]",
    dot: "bg-[color:var(--sport-ride)]",
    ring: "border-[color:var(--sport-ride)]",
    spine: "bg-[color:var(--sport-ride)]",
    chipActive:
      "border-transparent bg-[color:var(--sport-ride)] font-semibold text-[color:var(--surface)] shadow-panel",
    chipIdle:
      "border-outline bg-transparent text-muted hover:border-outline-strong hover:bg-surface-muted hover:text-on-surface",
  },
  swim: {
    text: "text-[color:var(--sport-swim)]",
    tile: "bg-[color-mix(in_oklab,var(--sport-swim)_12%,transparent)] text-[color:var(--sport-swim)]",
    bar: "bg-[color:var(--sport-swim)]",
    dot: "bg-[color:var(--sport-swim)]",
    ring: "border-[color:var(--sport-swim)]",
    spine: "bg-[color:var(--sport-swim)]",
    chipActive:
      "border-transparent bg-[color:var(--sport-swim)] font-semibold text-[color:var(--surface)] shadow-panel",
    chipIdle:
      "border-outline bg-transparent text-muted hover:border-outline-strong hover:bg-surface-muted hover:text-on-surface",
  },
  strength: {
    text: "text-[color:var(--sport-strength)]",
    tile: "bg-[color-mix(in_oklab,var(--sport-strength)_14%,transparent)] text-[color:var(--sport-strength)]",
    bar: "bg-[color:var(--sport-strength)]",
    dot: "bg-[color:var(--sport-strength)]",
    ring: "border-[color:var(--sport-strength)]",
    spine: "bg-[color:var(--sport-strength)]",
    chipActive:
      "border-transparent bg-[color:var(--sport-strength)] font-semibold text-[color:var(--surface)] shadow-panel",
    chipIdle:
      "border-outline bg-transparent text-muted hover:border-outline-strong hover:bg-surface-muted hover:text-on-surface",
  },
  walk: {
    text: "text-[color:var(--sport-walk)]",
    tile: "bg-[color-mix(in_oklab,var(--sport-walk)_12%,transparent)] text-[color:var(--sport-walk)]",
    bar: "bg-[color:var(--sport-walk)]",
    dot: "bg-[color:var(--sport-walk)]",
    ring: "border-[color:var(--sport-walk)]",
    spine: "bg-[color:var(--sport-walk)]",
    chipActive:
      "border-transparent bg-[color:var(--sport-walk)] font-semibold text-[color:var(--surface)] shadow-panel",
    chipIdle:
      "border-outline bg-transparent text-muted hover:border-outline-strong hover:bg-surface-muted hover:text-on-surface",
  },
  other: {
    text: "text-[color:var(--sport-other)]",
    tile: "bg-[color-mix(in_oklab,var(--sport-other)_14%,transparent)] text-[color:var(--sport-other)]",
    bar: "bg-[color:var(--sport-other)]",
    dot: "bg-[color:var(--sport-other)]",
    ring: "border-[color:var(--sport-other)]",
    spine: "bg-[color:var(--sport-other)]",
    chipActive:
      "border-transparent bg-[color:var(--sport-other)] font-semibold text-[color:var(--surface)] shadow-panel",
    chipIdle:
      "border-outline bg-transparent text-muted hover:border-outline-strong hover:bg-surface-muted hover:text-on-surface",
  },
};

const TILE_SIZES = {
  xs: "size-6 rounded-md",
  sm: "size-8 rounded-lg",
  md: "size-9 rounded-lg",
  lg: "size-11 rounded-lg",
} as const;

const ICON_SIZES = {
  xs: "size-3",
  sm: "size-4",
  md: "size-[1.05rem]",
  lg: "size-5",
} as const;

export function SportGlyph({
  group,
  className,
}: {
  group: SportGroupId;
  className?: string;
}) {
  const Icon = SPORT_ICONS[group];
  return (
    <Icon
      aria-hidden="true"
      className={cn("size-4", SPORT_TONES[group].text, className)}
      strokeWidth={1.75}
    />
  );
}

export function SportTile({
  group,
  size = "md",
  muted = false,
  className,
}: {
  group: SportGroupId;
  size?: keyof typeof TILE_SIZES;
  muted?: boolean;
  className?: string;
}) {
  const Icon = SPORT_ICONS[group];
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid shrink-0 place-items-center",
        TILE_SIZES[size],
        muted ? "bg-surface-container text-muted" : SPORT_TONES[group].tile,
        className,
      )}
    >
      <Icon className={ICON_SIZES[size]} strokeWidth={1.75} />
    </span>
  );
}
