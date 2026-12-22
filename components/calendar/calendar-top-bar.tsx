"use client";

import { useEffect, useId, useRef, useState, type RefObject } from "react";
import { Ellipsis, Plus, RefreshCw, Search, Upload } from "lucide-react";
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

const MENU_ROW_CLASS =
  "flex h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] font-medium text-on-surface transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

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
      size="md"
      className={cn("shrink-0", className)}
    />
  );
}

/**
 * Calendar actions that sit in the right side of the app top bar. Rendered
 * through a portal into the AppShell top bar slot so phones and desktops share
 * the same header area. Phones show only the primary Add event button; upload,
 * search, and refresh move into CalendarMoreMenu.
 */
export function CalendarTopBar({
  onUpload,
  onSearch,
  onRefresh,
  onAddEvent,
  refreshing,
  addDisabled,
  addEventButtonRef,
  showUpload = true,
  showAddEvent = true,
}: {
  onUpload: () => void;
  onSearch: () => void;
  onRefresh: () => void;
  onAddEvent: () => void;
  refreshing: boolean;
  addDisabled: boolean;
  addEventButtonRef: RefObject<HTMLButtonElement | null>;
  /** Upload needs intervals.icu; hide it for account-only calendars. */
  showUpload?: boolean;
  /** Add event needs intervals.icu; hide it for account-only calendars. */
  showAddEvent?: boolean;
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
        <div className="hidden items-center gap-0.5 md:flex">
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
            aria-label={
              refreshActive ? "Refreshing calendar" : "Refresh calendar"
            }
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
          {showAddEvent ? (
            <span
              aria-hidden="true"
              className="mx-1 h-5 w-px shrink-0 bg-outline"
            />
          ) : null}
        </div>
        {showAddEvent ? (
          <button
            ref={addEventButtonRef}
            type="button"
            onClick={onAddEvent}
            disabled={addDisabled}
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
      </nav>
      <span
        aria-hidden="true"
        className="mx-0.5 hidden h-5 w-px shrink-0 bg-outline md:block"
      />
    </>
  );
}

/**
 * Compact action menu for phones. Upload, search, and refresh stay reachable
 * without crowding the top bar. Hidden from md up, where those actions sit in
 * the top bar.
 */
export function CalendarMoreMenu({
  onUpload,
  onSearch,
  onRefresh,
  refreshing,
  showUpload = true,
  className,
}: {
  onUpload: () => void;
  onSearch: () => void;
  onRefresh: () => void;
  refreshing: boolean;
  showUpload?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const firstItemRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    firstItemRef.current?.focus();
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
    <div
      ref={rootRef}
      className={cn("relative md:hidden", className)}
      onBlur={(event) => {
        if (!rootRef.current?.contains(event.relatedTarget as Node | null)) {
          setOpen(false);
        }
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label="More calendar actions"
        aria-expanded={open}
        aria-controls={panelId}
        title="More calendar actions"
        className="grid size-9 shrink-0 place-items-center rounded-lg text-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <Ellipsis
          aria-hidden="true"
          className="size-5 shrink-0"
          strokeWidth={1.75}
        />
      </button>

      {open ? (
        <div
          id={panelId}
          role="group"
          aria-label="Calendar actions"
          className="menu-enter absolute right-0 top-[calc(100%+0.375rem)] z-50 w-56 max-w-[calc(100vw-1.5rem)] rounded-xl border border-outline bg-[color-mix(in_oklab,var(--surface)_92%,transparent)] p-1.5 shadow-panel backdrop-blur-xl"
        >
          <button
            ref={firstItemRef}
            type="button"
            onClick={() => {
              setOpen(false);
              onSearch();
            }}
            className={MENU_ROW_CLASS}
          >
            <Search
              aria-hidden="true"
              className="size-4 shrink-0 text-muted"
              strokeWidth={1.75}
            />
            Search site
          </button>
          {showUpload ? (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onUpload();
              }}
              className={MENU_ROW_CLASS}
            >
              <Upload
                aria-hidden="true"
                className="size-4 shrink-0 text-muted"
                strokeWidth={1.75}
              />
              Upload activity
            </button>
          ) : null}
          <button
            type="button"
            disabled={refreshing}
            onClick={() => {
              setOpen(false);
              onRefresh();
            }}
            className={cn(
              MENU_ROW_CLASS,
              "disabled:pointer-events-none disabled:opacity-60",
            )}
          >
            <RefreshCw
              aria-hidden="true"
              className={cn(
                "size-4 shrink-0 text-muted",
                refreshing && "animate-spin motion-reduce:animate-none",
              )}
              strokeWidth={1.75}
            />
            {refreshing ? "Refreshing..." : "Refresh calendar"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
