"use client";

import { useEffect, useId, useRef } from "react";
import {
  CalendarDays,
  ListChecks,
  RefreshCw,
  Search,
  Upload,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  CalendarDisplayControls,
  DEFAULT_CALENDAR_SOURCES,
  type CalendarSources,
} from "@/components/calendar/calendar-display-menu";
import {
  SegmentedControl,
  type SegmentedOption,
} from "@/components/ui/segmented-control";
import { SportFilter } from "@/components/ui/sport-filter";
import type { CalendarView as CalendarViewMode } from "@/lib/prefs";
import type { SportGroupId } from "@/lib/sports";
import { cn } from "@/lib/utils";

const VIEW_OPTIONS: readonly SegmentedOption<CalendarViewMode>[] = [
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
  { value: "agenda", label: "Agenda" },
];

type MenuAction = {
  key: string;
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  busy?: boolean;
};

/**
 * Phone calendar options sheet. The top bar keeps only the period controls,
 * Add, and this button; view, quick actions, sport filter, and display
 * switches live here so the calendar keeps its space. The sport chips on a
 * phone are separate from the desktop settings list inside
 * CalendarDisplayControls.
 */
export function CalendarMobileMenu({
  view,
  onViewChange,
  onToday,
  onUpload,
  showUpload,
  onAddTask,
  showAddTask,
  onSearch,
  onSync,
  syncing,
  sportGroups,
  selectedSports,
  onSportsChange,
  sources = DEFAULT_CALENDAR_SOURCES,
  onClose,
}: {
  view: CalendarViewMode;
  onViewChange: (view: CalendarViewMode) => void;
  onToday: () => void;
  onUpload: () => void;
  showUpload: boolean;
  onAddTask: () => void;
  showAddTask: boolean;
  onSearch: () => void;
  onSync: () => void;
  syncing: boolean;
  sportGroups: readonly SportGroupId[];
  selectedSports: ReadonlySet<SportGroupId>;
  onSportsChange: (next: Set<SportGroupId>) => void;
  sources?: CalendarSources;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const sportsLabelId = useId();
  const displayLabelId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    const previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    closeButtonRef.current?.focus({ preventScroll: true });
    return () => {
      if (dialog.open) dialog.close();
      document.documentElement.style.overflow = previousOverflow;
    };
  }, []);

  function runAndClose(action: () => void) {
    onClose();
    action();
  }

  const actions: MenuAction[] = [];
  if (showUpload) {
    actions.push({
      key: "upload",
      label: "Add activity",
      icon: Upload,
      onClick: () => runAndClose(onUpload),
    });
  }
  if (showAddTask) {
    actions.push({
      key: "task",
      label: "Add task",
      icon: ListChecks,
      onClick: () => runAndClose(onAddTask),
    });
  }
  actions.push({
    key: "search",
    label: "Search",
    icon: Search,
    onClick: () => runAndClose(onSearch),
  });
  actions.push({
    key: "sync",
    label: "Sync",
    icon: RefreshCw,
    onClick: () => runAndClose(onSync),
    busy: syncing,
  });

  return (
    <dialog
      ref={dialogRef}
      id="calendar-mobile-menu"
      className="sheet-dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="pointer-events-none flex h-full w-full items-end justify-center">
        <div className="sheet-panel pointer-events-auto flex max-h-[90dvh] w-full max-w-[600px] flex-col overflow-hidden rounded-t-3xl bg-surface text-on-surface shadow-panel">
          <div className="border-b border-outline px-5 pb-1 pt-2">
            <div
              aria-hidden="true"
              className="mx-auto mb-2 h-1 w-10 rounded-full bg-outline"
            />
            <div className="flex items-center justify-between gap-3">
              <h2
                id={titleId}
                className="text-base font-semibold text-on-surface"
              >
                Calendar options
              </h2>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={onClose}
                aria-label="Close calendar options"
                className="grid size-10 shrink-0 place-items-center rounded-full text-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <X aria-hidden="true" className="size-5" strokeWidth={1.75} />
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-4">
            <section aria-label="Calendar view" className="space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-xs font-semibold text-muted">View</h3>
                <button
                  type="button"
                  onClick={() => runAndClose(onToday)}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full border border-outline-strong bg-surface px-3.5 text-xs font-medium text-on-surface transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <CalendarDays
                    aria-hidden="true"
                    className="size-4"
                    strokeWidth={1.75}
                  />
                  Go to today
                </button>
              </div>
              <SegmentedControl
                name="mobileCalendarView"
                value={view}
                options={VIEW_OPTIONS}
                onChange={(next) => runAndClose(() => onViewChange(next))}
                size="md"
                className="grid w-full grid-cols-3"
              />
            </section>

            <section aria-label="Calendar actions" className="space-y-2.5">
              <h3 className="text-xs font-semibold text-muted">Actions</h3>
              <div className="grid grid-cols-2 gap-2">
                {actions.map((action) => {
                  const Icon = action.icon;
                  return (
                    <button
                      key={action.key}
                      type="button"
                      onClick={action.onClick}
                      disabled={action.busy}
                      aria-busy={action.busy || undefined}
                      className="inline-flex h-11 items-center gap-2.5 rounded-xl border border-outline-strong bg-surface px-3.5 text-sm font-medium text-on-surface transition-colors duration-150 hover:bg-surface-muted disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      <Icon
                        aria-hidden="true"
                        className={cn(
                          "size-4 shrink-0 text-muted",
                          action.busy &&
                            "animate-spin text-on-surface motion-reduce:animate-none",
                        )}
                        strokeWidth={1.75}
                      />
                      <span className="truncate">{action.label}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {sportGroups.length > 0 ? (
              <section aria-labelledby={sportsLabelId} className="space-y-2.5">
                <h3
                  id={sportsLabelId}
                  className="text-xs font-semibold text-muted"
                >
                  Sports
                </h3>
                <SportFilter
                  groups={sportGroups}
                  selected={selectedSports}
                  onChange={onSportsChange}
                  labelledBy={sportsLabelId}
                />
              </section>
            ) : null}

            <section aria-labelledby={displayLabelId} className="space-y-1.5">
              <h3
                id={displayLabelId}
                className="px-2 text-xs font-semibold text-muted"
              >
                Display
              </h3>
              <CalendarDisplayControls sources={sources} />
            </section>
          </div>

          <div className="border-t border-outline px-5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3">
            <button
              type="button"
              onClick={onClose}
              className="h-11 w-full rounded-full border border-outline-strong bg-surface text-sm font-medium text-on-surface transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
