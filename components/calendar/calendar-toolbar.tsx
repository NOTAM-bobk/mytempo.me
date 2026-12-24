"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ListChecks,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Upload,
} from "lucide-react";
import { CalendarDisplayMenu } from "@/components/calendar/calendar-display-menu";
import { CalendarMobileMenu } from "@/components/calendar/calendar-mobile-menu";
import { formatMonthShort } from "@/lib/calendar-format";
import { SportDropdown } from "@/components/calendar/sport-dropdown";
import {
  SegmentedControl,
  type SegmentedOption,
} from "@/components/ui/segmented-control";
import { MAX_DATE_KEY, MIN_DATE_KEY, type DateKey } from "@/lib/date-keys";
import type { CalendarView as CalendarViewMode } from "@/lib/prefs";
import type { SportGroupId } from "@/lib/sports";
import { cn } from "@/lib/utils";

const VIEW_OPTIONS: readonly SegmentedOption<CalendarViewMode>[] = [
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
  { value: "agenda", label: "Agenda" },
];

const MONTHS = [
  { short: "Jan", long: "January" },
  { short: "Feb", long: "February" },
  { short: "Mar", long: "March" },
  { short: "Apr", long: "April" },
  { short: "May", long: "May" },
  { short: "Jun", long: "June" },
  { short: "Jul", long: "July" },
  { short: "Aug", long: "August" },
  { short: "Sep", long: "September" },
  { short: "Oct", long: "October" },
  { short: "Nov", long: "November" },
  { short: "Dec", long: "December" },
] as const;

const MIN_YEAR = Number(MIN_DATE_KEY.slice(0, 4));
const MAX_YEAR = Number(MAX_DATE_KEY.slice(0, 4));

const ICON_CHIP_CLASS =
  "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-medium text-muted transition-[background-color,color,transform] duration-150 hover:bg-surface-muted hover:text-on-surface active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-60";

const ADD_CHIP_CLASS =
  "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-primary px-2.5 text-xs font-medium text-on-primary transition-[background-color,color,transform] duration-150 hover:bg-primary-hover active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-60";

const TASK_CHIP_CLASS =
  "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-outline-strong bg-surface px-2.5 text-xs font-medium text-on-surface transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-60";

const YEAR_BUTTON_CLASS =
  "grid size-10 shrink-0 place-items-center rounded-lg text-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-40 md:size-8";

// Phone top bar controls: 40px round targets that clear the touch minimum.
const MOBILE_STEP_CLASS =
  "inline-flex size-10 shrink-0 items-center justify-center rounded-full text-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface active:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-40";

const MOBILE_ADD_CLASS =
  "inline-flex h-10 shrink-0 items-center justify-center gap-1 rounded-full bg-primary px-3.5 text-[0.8125rem] font-semibold text-on-primary transition-colors duration-150 hover:bg-primary-hover active:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-60";

const MOBILE_MENU_CLASS =
  "inline-flex size-10 shrink-0 items-center justify-center rounded-full text-on-surface transition-colors duration-150 hover:bg-surface-muted active:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

/**
 * Month name button for the calendar toolbar. It has no arrows: click the
 * month name to open a month picker for any year from 2000 to 2100.
 */
