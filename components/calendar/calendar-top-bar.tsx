"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { Plus, RefreshCw, Search, Upload } from "lucide-react";
import { cn } from "@/lib/utils";

const ICON_CHIP_CLASS =
  "inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60 md:size-8";

const ADD_CHIP_CLASS =
  "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-primary px-2.5 text-xs font-medium text-on-primary transition-colors duration-150 hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:pointer-events-none disabled:opacity-60";

/**
 * Upload, search, and refresh for the calendar. Rendered through a portal
 * into the right side of the app top bar beside the account avatar, so phones
 * and desktops use the same controls. On phones each control keeps a 36px
 * touch target.
 */
export function CalendarLeadingActions({
  onUpload,
  onSearch,
  onRefresh,
  refreshing,
  showUpload = true,
}: {
  onUpload: () => void;
  onSearch: () => void;
  onRefresh: () => void;
  refreshing: boolean;
  /** Upload needs intervals.icu; hide it for account-only calendars. */
  showUpload?: boolean;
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
    <nav aria-label="Calendar actions" className="flex min-w-0 items-center gap-0.5">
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
    </nav>
  );
}

/** Primary Add event button, rendered in the left side of the app top bar. */
export function CalendarAddButton({
  onAddEvent,
  disabled,
  buttonRef,
}: {
  onAddEvent: () => void;
  disabled: boolean;
  buttonRef: RefObject<HTMLButtonElement | null>;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onAddEvent}
      disabled={disabled}
      aria-label="Add event"
      title="Add event"
      className={ADD_CHIP_CLASS}
    >
      <Plus aria-hidden="true" className="size-4 shrink-0" strokeWidth={2} />
      <span className="hidden sm:inline">Add event</span>
    </button>
  );
}
