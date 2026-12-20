"use client";

import type { RefObject } from "react";
import { LoaderCircle, Plus, RefreshCw, Search, Upload } from "lucide-react";
import {
  SegmentedControl,
  type SegmentedOption,
} from "@/components/ui/segmented-control";
import { cn } from "@/lib/utils";

export type CalendarScreenMode = "calendar" | "map";

const SCREEN_MODE_OPTIONS: readonly SegmentedOption<CalendarScreenMode>[] = [
  { value: "calendar", label: "Calendar" },
  { value: "map", label: "Map" },
];

const ICON_CHIP_CLASS =
  "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-medium text-muted transition-[background-color,color,transform] duration-150 hover:bg-surface-muted hover:text-on-surface active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

const ADD_CHIP_CLASS =
  "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-primary px-2.5 text-xs font-medium text-on-primary transition-[background-color,color,transform] duration-150 hover:bg-primary-hover active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:pointer-events-none disabled:opacity-60";

/**
 * Calendar actions that sit in the app top bar, in line with the wordmark.
 * Rendered through a portal into the AppShell top bar slot so phones and
 * desktops share the same header area. Upload, search, and refresh are
 * icon-only buttons.
 */
export function CalendarTopBar({
  screenMode,
  onScreenModeChange,
  onUpload,
  onSearch,
  onRefresh,
  onAddEvent,
  refreshing,
  addDisabled,
  addEventButtonRef,
}: {
  screenMode: CalendarScreenMode;
  onScreenModeChange: (mode: CalendarScreenMode) => void;
  onUpload: () => void;
  onSearch: () => void;
  onRefresh: () => void;
  onAddEvent: () => void;
  refreshing: boolean;
  addDisabled: boolean;
  addEventButtonRef: RefObject<HTMLButtonElement | null>;
}) {
  return (
    <>
      <nav
        aria-label="Calendar actions"
        className="flex min-w-0 items-center gap-1"
      >
        <SegmentedControl
          name="calendarMode"
          value={screenMode}
          options={SCREEN_MODE_OPTIONS}
          onChange={onScreenModeChange}
          className="shrink-0"
        />
        <span
          aria-hidden="true"
          className="mx-0.5 hidden h-5 w-px shrink-0 bg-outline sm:block"
        />
        <button
          type="button"
          onClick={onUpload}
          aria-label="Upload or add activity"
          title="Upload or add activity"
          className={ICON_CHIP_CLASS}
        >
          <Upload aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.75} />
        </button>
        <button
          type="button"
          onClick={onSearch}
          aria-label="Search calendar"
          title="Search calendar"
          className={ICON_CHIP_CLASS}
        >
          <Search aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.75} />
        </button>
        <button
          type="button"
          onClick={onRefresh}
          aria-label="Refresh calendar"
          title="Refresh calendar"
          disabled={refreshing}
          className={cn(ICON_CHIP_CLASS, "disabled:opacity-60")}
        >
          {refreshing ? (
            <LoaderCircle
              aria-hidden="true"
              className="size-4 shrink-0 animate-spin"
              strokeWidth={1.75}
            />
          ) : (
            <RefreshCw
              aria-hidden="true"
              className="size-4 shrink-0"
              strokeWidth={1.75}
            />
          )}
        </button>
        <button
          ref={addEventButtonRef}
          type="button"
          onClick={onAddEvent}
          disabled={addDisabled}
          aria-label="Add event"
          title="Add event"
          className={ADD_CHIP_CLASS}
        >
          <Plus aria-hidden="true" className="size-4 shrink-0" strokeWidth={2} />
          <span className="hidden lg:inline">Add event</span>
        </button>
      </nav>
      <span
        aria-hidden="true"
        className="hidden h-5 w-px shrink-0 bg-outline sm:block"
      />
    </>
  );
}