function MonthSwitcher({
  monthLabel,
  anchorKey,
  todayKey,
  onSelectMonth,
  onToday,
}: {
  monthLabel: string;
  anchorKey: DateKey;
  todayKey: DateKey;
  onSelectMonth: (year: number, monthIndex: number) => void;
  onToday: () => void;
}) {
  const [open, setOpen] = useState(false);
  const selectedYear = Number(anchorKey.slice(0, 4));
  const selectedMonth = Number(anchorKey.slice(5, 7)) - 1;
  const [viewYear, setViewYear] = useState(selectedYear);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const selectedRef = useRef<HTMLButtonElement>(null);
  const monthRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const panelId = useId();
  const todayYear = Number(todayKey.slice(0, 4));
  const todayMonth = Number(todayKey.slice(5, 7)) - 1;

  useEffect(() => {
    if (!open) return;
    selectedRef.current?.focus();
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

  function toggle() {
    if (!open) setViewYear(selectedYear);
    setOpen((value) => !value);
  }

  function pickMonth(monthIndex: number) {
    onSelectMonth(viewYear, monthIndex);
    setOpen(false);
    buttonRef.current?.focus();
  }

  function pickToday() {
    onToday();
    setOpen(false);
    buttonRef.current?.focus();
  }

  return (
    <div ref={rootRef} className="relative min-w-0">
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`Switch month, ${monthLabel}`}
        title="Switch month"
        className="inline-flex h-10 max-w-full min-w-0 items-center gap-1 rounded-full px-2.5 text-sm font-semibold text-on-surface transition-colors duration-150 hover:bg-surface-muted active:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:h-9 md:rounded-lg md:px-2 md:text-[13px]"
      >
        <span className="truncate min-[380px]:hidden">
          {formatMonthShort(anchorKey)} {anchorKey.slice(0, 4)}
        </span>
        <span className="hidden truncate min-[380px]:inline">{monthLabel}</span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "size-4 shrink-0 text-muted transition-transform duration-150 md:size-3.5",
            open && "rotate-180",
          )}
          strokeWidth={1.75}
        />
      </button>

      {open ? (
        <div
          id={panelId}
          role="dialog"
          aria-label="Switch month"
          className="menu-enter absolute left-0 top-[calc(100%+0.375rem)] z-50 w-[18.5rem] max-w-[calc(100vw-3.5rem)] rounded-xl border border-outline bg-[color-mix(in_oklab,var(--surface)_92%,transparent)] p-2.5 shadow-panel backdrop-blur-xl md:w-[16.5rem] md:max-w-[calc(100vw-4rem)] md:p-2"
        >
          <div className="flex items-center justify-between gap-1 pb-1">
            <button
              type="button"
              onClick={() => setViewYear((year) => Math.max(MIN_YEAR, year - 1))}
              disabled={viewYear <= MIN_YEAR}
              aria-label="Previous year"
              title="Previous year"
              className={YEAR_BUTTON_CLASS}
            >
              <ChevronLeft
                aria-hidden="true"
                className="size-4"
                strokeWidth={1.75}
              />
            </button>
            <span
              aria-live="polite"
              className="tnum text-sm font-semibold text-on-surface"
            >
              {viewYear}
            </span>
            <button
              type="button"
              onClick={() => setViewYear((year) => Math.min(MAX_YEAR, year + 1))}
              disabled={viewYear >= MAX_YEAR}
              aria-label="Next year"
              title="Next year"
              className={YEAR_BUTTON_CLASS}
            >
              <ChevronRight
                aria-hidden="true"
                className="size-4"
                strokeWidth={1.75}
              />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1">
            {MONTHS.map((month, index) => {
              const isSelected =
                viewYear === selectedYear && index === selectedMonth;
              const isThisMonth =
                viewYear === todayYear && index === todayMonth;
              return (
                <button
                  key={month.short}
                  ref={(node) => {
                    monthRefs.current[index] = node;
                    if (node && isSelected) selectedRef.current = node;
                  }}
                  type="button"
                  onClick={() => pickMonth(index)}
                  onKeyDown={(event) => {
                    const step =
                      event.key === "ArrowRight"
                        ? 1
                        : event.key === "ArrowLeft"
                          ? -1
                          : event.key === "ArrowDown"
                            ? 3
                            : event.key === "ArrowUp"
                              ? -3
                              : 0;
                    if (step === 0) return;
                    event.preventDefault();
                    const next = (index + step + 12) % 12;
                    monthRefs.current[next]?.focus();
                  }}
                  aria-label={`${month.long} ${viewYear}`}
                  aria-pressed={isSelected}
                  aria-current={isThisMonth ? "date" : undefined}
                  className={cn(
                    "tnum h-11 rounded-lg text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:h-9 md:text-[13px]",
                    isSelected
                      ? "bg-primary text-on-primary hover:bg-primary-hover"
                      : isThisMonth
                        ? "bg-surface-muted text-primary hover:bg-surface-muted/75"
                        : "text-on-surface hover:bg-surface-muted",
                  )}
                >
                  {month.short}
                </button>
              );
            })}
          </div>

          <div className="mt-1.5 border-t border-outline pt-1.5">
            <button
              type="button"
              onClick={pickToday}
              className="flex h-11 w-full items-center justify-center rounded-lg text-sm font-medium text-on-surface transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:h-8 md:text-xs"
            >
              Go to today
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * One row above the calendar: Add event, the month picker, upload, search,
 * and sync on the left; the Week / Month / Agenda view switcher and the
 * sport filter on the right.
 */
export function CalendarToolbar({
  periodTitle,
  monthLabel,
  anchorKey,
  todayKey,
  onSelectMonth,
  onToday,
  onShiftPeriod,
  onAddEvent,
  addEventButtonRef,
  showAddEvent,
  onAddTask,
  showAddTask,
  onUpload,
  showUpload,
  onSearch,
  onSync,
  syncing,
  view,
  onViewChange,
  sportGroups,
  selectedSports,
  onSportsChange,
  children,
}: {
  periodTitle: string;
  monthLabel: string;
  anchorKey: DateKey;
  todayKey: DateKey;
  onSelectMonth: (year: number, monthIndex: number) => void;
  onToday: () => void;
  /** Move to the previous or next week or month. */
  onShiftPeriod: (direction: -1 | 1) => void;
  onAddEvent: () => void;
  addEventButtonRef: RefObject<HTMLButtonElement | null>;
  showAddEvent: boolean;
  onAddTask: () => void;
  showAddTask: boolean;
  onUpload: () => void;
  showUpload: boolean;
  onSearch: () => void;
  onSync: () => void;
  syncing: boolean;
  view: CalendarViewMode;
  onViewChange: (view: CalendarViewMode) => void;
  sportGroups: readonly SportGroupId[];
  selectedSports: ReadonlySet<SportGroupId>;
  onSportsChange: (next: Set<SportGroupId>) => void;
  /** Extra right-side items, such as the optional progress week pill. */
  children?: ReactNode;
}) {
  // Keep the sync icon turning for a moment after the click, even when the
  // cached data comes back almost at once.
  const [spinning, setSpinning] = useState(false);
  const spinTimerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (spinTimerRef.current !== null) {
        window.clearTimeout(spinTimerRef.current);
      }
    },
    [],
  );

  function handleSyncClick() {
    if (spinning) return;
    setSpinning(true);
    if (spinTimerRef.current !== null) {
      window.clearTimeout(spinTimerRef.current);
    }
    spinTimerRef.current = window.setTimeout(() => {
      setSpinning(false);
      spinTimerRef.current = null;
    }, 900);
    onSync();
  }

  const syncActive = syncing || spinning;
  const [menuOpen, setMenuOpen] = useState(false);
  const periodWord = view === "week" ? "week" : "month";

  return (
    <div className="border-b border-outline">
      {/* Phone bar: one compact row with period arrows, month picker, Add, and options. */}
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
        <div className="ml-auto flex shrink-0 items-center gap-1 pl-1">
          {showAddEvent ? (
            <button
              type="button"
              onClick={onAddEvent}
              data-calendar-add=""
              aria-label="Add event"
              className={MOBILE_ADD_CLASS}
            >
              <Plus
                aria-hidden="true"
                className="size-4 shrink-0"
                strokeWidth={2}
              />
              Add
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            aria-controls="calendar-mobile-menu"
            aria-label="Calendar options"
            title="Calendar options"
            className={MOBILE_MENU_CLASS}
          >
            <SlidersHorizontal
              aria-hidden="true"
              className="size-5 shrink-0"
              strokeWidth={1.75}
            />
          </button>
        </div>
      </div>

      <div className="hidden flex-wrap items-center gap-x-2 gap-y-1.5 px-3 py-2 md:flex md:px-4">
        <div className="flex min-w-0 flex-wrap items-center gap-0.5 sm:gap-1">
          {showAddEvent ? (
            <button
              ref={addEventButtonRef}
              type="button"
              onClick={onAddEvent}
              data-calendar-add=""
              aria-label="Add event"
              title="Add event"
              className={ADD_CHIP_CLASS}
            >
              <Plus
                aria-hidden="true"
                className="size-4 shrink-0"
                strokeWidth={2}
              />
              <span className="hidden lg:inline">Add event</span>
            </button>
          ) : null}

          {showAddTask ? (
            <button
              type="button"
              onClick={onAddTask}
              aria-label="Add Google Task"
              title="Add Google Task"
              className={TASK_CHIP_CLASS}
            >
              <ListChecks
                aria-hidden="true"
                className="size-4 shrink-0"
                strokeWidth={1.75}
              />
              <span className="hidden lg:inline">Add task</span>
            </button>
          ) : null}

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

          <span
            aria-hidden="true"
            className="mx-0.5 hidden h-5 w-px shrink-0 bg-outline sm:block"
          />

          {showUpload ? (
            <button
              type="button"
              onClick={onUpload}
              aria-label="Upload or add activity"
              title="Upload or add activity"
              className={ICON_CHIP_CLASS}
            >
              <Upload
                aria-hidden="true"
                className="size-4 shrink-0"
                strokeWidth={1.75}
              />
            </button>
          ) : null}
          <button
            type="button"
            onClick={onSearch}
            aria-label="Search the site"
            title="Search the site"
            className={ICON_CHIP_CLASS}
          >
            <Search
              aria-hidden="true"
              className="size-4 shrink-0"
              strokeWidth={1.75}
            />
          </button>
          <button
            type="button"
            onClick={handleSyncClick}
            aria-label={syncActive ? "Syncing calendar" : "Sync calendar"}
            title="Sync calendar"
            aria-busy={syncActive}
            disabled={syncActive}
            className={cn(ICON_CHIP_CLASS, syncActive && "text-on-surface")}
          >
            <RefreshCw
              aria-hidden="true"
              className={cn(
                "size-4 shrink-0",
                syncActive && "animate-spin motion-reduce:animate-none",
              )}
              strokeWidth={1.75}
            />
          </button>
        </div>

        <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
          {children}
          <SegmentedControl
            name="calendarView"
            value={view}
            options={VIEW_OPTIONS}
            onChange={onViewChange}
            size="md"
          />
          {sportGroups.length > 0 ? (
            <SportDropdown
              groups={sportGroups}
              selected={selectedSports}
              onChange={onSportsChange}
            />
          ) : null}
          <CalendarDisplayMenu />
        </div>
      </div>

      {menuOpen ? (
        <CalendarMobileMenu
          view={view}
          onViewChange={onViewChange}
          onToday={onToday}
          onUpload={onUpload}
          showUpload={showUpload}
          onAddTask={onAddTask}
          showAddTask={showAddTask}
          onSearch={onSearch}
          onSync={handleSyncClick}
          syncing={syncActive}
          sportGroups={sportGroups}
          selectedSports={selectedSports}
          onSportsChange={onSportsChange}
          onClose={() => setMenuOpen(false)}
        />
      ) : null}
    </div>
  );
}
