"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CalendarDays, ChevronDown, Settings } from "lucide-react";
import { SportFilterOptions } from "@/components/calendar/sport-dropdown";
import { usePreferences } from "@/components/providers/preferences-provider";
import {
  SegmentedControl,
  type SegmentedOption,
} from "@/components/ui/segmented-control";
import { ToggleSwitch } from "@/components/ui/toggle-switch";
import {
  GOOGLE_PRIMARY_CALENDAR_ID,
  MAX_GOOGLE_OVERLAY_CALENDARS,
  type GoogleCalendarOption,
} from "@/lib/google/shared";
import type { SportGroupId } from "@/lib/sports";
import { cn } from "@/lib/utils";

const EMPTY_SPORTS: ReadonlySet<SportGroupId> = new Set();

const WEEK_START_OPTIONS: readonly SegmentedOption<"1" | "0">[] = [
  { value: "1", label: "Mon" },
  { value: "0", label: "Sun" },
];

/**
 * Connected calendar sources. The tasks and Google overlay settings show
 * only when the matching connection exists.
 */
export type CalendarSources = {
  googleTasks: boolean;
  todoist: boolean;
  googleCalendar: boolean;
  googleCalendars: readonly GoogleCalendarOption[];
  /** Google calendar that receives planned training; shown by default. */
  googleCalendarDefaultId: string;
};

export const DEFAULT_CALENDAR_SOURCES: CalendarSources = {
  googleTasks: false,
  todoist: false,
  googleCalendar: false,
  googleCalendars: [],
  googleCalendarDefaultId: GOOGLE_PRIMARY_CALENDAR_ID,
};

const TOGGLE_ROW_CLASS =
  "flex min-h-11 items-center justify-between gap-3 rounded-lg px-2 py-1.5 md:min-h-0";

/**
 * Dropdown with one check mark per Google calendar. The chosen selection
 * saves in preferences; with no saved choice the calendar used for planned
 * training is shown.
 */
