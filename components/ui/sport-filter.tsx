import { SPORT_ICONS, SPORT_TONES } from "@/components/ui/sport-mark";
import { SPORT_GROUPS, type SportGroupId } from "@/lib/sports";
import { cn } from "@/lib/utils";

type SportFilterProps = {
  groups: readonly SportGroupId[];
  selected: ReadonlySet<SportGroupId>;
  onChange: (next: Set<SportGroupId>) => void;
  labelledBy?: string;
  className?: string;
};

/**
 * Multi-select sport toggles. No selected groups means "All". Toggling adds
 * or removes one sport at a time.
 */
export function SportFilter({
  groups,
  selected,
  onChange,
  labelledBy,
  className,
}: SportFilterProps) {
  function toggle(group: SportGroupId) {
    const next = new Set(selected);
    if (next.has(group)) next.delete(group);
    else next.add(group);
    onChange(next);
  }

  return (
    <div
      role="group"
      aria-label={labelledBy ? undefined : "Filter by sport"}
      aria-labelledby={labelledBy}
      className={cn("flex flex-wrap items-center gap-1.5", className)}
    >
      <button
        type="button"
        aria-pressed={selected.size === 0}
        onClick={() => onChange(new Set())}
        className={cn(
          "inline-flex h-9 items-center rounded-lg border px-3 text-xs transition-[background-color,border-color,color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:h-8 sm:px-2.5",
          selected.size === 0
            ? "border-transparent bg-on-surface font-semibold text-surface shadow-panel"
            : "border-outline bg-transparent font-medium text-muted hover:border-outline-strong hover:bg-surface-muted hover:text-on-surface",
        )}
      >
        All
      </button>
      {groups.map((group) => {
        const active = selected.has(group);
        const Icon = SPORT_ICONS[group];
        return (
          <button
            key={group}
            type="button"
            aria-pressed={active}
            onClick={() => toggle(group)}
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-[background-color,border-color,color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:h-8 sm:px-2.5",
              active ? SPORT_TONES[group].chipActive : SPORT_TONES[group].chipIdle,
            )}
          >
            <Icon
              aria-hidden="true"
              className="size-3.5 text-current"
              strokeWidth={1.75}
            />
            {SPORT_GROUPS[group].label}
          </button>
        );
      })}
    </div>
  );
}
