"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { Plus, RefreshCw, Search, Upload } from "lucide-react";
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
  "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-medium text-muted transition-[background-color,color,transform] duration-150 hover:bg-surface-muted hover:text-on-surface active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60";

const ADD_CHIP_CLASS =
  "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-primary px-2.5 text-xs font-medium text-on-primary transition-[background-color,color,transform] duration-150 hover:bg-primary-hover active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:pointer-events-none disabled:opacity-60";

/** Calendar | Map view switcher. It sits at the start of the top bar. */
export function CalendarModeSwitcher({
  screenMode,
  onScreenModeChange,
  className,
}: {
  screenMode: CalendarScreenMode;
  onScreenModeChange: (mode: CalendarScreenMode) => void;
  className?: string;
}) {
  return (
    <SegmentedControl
      name="calendarMode"
      value={screenMode}
      options={SCREEN_MODE_OPTIONS}
      onChange={onScreenModeChange}
      className={cn("shrink-0", className)}
    />
  );
}

/**
 * Calendar actions that sit in the right side of the app top bar. Rendered
 * through a portal into the AppShell top bar slot so phones and desktops share
 * the same header area. Upload, search, and refresh are icon-only buttons.
 */
export function CalendarTopBar({
  onUpload,
  onSearch,
  onRefresh,
  onAddEvent,
  refreshing,
  addDisabled,
  addEventButtonRef,
}: {
  onUpload: () => void;
  onSearch: () => void;
  onRefresh: () => void;
  onAddEvent: () => void;
  refreshing: boolean;
  addDisabled: boolean;
  addEventButtonRef: RefObject<HTMLButtonElement | null>;
}) {
  // Keep the refresh icon turning for a moment after the click, even when the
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

  function handleRefreshClick() {
    if (spinning) return;
    setSpinning(true);
    if (spinTimerRef.current !== null) {
      window.clearTimeout(spinTimerRef.current);
    }
    spinTimerRef.current = window.setTimeout(() => {
      setSpinning(false);
      spinTimerRef.current = null;
    }, 900);
    onRefresh();
  }

  const refreshActive = refreshing || spinning;

  return (
    <>
      <nav
        aria-label="Calendar actions"
        className="flex min-w-0 items-center gap-0.5"
      >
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
          onClick={handleRefreshClick}
          aria-label={refreshActive ? "Refreshing calendar" : "Refresh calendar"}
          title="Refresh calendar"
          aria-busy={refreshActive}
          disabled={refreshActive}
          className={cn(ICON_CHIP_CLASS, refreshActive && "text-on-surface")}
        >
          <RefreshCw
            aria-hidden="true"
            className={cn(
              "size-4 shrink-0",
              refreshActive && "animate-spin motion-reduce:animate-none",
            )}
            strokeWidth={1.75}
          />
        </button>
        <span
          aria-hidden="true"
          className="mx-1 hidden h-5 w-px shrink-0 bg-outline sm:block"
        />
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
        className="mx-0.5 hidden h-5 w-px shrink-0 bg-outline md:block"
      />
    </>
  );
}
