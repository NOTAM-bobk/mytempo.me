"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ChevronRight, Compass, Search, Wrench, X } from "lucide-react";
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
 * insights card.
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
    inputRef.current?.focus();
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
      aria-labelledby={`${listId}-title`}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {/* Centered, then lifted by 8vh so it sits a little above the middle. */}
      <div
        className="pointer-events-none flex h-full w-full items-end justify-center pb-[8vh] sm:items-center sm:px-6"
        onClick={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
      >
        <div className="sheet-panel pointer-events-auto flex max-h-[78dvh] w-full max-w-[560px] flex-col overflow-hidden rounded-xl border border-outline bg-surface text-on-surface shadow-panel sm:max-h-[72dvh] sm:rounded-xl">
          <div className="flex items-start justify-between gap-4 border-b border-outline px-5 pb-4 pt-5 sm:px-6">
            <div className="min-w-0">
              <h2
                id={`${listId}-title`}
                className="display-title text-[clamp(1.35rem,5vw,1.65rem)] text-on-surface"
              >
                Search
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                Pages, tools, activities, and events
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close search"
              className="grid size-10 shrink-0 place-items-center rounded-xl border border-outline-strong bg-surface text-muted transition-colors hover:bg-surface-muted hover:text-on-surface"
            >
              <X aria-hidden="true" className="size-5" />
            </button>
          </div>

          <div className="border-b border-outline px-5 py-3.5 sm:px-6">
            <label className="relative flex items-center">
              <span className="sr-only">Search the whole site</span>
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 size-4 text-muted"
              />
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search the whole site"
                autoComplete="off"
                aria-controls={listId}
                className="h-11 w-full rounded-xl border border-outline bg-surface pl-9 pr-3 text-sm text-on-surface outline-none transition-colors placeholder:text-muted/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
            </label>
          </div>

          <div
            id={listId}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 sm:px-4"
          >
            {trimmedQuery.length === 0 ? (
              <p className="px-2 py-6 text-center text-sm text-muted">
                Type a page, tool, activity, sport, or note to search the whole
                site.
              </p>
            ) : results.length === 0 ? (
              <p className="px-2 py-6 text-center text-sm text-muted">
                Nothing on the site matches &quot;{trimmedQuery}&quot;.
              </p>
            ) : (
              <>
                <p className="px-2 pb-2 text-xs text-muted" role="status">
                  {results.length} {results.length === 1 ? "result" : "results"}
                </p>
                <ul className="space-y-1">
                  {results.map((result) => {
                    const className =
                      "group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors duration-150 hover:bg-surface-muted/70 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary";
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
                        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-surface-container text-muted">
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
              </>
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
}