function GoogleCalendarOverlayList({
  calendars,
  defaultCalendarId,
}: {
  calendars: readonly GoogleCalendarOption[];
  defaultCalendarId: string;
}) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const { preferences, setPreference } = usePreferences();
  const stored = preferences.googleCalendarOverlayIds;
  const selectedIds = stored === null ? [defaultCalendarId] : stored;
  const selected = new Set(selectedIds);
  const knownIds = calendars.map((calendar) => calendar.id);
  const missingIds = selectedIds.filter((id) => !knownIds.includes(id));
  const activeCount = knownIds.filter((id) => selected.has(id)).length;

  function toggle(id: string, checked: boolean) {
    const next = new Set(selectedIds);
    if (checked) next.add(id);
    else next.delete(id);
    const ordered = knownIds.filter((calendarId) => next.has(calendarId));
    const keptMissing = missingIds.filter((calendarId) => next.has(calendarId));
    setPreference({
      googleCalendarOverlayIds: [...ordered, ...keptMissing].slice(
        0,
        MAX_GOOGLE_OVERLAY_CALENDARS,
      ),
    });
  }

  return (
    <div className="mt-1">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={listId}
        className="flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-outline bg-surface px-2.5 text-xs font-medium text-on-surface transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:h-8"
      >
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <CalendarDays
            aria-hidden="true"
            className="size-3.5 shrink-0 text-muted"
            strokeWidth={1.75}
          />
          <span className="truncate">Calendars</span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 text-muted">
          <span className="tnum">
            {activeCount} of {calendars.length}
          </span>
          <ChevronDown
            aria-hidden="true"
            className={cn(
              "size-3.5 transition-transform duration-150",
              open && "rotate-180",
            )}
            strokeWidth={1.75}
          />
        </span>
      </button>
      {open ? (
        <ul
          id={listId}
          className="menu-enter mt-1 max-h-48 space-y-0.5 overflow-y-auto overscroll-contain rounded-lg border border-outline bg-surface p-1"
        >
          {calendars.map((calendar) => {
            const checked = selected.has(calendar.id);
            return (
              <li key={calendar.id}>
                <label className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-[0.8125rem] text-on-surface transition-colors duration-150 hover:bg-surface-muted">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(event) =>
                      toggle(calendar.id, event.target.checked)
                    }
                    className="size-4 shrink-0 accent-[var(--primary)]"
                  />
                  <span className="min-w-0 flex-1 truncate">
                    {calendar.name}
                  </span>
                  {calendar.primary ? (
                    <span className="shrink-0 text-[0.68rem] text-muted">
                      Primary
                    </span>
                  ) : null}
                </label>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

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
  sources = DEFAULT_CALENDAR_SOURCES,
}: {
  className?: string;
  sportGroups?: readonly SportGroupId[];
  selectedSports?: ReadonlySet<SportGroupId>;
  onSportsChange?: (next: Set<SportGroupId>) => void;
  sources?: CalendarSources;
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
  ];
  const weekStartLabelId = `${idBase}-week-start`;
  const sportsLabelId = `${idBase}-sports`;
  const tasksLabelId = `${idBase}-tasks`;
  const overlayLabelId = `${idBase}-google-overlay`;
  const showSports = sportGroups.length > 0 && onSportsChange !== undefined;
  const sportFilterCount = selectedSports.size;
  const taskSourceNames = [
    sources.googleTasks ? "Google Tasks" : null,
    sources.todoist ? "Todoist" : null,
  ].filter((name): name is string => name !== null);
  const showTasks = taskSourceNames.length > 0;
  const tasksShown =
    (!sources.googleTasks || preferences.calendarShowGoogleTasks) &&
    (!sources.todoist || preferences.calendarShowTodoist);

  function setTasksShown(value: boolean) {
    setPreference({
      ...(sources.googleTasks ? { calendarShowGoogleTasks: value } : {}),
      ...(sources.todoist ? { calendarShowTodoist: value } : {}),
    });
  }

  return (
    <div className={className}>
      <ul>
        {toggles.map((toggle) => {
          const labelId = `${idBase}-${toggle.key}`;
          return (
            <li
              key={toggle.key}
              className={TOGGLE_ROW_CLASS}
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

        {showTasks ? (
          <li className={TOGGLE_ROW_CLASS}>
            <span className="min-w-0">
              <span
                id={tasksLabelId}
                className="block text-[0.8125rem] font-medium text-on-surface"
              >
                Show tasks
              </span>
              <span className="mt-0.5 block text-[0.7rem] leading-tight text-muted">
                {taskSourceNames.join(" and ")}
              </span>
            </span>
            <ToggleSwitch
              labelledBy={tasksLabelId}
              checked={tasksShown}
              onChange={setTasksShown}
            />
          </li>
        ) : null}

        {sources.googleCalendar ? (
          <li className="rounded-lg px-2 py-1.5 md:py-1">
            <div className="flex min-h-11 items-center justify-between gap-3 md:min-h-0">
              <span
                id={overlayLabelId}
                className="min-w-0 text-[0.8125rem] font-medium text-on-surface"
              >
                Overlay calendar (Google)
              </span>
              <ToggleSwitch
                labelledBy={overlayLabelId}
                checked={preferences.calendarShowGoogleCalendar}
                onChange={(value) =>
                  setPreference({ calendarShowGoogleCalendar: value })
                }
              />
            </div>
            {preferences.calendarShowGoogleCalendar &&
            sources.googleCalendars.length > 1 ? (
              <GoogleCalendarOverlayList
                calendars={sources.googleCalendars}
                defaultCalendarId={sources.googleCalendarDefaultId}
              />
            ) : null}
          </li>
        ) : null}

        <li className={TOGGLE_ROW_CLASS}>
          <span
            id={`${idBase}-calendarInverted`}
            className="min-w-0 text-[0.8125rem] font-medium text-on-surface"
          >
            Invert calendar
          </span>
          <ToggleSwitch
            labelledBy={`${idBase}-calendarInverted`}
            checked={preferences.calendarInverted}
            onChange={(value) => setPreference({ calendarInverted: value })}
          />
        </li>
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
  sources = DEFAULT_CALENDAR_SOURCES,
}: {
  className?: string;
  sportGroups?: readonly SportGroupId[];
  selectedSports?: ReadonlySet<SportGroupId>;
  onSportsChange?: (next: Set<SportGroupId>) => void;
  sources?: CalendarSources;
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
            sources={sources}
          />
        </div>
      ) : null}
    </div>
  );
}
