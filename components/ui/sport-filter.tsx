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
      className={cn("flex flex-wrap items-center gap-1", className)}
    >
      <button
        type="button"
        aria-pressed={selected.size === 0}
        onClick={() => onChange(new Set())}
        className={cn(
          "inline-flex h-7 items-center rounded-md border px-2 text-[0.75rem] font-medium transition-[background-color,border-color,color] duration-150",
          selected.size === 0
            ? "border-outline bg-surface text-on-surface shadow-panel"
            : "border-transparent text-muted hover:bg-surface-muted hover:text-on-surface",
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
              "inline-flex h-7 items-center gap-1.5 rounded-md border px-2 text-[0.75rem] font-medium transition-[background-color,border-color,color] duration-150",
              active ? SPORT_TONES[group].chipActive : SPORT_TONES[group].chipIdle,
            )}
          >
            <Icon
              aria-hidden="true"
              className={cn(
                "size-3.5",
                active ? SPORT_TONES[group].text : "text-current",
              )}
              strokeWidth={1.75}
            />
            {SPORT_GROUPS[group].label}
          </button>
        );
      })}
    </div>
  );
}
