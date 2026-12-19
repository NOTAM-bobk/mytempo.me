"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ChevronRight, Search, X } from "lucide-react";
import { SportTile } from "@/components/ui/sport-mark";
import { searchCalendar } from "@/lib/calendar-search";
import { formatDayLong } from "@/lib/calendar-format";
import type { DateKey } from "@/lib/date-keys";
import type {
  ActivitySummary,
  CalendarEventSummary,
} from "@/lib/intervals/types";
import { getSportGroup } from "@/lib/sports";

/**
 * Search the loaded calendar window. Activity results open the activity
 * insights page; planned events open that day's insights card.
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
    () => searchCalendar(activities, events, query),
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
      <div className="pointer-events-none flex h-full w-full items-end justify-center sm:items-center sm:p-6">
        <div className="sheet-panel pointer-events-auto flex max-h-[88dvh] w-full max-w-[560px] flex-col overflow-hidden rounded-xl border border-outline bg-surface text-on-surface shadow-panel sm:max-h-[80dvh] sm:rounded-xl">
          <div className="flex items-start justify-between gap-4 border-b border-outline px-5 pb-4 pt-5 sm:px-6">
            <div className="min-w-0">
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-muted">
                Calendar
              </p>
              <h2
                id={`${listId}-title`}
                className="display-title mt-0.5 text-[clamp(1.35rem,5vw,1.65rem)] text-on-surface"
              >
                Search
              </h2>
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
              <span className="sr-only">Search activities and events</span>
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 size-4 text-muted"
              />
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search activities and events"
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
                Type a name, sport, or note to search this calendar view.
              </p>
            ) : results.length === 0 ? (
              <p className="px-2 py-6 text-center text-sm text-muted">
                No activities or events match &quot;{trimmedQuery}&quot;.
              </p>
            ) : (
              <>
                <p className="px-2 pb-2 text-xs text-muted" role="status">
                  {results.length} {results.length === 1 ? "result" : "results"}
                </p>
                <ul className="space-y-1">
                  {results.map((result) => {
                    const dateLabel = result.date
                      ? formatDayLong(result.date)
                      : "No date";
                    const className =
                      "group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors duration-150 hover:bg-surface-muted/70 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary";
                    const content = (
                      <>
                        <SportTile
                          group={getSportGroup(
                            result.kind === "activity"
                              ? result.activity.type
                              : result.event.type,
                          )}
                          size="sm"
                          muted={
                            result.kind === "activity" &&
                            result.activity.limited
                          }
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-on-surface transition-colors group-hover:text-primary">
                            {result.title}
                          </span>
                          <span className="mt-0.5 block truncate text-xs text-muted">
                            {[result.meta, dateLabel]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </span>
                        <span className="hidden shrink-0 rounded-full bg-surface-container px-2 py-0.5 text-[0.65rem] font-medium text-muted sm:inline">
                          {result.kind === "activity" ? "Activity" : "Event"}
                        </span>
                        <ChevronRight
                          aria-hidden="true"
                          className="size-4 shrink-0 text-muted transition-colors group-hover:text-on-surface"
                        />
                      </>
                    );

                    return (
                      <li key={`${result.kind}-${result.id}`}>
                        {result.kind === "activity" ? (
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
