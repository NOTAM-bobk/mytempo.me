"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { SPORT_ICONS, SPORT_TONES } from "@/components/ui/sport-mark";
import { SPORT_GROUPS, type SportGroupId } from "@/lib/sports";
import { cn } from "@/lib/utils";

const ROW_CLASS =
  "flex h-10 w-full items-center gap-2.5 rounded-lg px-2 text-[0.8125rem] font-medium transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:h-9";

/**
 * Inline sport filter rows: "All sports" plus one toggle per sport group.
 * No selected sports means "All sports". Used by the sport dropdown and
 * inside the calendar settings menu.
 */
export function SportFilterOptions({
  groups,
  selected,
  onChange,
  onDone,
  className,
}: {
  groups: readonly SportGroupId[];
  selected: ReadonlySet<SportGroupId>;
  onChange: (next: Set<SportGroupId>) => void;
  /** Called after an action that closes a popover ("All sports", clear). */
  onDone?: () => void;
  className?: string;
}) {
  function toggle(group: SportGroupId) {
    const next = new Set(selected);
    if (next.has(group)) next.delete(group);
    else next.add(group);
    onChange(next);
  }

  return (
    <div className={className}>
      <button
        type="button"
        aria-pressed={selected.size === 0}
        onClick={() => {
          onChange(new Set());
          onDone?.();
        }}
        className={cn(
          ROW_CLASS,
          selected.size === 0
            ? "bg-surface-muted text-on-surface"
            : "text-on-surface",
        )}
      >
        <span
          aria-hidden="true"
          className="grid size-6 shrink-0 place-items-center rounded-md bg-surface-muted text-muted"
        >
          <Check
            className={cn(
              "size-4 text-primary",
              selected.size === 0 ? "opacity-100" : "opacity-0",
            )}
            strokeWidth={2}
          />
        </span>
        <span className="min-w-0 flex-1 truncate text-left">All sports</span>
      </button>

      <div className="my-1 h-px bg-outline" />

      <ul>
        {groups.map((group) => {
          const active = selected.has(group);
          const Icon = SPORT_ICONS[group];
          return (
            <li key={group}>
              <button
                type="button"
                aria-pressed={active}
                onClick={() => toggle(group)}
                className={cn(
                  ROW_CLASS,
                  active ? "bg-surface-muted text-on-surface" : "text-on-surface",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "grid size-6 shrink-0 place-items-center rounded-md",
                    active
                      ? SPORT_TONES[group].tile
                      : "bg-surface-muted text-muted",
                  )}
                >
                  <Icon className="size-3.5" strokeWidth={1.75} />
                </span>
                <span className="min-w-0 flex-1 truncate text-left">
                  {SPORT_GROUPS[group].label}
                </span>
                <Check
                  aria-hidden="true"
                  className={cn(
                    "size-4 shrink-0 text-primary",
                    active ? "opacity-100" : "opacity-0",
                  )}
                  strokeWidth={2}
                />
              </button>
            </li>
          );
        })}
      </ul>

      {selected.size > 0 ? (
        <div className="mt-1 border-t border-outline pt-1">
          <button
            type="button"
            onClick={() => {
              onChange(new Set());
              onDone?.();
            }}
            className="flex h-8 w-full items-center rounded-lg px-2 text-xs font-medium text-secondary transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Clear sports
          </button>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Compact sport picker. No selected sports means "All sports"; each sport
 * toggles on or off inside the dropdown.
 */
export function SportDropdown({
  groups,
  selected,
  onChange,
  className,
}: {
  groups: readonly SportGroupId[];
  selected: ReadonlySet<SportGroupId>;
  onChange: (next: Set<SportGroupId>) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const activeGroups = groups.filter((group) => selected.has(group));
  const firstActive = activeGroups[0];
  const label =
    activeGroups.length === 0 || !firstActive
      ? "All sports"
      : activeGroups.length === 1
        ? SPORT_GROUPS[firstActive].label
        : `${SPORT_GROUPS[firstActive].label} +${activeGroups.length - 1}`;

  return (
    <div ref={rootRef} className={cn("relative shrink-0", className)}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`Sport filter: ${label}`}
        title="Filter by sport"
        className={cn(
          "inline-flex h-9 max-w-[11rem] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
          open || activeGroups.length > 0
            ? "border-outline-strong bg-surface text-on-surface"
            : "border-outline bg-transparent text-muted hover:bg-surface-muted hover:text-on-surface",
        )}
      >
        <span className="truncate">{label}</span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "size-3.5 shrink-0 transition-transform duration-150",
            open && "rotate-180",
          )}
          strokeWidth={1.75}
        />
      </button>

      {open ? (
        <div
          id={panelId}
          role="group"
          aria-label="Filter by sport"
          className="menu-enter absolute right-0 top-[calc(100%+0.375rem)] z-50 w-56 max-w-[calc(100vw-1.5rem)] rounded-xl border border-outline bg-[color-mix(in_oklab,var(--surface)_92%,transparent)] p-1.5 shadow-panel backdrop-blur-xl"
        >
          <SportFilterOptions
            groups={groups}
            selected={selected}
            onChange={onChange}
            onDone={() => setOpen(false)}
          />
        </div>
      ) : null}
    </div>
  );
}
