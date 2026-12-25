"use client";

import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Plus,
  Users,
} from "lucide-react";
import { MonthSwitcher } from "@/components/calendar/calendar-toolbar";
import {
  SegmentedControl,
  type SegmentedOption,
} from "@/components/ui/segmented-control";
import type { CoachAthleteOption } from "@/lib/coach/types";
import type { DateKey } from "@/lib/date-keys";
import type { CalendarView as CalendarViewMode } from "@/lib/prefs";
import { cn } from "@/lib/utils";

export const COACH_ALL_ATHLETES = "all";

const VIEW_OPTIONS: readonly SegmentedOption<CalendarViewMode>[] = [
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
  { value: "agenda", label: "Agenda" },
];

const ADD_CHIP_CLASS =
  "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-on-surface px-2.5 text-xs font-medium text-surface transition-[background-color,color,transform] duration-150 hover:bg-on-surface/90 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-60";

const MOBILE_STEP_CLASS =
  "inline-flex size-10 shrink-0 items-center justify-center rounded-full text-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface active:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-40";

const MOBILE_ADD_CLASS =
  "inline-flex h-10 shrink-0 items-center justify-center gap-1 rounded-full bg-on-surface px-3.5 text-[0.8125rem] font-semibold text-surface transition-colors duration-150 hover:bg-on-surface/90 active:bg-on-surface/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-60";

function AthleteSelect({
  athletes,
  value,
  onChange,
  className,
}: {
  athletes: readonly CoachAthleteOption[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  const selected = athletes.some((athlete) => athlete.publicId === value)
    ? value
    : COACH_ALL_ATHLETES;
  return (
    <label className={cn("relative inline-flex h-9 min-w-0 items-center", className)}>
      <span className="sr-only">Show activities for</span>
      <Users
        aria-hidden="true"
        className="pointer-events-none absolute left-2.5 size-4 text-muted"
      />
      <select
        value={selected}
        onChange={(event) => onChange(event.target.value)}
        className="h-9 w-full min-w-0 cursor-pointer appearance-none truncate rounded-lg border border-outline-strong bg-surface pl-8 pr-8 text-base font-medium text-on-surface transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:text-sm"
      >
        <option value={COACH_ALL_ATHLETES}>All athletes</option>
        {athletes.map((athlete) => (
          <option key={athlete.publicId} value={athlete.publicId}>
            {athlete.name}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute right-2.5 size-4 text-muted"
      />
    </label>
  );
}

/**
 * Coach calendar toolbar. It follows the athlete calendar toolbar: Add
 * activity and the month picker on the left, the athlete filter and the
 * Week / Month / Agenda view switcher on the right. Phones get the compact
 * arrow bar with a second row for the filter and views.
 */
export function CoachCalendarToolbar({
  view,
  onViewChange,
  anchorKey,
  todayKey,
  periodTitle,
  monthLabel,
  onToday,
  onShiftPeriod,
  onSelectMonth,
  onAdd,
  athletes,
  athleteFilter,
  onAthleteFilterChange,
}: {
  view: CalendarViewMode;
  onViewChange: (view: CalendarViewMode) => void;
  anchorKey: DateKey;
  todayKey: DateKey;
  periodTitle: string;
  monthLabel: string;
  onToday: () => void;
  onShiftPeriod: (direction: -1 | 1) => void;
  onSelectMonth: (year: number, monthIndex: number) => void;
  onAdd: () => void;
  athletes: readonly CoachAthleteOption[];
  athleteFilter: string;
  onAthleteFilterChange: (value: string) => void;
}) {
  const periodWord = view === "week" ? "week" : "month";

  return (
    <div className="border-b border-outline">
      <div className="flex items-center gap-0.5 px-2 py-1.5 md:hidden">
        <button
          type="button"
          onClick={() => onShiftPeriod(-1)}
          aria-label={`Previous ${periodWord}`}
          title={`Previous ${periodWord}`}
          className={MOBILE_STEP_CLASS}
        >
          <ChevronLeft
            aria-hidden="true"
            className="size-5 shrink-0"
            strokeWidth={1.75}
          />
        </button>
        <MonthSwitcher
          monthLabel={monthLabel}
          anchorKey={anchorKey}
          todayKey={todayKey}
          onSelectMonth={onSelectMonth}
          onToday={onToday}
        />
        <button
          type="button"
          onClick={() => onShiftPeriod(1)}
          aria-label={`Next ${periodWord}`}
          title={`Next ${periodWord}`}
          className={MOBILE_STEP_CLASS}
        >
          <ChevronRight
            aria-hidden="true"
            className="size-5 shrink-0"
            strokeWidth={1.75}
          />
        </button>
        <button
          type="button"
          onClick={onAdd}
          aria-label="Add activity"
          className={cn(MOBILE_ADD_CLASS, "ml-auto")}
        >
          <Plus aria-hidden="true" className="size-4 shrink-0" strokeWidth={2} />
          Add
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 border-t border-outline/60 px-2 py-1.5 md:hidden">
        <AthleteSelect
          athletes={athletes}
          value={athleteFilter}
          onChange={onAthleteFilterChange}
          className="flex-1"
        />
        <SegmentedControl
          name="coachCalendarViewMobile"
          value={view}
          options={VIEW_OPTIONS}
          onChange={onViewChange}
          size="md"
          className="shrink-0"
        />
      </div>

      <div className="hidden flex-wrap items-center gap-x-2 gap-y-1.5 px-3 py-2 md:flex md:px-4">
        <div className="flex min-w-0 flex-wrap items-center gap-0.5 sm:gap-1">
          <button
            type="button"
            onClick={onAdd}
            aria-label="Add activity"
            title="Add activity"
            className={ADD_CHIP_CLASS}
          >
            <Plus
              aria-hidden="true"
              className="size-4 shrink-0"
              strokeWidth={2}
            />
            <span className="hidden lg:inline">Add activity</span>
          </button>
          <MonthSwitcher
            monthLabel={monthLabel}
            anchorKey={anchorKey}
            todayKey={todayKey}
            onSelectMonth={onSelectMonth}
            onToday={onToday}
          />
          <h2 aria-live="polite" className="sr-only">
            {periodTitle}
          </h2>
        </div>

        <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
          <AthleteSelect
            athletes={athletes}
            value={athleteFilter}
            onChange={onAthleteFilterChange}
            className="md:w-[11rem]"
          />
          <SegmentedControl
            name="coachCalendarView"
            value={view}
            options={VIEW_OPTIONS}
            onChange={onViewChange}
            size="md"
          />
        </div>
      </div>
    </div>
  );
}
