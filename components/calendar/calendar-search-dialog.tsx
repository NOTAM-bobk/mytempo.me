"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ChevronRight, Compass, Search, Wrench } from "lucide-react";
import { SportTile } from "@/components/ui/sport-mark";
import { searchSite } from "@/lib/site-search";
import { formatDayLong } from "@/lib/calendar-format";
import type { DateKey } from "@/lib/date-keys";
import type {
  ActivitySummary,
  CalendarEventSummary,
} from "@/lib/intervals/types";
import { getSportGroup } from "@/lib/sports";

/**
 * Site search. Page, settings, and tool results open their page. Activity
 * results open the activity insights page; planned events open that day's
 * insights card. The overlay closes on Escape or a click anywhere outside the
 * search bar and its live results.
 */
export function CalendarSearchDialog({
  activities,
  events,
  onClose,
  onSelectDay,
}: {
  activities: readonly ActivitySummary[];
  events: readonly CalendarEventSummary[];
  onClose: () => void;
  onSelectDay: (day: DateKey) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [query, setQuery] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    const previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    if (window.matchMedia("(pointer: fine)").matches) {
      inputRef.current?.focus();
    }
    return () => {
      if (dialog.open) dialog.close();
      document.documentElement.style.overflow = previousOverflow;
    };
  }, []);

  const results = useMemo(
    () => searchSite(activities, events, query),
    [activities, events, query],
  );
  const trimmedQuery = query.trim();

  return (
    <dialog
      ref={dialogRef}
      className="sheet-dialog"
      aria-label="Search the site"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {/* The wrapper ignores pointer events, so a click outside the bar and
          results closes the dialog through the handler above. */}
      <div className="pointer-events-none flex h-full w-full items-start justify-center px-4 pt-[max(1rem,9dvh)] sm:px-6 sm:pt-[12dvh]">
        <div className="pointer-events-auto w-full max-w-[560px]">
          <label className="relative flex items-center">
            <span className="sr-only">Search the whole site</span>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-4 top-1/2 size-[1.125rem] -translate-y-1/2 text-muted"
              strokeWidth={2}
            />
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search the whole site"
              autoComplete="off"
              aria-controls={listId}
              className="h-12 w-full rounded-full border border-outline-strong/70 bg-surface pl-11 pr-4 text-[0.9375rem] text-on-surface shadow-panel outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-muted/70 focus-visible:border-primary/50 focus-visible:ring-4 focus-visible:ring-primary/15 sm:h-[3.25rem]"
            />
          </label>

          {trimmedQuery.length > 0 ? (
            <div
              id={listId}
              className="sheet-panel mt-2.5 max-h-[min(62dvh,27rem)] overflow-y-auto overscroll-contain rounded-2xl border border-outline/70 bg-surface p-1.5 text-on-surface shadow-panel"
            >
              <p role="status" className="sr-only">
                {results.length === 0
                  ? "No results"
                  : `${results.length} ${results.length === 1 ? "result" : "results"}`}
              </p>
              {results.length === 0 ? (
                <p className="px-3 py-6 text-center text-sm text-muted">
                  No matches for &quot;{trimmedQuery}&quot;.
                </p>
              ) : (
                <ul className="space-y-0.5">
                  {results.map((result) => {
                    const className =
                      "group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors duration-150 hover:bg-surface-muted/70 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring";
                    const isCalendarResult =
                      result.kind === "activity" || result.kind === "event";
                    const badge = isCalendarResult
                      ? result.kind === "activity"
                        ? "Activity"
                        : "Event"
                      : result.category;
                    const subtitle = isCalendarResult
                      ? [
                          result.meta,
                          result.date
                            ? formatDayLong(result.date)
                            : "No date",
                        ]
                          .filter(Boolean)
                          .join(" · ")
                      : result.subtitle;
                    const leading =
                      result.kind === "activity" ? (
                        <SportTile
                          group={getSportGroup(result.activity.type)}
                          size="sm"
                          muted={result.activity.limited}
                        />
                      ) : result.kind === "event" ? (
                        <SportTile
                          group={getSportGroup(result.event.type)}
                          size="sm"
                        />
                      ) : (
                        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-surface-container text-muted">
                          {result.category === "Tool" ? (
                            <Wrench
                              aria-hidden="true"
                              className="size-4"
                              strokeWidth={1.8}
                            />
                          ) : (
                            <Compass
                              aria-hidden="true"
                              className="size-4"
                              strokeWidth={1.8}
                            />
                          )}
                        </span>
                      );
                    const content = (
                      <>
                        {leading}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-on-surface transition-colors group-hover:text-primary">
                            {result.title}
                          </span>
                          <span className="mt-0.5 block truncate text-xs text-muted">
                            {subtitle}
                          </span>
                        </span>
                        <span className="hidden shrink-0 rounded-full bg-surface-container px-2 py-0.5 text-[0.65rem] font-medium text-muted sm:inline">
                          {badge}
                        </span>
                        <ChevronRight
                          aria-hidden="true"
                          className="size-4 shrink-0 text-muted transition-colors group-hover:text-on-surface"
                        />
                      </>
                    );

                    return (
                      <li key={`${result.kind}-${result.id}`}>
                        {result.kind === "page" ? (
                          <Link
                            href={result.href}
                            onClick={onClose}
                            className={className}
                          >
                            {content}
                          </Link>
                        ) : result.kind === "activity" ? (
                          <Link
                            href={`/activities/${encodeURIComponent(result.id)}`}
                            onClick={onClose}
                            className={className}
                          >
                            {content}
                          </Link>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              if (result.date) {
                                onSelectDay(result.date);
                              } else {
                                onClose();
                              }
                            }}
                            className={className}
                          >
                            {content}
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </dialog>
  );
}
