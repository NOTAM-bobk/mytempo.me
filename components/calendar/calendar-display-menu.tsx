"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Settings } from "lucide-react";
import { SportFilterOptions } from "@/components/calendar/sport-dropdown";
import { usePreferences } from "@/components/providers/preferences-provider";
import {
  SegmentedControl,
  type SegmentedOption,
} from "@/components/ui/segmented-control";
import { ToggleSwitch } from "@/components/ui/toggle-switch";
import type { SportGroupId } from "@/lib/sports";
import { cn } from "@/lib/utils";

const EMPTY_SPORTS: ReadonlySet<SportGroupId> = new Set();

const WEEK_START_OPTIONS: readonly SegmentedOption<"1" | "0">[] = [
  { value: "1", label: "Mon" },
  { value: "0", label: "Sun" },
];

/**
 * Switches for what the calendar shows, which weekday starts the week, and
 * the optional sport filter. Shared by the desktop calendar settings
 * dropdown and the phone calendar options sheet so both stay in sync.
 */
export function CalendarDisplayControls({
  className,
  sportGroups = [],
  selectedSports = EMPTY_SPORTS,
  onSportsChange,
}: {
  className?: string;
  sportGroups?: readonly SportGroupId[];
  selectedSports?: ReadonlySet<SportGroupId>;
  onSportsChange?: (next: Set<SportGroupId>) => void;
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
  const sportsLabelId = `${idBase}-sports`;
  const showSports = sportGroups.length > 0 && onSportsChange !== undefined;
  const sportFilterCount = selectedSports.size;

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

      {showSports ? (
        <div className="mt-1.5 border-t border-outline pt-2.5">
          <div className="flex items-center justify-between gap-3 px-2 pb-1">
            <span
              id={sportsLabelId}
              className="text-[0.8125rem] font-medium text-on-surface"
            >
              Sports
            </span>
            {sportFilterCount > 0 ? (
              <span className="text-xs text-muted">
                {sportFilterCount} filtered
              </span>
            ) : null}
          </div>
          <SportFilterOptions
            groups={sportGroups}
            selected={selectedSports}
            onChange={onSportsChange}
            className="[&_ul]:max-h-64 [&_ul]:overflow-y-auto [&_ul]:overscroll-contain"
          />
        </div>
      ) : null}
    </div>
  );
}

/**
 * Calendar display settings in the toolbar. The button sits at the far right
 * and opens a dropdown so the calendar and the sport filter can be changed
 * without leaving it.
 */
export function CalendarDisplayMenu({
  className,
  sportGroups = [],
  selectedSports = EMPTY_SPORTS,
  onSportsChange,
}: {
  className?: string;
  sportGroups?: readonly SportGroupId[];
  selectedSports?: ReadonlySet<SportGroupId>;
  onSportsChange?: (next: Set<SportGroupId>) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const sportFilterCount = selectedSports.size;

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
        aria-label={
          sportFilterCount > 0
            ? `Calendar settings, ${sportFilterCount} ${
                sportFilterCount === 1 ? "sport" : "sports"
              } filtered`
            : "Calendar settings"
        }
        title="Calendar settings"
        className={cn(
          "relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-[background-color,color,transform] duration-150 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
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
        {sportFilterCount > 0 ? (
          <span
            aria-hidden="true"
            className="absolute right-1 top-1 size-1.5 rounded-full bg-on-surface"
          />
        ) : null}
      </button>

      {open ? (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label="Calendar settings"
          className="menu-enter absolute right-0 top-[calc(100%+0.375rem)] z-50 max-h-[calc(100dvh-5.5rem)] w-[18rem] max-w-[calc(100vw-1.5rem)] overflow-y-auto overscroll-contain rounded-xl border border-outline bg-[color-mix(in_oklab,var(--surface)_92%,transparent)] p-2 shadow-panel backdrop-blur-xl"
        >
          <p className="px-2 pb-1 pt-0.5 text-xs font-semibold text-on-surface">
            Calendar display
          </p>
          <CalendarDisplayControls
            sportGroups={sportGroups}
            selectedSports={selectedSports}
            onSportsChange={onSportsChange}
          />
        </div>
      ) : null}
    </div>
  );
}
