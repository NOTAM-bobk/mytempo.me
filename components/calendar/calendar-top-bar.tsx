"use client";

import type { RefObject } from "react";
import { LoaderCircle, Plus, RefreshCw, Search, Upload } from "lucide-react";
import { cn } from "@/lib/utils";

const CHIP_CLASS =
  "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-1.5 text-xs font-medium transition-[background-color,color,transform] duration-150 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:px-2.5";

const GHOST_CHIP_CLASS = `${CHIP_CLASS} text-muted hover:bg-surface-muted hover:text-on-surface`;

/**
 * Calendar actions that sit in the app top bar, in line with the wordmark.
 * Rendered through a portal into the AppShell top bar slot so phones and
 * desktops share the same header row.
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
  return (
    <>
      <nav
        aria-label="Calendar actions"
        className="flex items-center gap-1"
      >
        <button
          type="button"
          onClick={onUpload}
          aria-label="Upload or add activity"
          title="Upload or add activity"
          className={GHOST_CHIP_CLASS}
        >
          <Upload
            aria-hidden="true"
            className="size-4 shrink-0"
            strokeWidth={1.75}
          />
          <span className="hidden lg:inline">Upload activity</span>
        </button>
        <button
          type="button"
          onClick={onSearch}
          aria-label="Search calendar"
          title="Search calendar"
          className={GHOST_CHIP_CLASS}
        >
          <Search
            aria-hidden="true"
            className="size-4 shrink-0"
            strokeWidth={1.75}
          />
          <span className="hidden lg:inline">Search</span>
        </button>
        <button
          type="button"
          onClick={onRefresh}
          aria-label="Refresh calendar"
          title="Refresh calendar"
          disabled={refreshing}
          className={cn(GHOST_CHIP_CLASS, "disabled:opacity-60")}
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
          <span className="hidden lg:inline">Refresh</span>
        </button>
        <button
          ref={addEventButtonRef}
          type="button"
          onClick={onAddEvent}
          disabled={addDisabled}
          aria-label="Add event"
          title="Add event"
          className={cn(
            CHIP_CLASS,
            "bg-primary text-on-primary hover:bg-primary-hover disabled:pointer-events-none disabled:opacity-60",
          )}
        >
          <Plus
            aria-hidden="true"
            className="size-4 shrink-0"
            strokeWidth={2}
          />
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
