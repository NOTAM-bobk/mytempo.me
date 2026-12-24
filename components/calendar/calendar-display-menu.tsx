"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Settings } from "lucide-react";
import { usePreferences } from "@/components/providers/preferences-provider";
import {
  SegmentedControl,
  type SegmentedOption,
} from "@/components/ui/segmented-control";
import { ToggleSwitch } from "@/components/ui/toggle-switch";
import { cn } from "@/lib/utils";

const WEEK_START_OPTIONS: readonly SegmentedOption<"1" | "0">[] = [
  { value: "1", label: "Mon" },
  { value: "0", label: "Sun" },
];

/**
 * Switches for what the calendar shows and which weekday starts the week.
 * Shared by the desktop display dropdown and the phone calendar options
 * sheet so both stay in sync.
 */
export function CalendarDisplayControls({
  className,
}: {
  className?: string;
}) {
  const idBase = useId();
  const { preferences, setPreference } = usePreferences();

  const toggles = [
    {
      key: "calendarShowActivities",
      label: "Completed activities",
      checked: preferences.calendarShowActivities,
      onChange: (value: boolean) =>
        setPreference({ calendarShowActivities: value }),
    },
    {
      key: "calendarShowPlanned",
      label: "Planned events",
      checked: preferences.calendarShowPlanned,
      onChange: (value: boolean) => setPreference({ calendarShowPlanned: value }),
    },
    {
      key: "calendarShowNotes",
      label: "Notes",
      checked: preferences.calendarShowNotes,
      onChange: (value: boolean) => setPreference({ calendarShowNotes: value }),
    },
    {
      key: "calendarShowMetrics",
      label: "Daily metrics",
      checked: preferences.calendarShowMetrics,
      onChange: (value: boolean) => setPreference({ calendarShowMetrics: value }),
    },
    {
      key: "calendarInverted",
      label: "Invert calendar",
      checked: preferences.calendarInverted,
      onChange: (value: boolean) => setPreference({ calendarInverted: value }),
    },
  ];
  const weekStartLabelId = `${idBase}-week-start`;

  return (
    <div className={className}>
      <ul>
        {toggles.map((toggle) => {
          const labelId = `${idBase}-${toggle.key}`;
          return (
            <li
              key={toggle.key}
              className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-2 py-1.5 md:min-h-0"
            >
              <span
                id={labelId}
                className="min-w-0 text-[0.8125rem] font-medium text-on-surface"
              >
                {toggle.label}
              </span>
              <ToggleSwitch
                labelledBy={labelId}
                checked={toggle.checked}
                onChange={toggle.onChange}
              />
            </li>
          );
        })}
      </ul>

      <div className="mt-1 flex items-center justify-between gap-3 border-t border-outline px-2 pb-0.5 pt-2.5">
        <span
          id={weekStartLabelId}
          className="text-[0.8125rem] font-medium text-on-surface"
        >
          First day of week
        </span>
        <SegmentedControl
          name={idBase}
          labelledBy={weekStartLabelId}
          value={preferences.firstDayOfWeek === 1 ? "1" : "0"}
          options={WEEK_START_OPTIONS}
          onChange={(value) =>
            setPreference({ firstDayOfWeek: value === "1" ? 1 : 0 })
          }
        />
      </div>
    </div>
  );
}

/**
 * Calendar display settings in the toolbar. The button sits at the far right
 * and opens a dropdown so the calendar can be changed without leaving it.
 */
export function CalendarDisplayMenu({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    // Move keyboard focus into the panel so Tab reaches the controls first.
    panelRef.current
      ?.querySelector<HTMLElement>('[role="switch"]')
      ?.focus({ preventScroll: true });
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

  return (
    <div ref={rootRef} className={cn("relative shrink-0", className)}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label="Calendar display settings"
        title="Calendar display settings"
        className={cn(
          "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-[background-color,color,transform] duration-150 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
          open
            ? "bg-surface-muted text-on-surface"
            : "text-muted hover:bg-surface-muted hover:text-on-surface",
        )}
      >
        <Settings
          aria-hidden="true"
          className="size-4 shrink-0"
          strokeWidth={1.75}
        />
      </button>

      {open ? (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label="Calendar display"
          className="menu-enter absolute right-0 top-[calc(100%+0.375rem)] z-50 w-[18rem] max-w-[calc(100vw-1.5rem)] rounded-xl border border-outline bg-[color-mix(in_oklab,var(--surface)_92%,transparent)] p-2 shadow-panel backdrop-blur-xl"
        >
          <p className="px-2 pb-1 pt-0.5 text-xs font-semibold text-on-surface">
            Calendar display
          </p>
          <CalendarDisplayControls />
        </div>
      ) : null}
    </div>
  );
}
