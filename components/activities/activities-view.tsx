"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDownUp,
  ChevronDown,
  List,
  LoaderCircle,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { ActivityRow } from "@/components/activities/activity-row";
import { DataError } from "@/components/app/data-error";
import { PageHeading } from "@/components/app/page-heading";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { SportFilter } from "@/components/ui/sport-filter";
import { useActivitiesRange } from "@/hooks/use-activities";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import {
  ACTIVITY_PAGE_SIZE,
  ACTIVITY_RANGE_PRESETS,
  ACTIVITY_SORT_OPTIONS,
  filterActivities,
  getPresetRange,
  resolveActivityDateRange,
  sortActivities,
  type ActivityDateRange,
  type ActivityRangePreset,
  type ActivitySort,
} from "@/lib/activities";
import { collectSportGroups } from "@/lib/calendar";
import {
  formatDateRange,
  formatDayLong,
} from "@/lib/calendar-format";
import {
  isValidDateKey,
  MIN_DATE_KEY,
  type DateKey,
} from "@/lib/date-keys";
import type { ActivitySummary } from "@/lib/intervals/types";
import { orderSportGroups, type SportGroupId } from "@/lib/sports";
import { cn } from "@/lib/utils";

const EMPTY_ACTIVITIES: readonly ActivitySummary[] = [];
const EMPTY_SPORTS: ReadonlySet<SportGroupId> = new Set();

function parseSort(value: string): ActivitySort {
  return (
    ACTIVITY_SORT_OPTIONS.find((option) => option.value === value)?.value ??
    "date-desc"
  );
}

function clampDate(value: string, todayKey: DateKey): DateKey {
  if (value < MIN_DATE_KEY) return MIN_DATE_KEY;
  if (value > todayKey) return todayKey;
  return value;
}

function FiltersSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading activity filters"
      className="rounded-3xl border border-outline bg-surface p-4 shadow-lift sm:p-6"
    >
      <span className="sr-only">Loading filters...</span>
      <div aria-hidden="true">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_14rem]">
          <Skeleton className="h-11 w-full" rounded="2xl" />
          <Skeleton className="h-11 w-full" rounded="2xl" />
        </div>
        <Skeleton className="mt-5 h-3 w-20" rounded="full" />
        <div className="mt-2.5 flex flex-wrap gap-2">
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="h-9 w-20" rounded="full" />
          ))}
        </div>
        <Skeleton className="mt-5 h-3 w-14" rounded="full" />
        <div className="mt-2.5 flex flex-wrap gap-2">
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton key={index} className="h-9 w-20" rounded="full" />
          ))}
        </div>
      </div>
    </div>
  );
}

function ListSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading activities"
      className="overflow-hidden rounded-3xl border border-outline bg-surface shadow-lift"
    >
      <span className="sr-only">Loading activities...</span>
      <div aria-hidden="true" className="divide-y divide-outline">
        {Array.from({ length: 5 }, (_, index) => (
          <div key={index} className="flex items-start gap-4 px-4 py-4 sm:px-5">
            <Skeleton className="size-10 shrink-0" rounded="xl" />
            <div className="min-w-0 flex-1">
              <Skeleton className="h-4 w-48 max-w-full" rounded="md" />
              <Skeleton className="mt-2 h-3 w-36 max-w-full" rounded="md" />
              <div className="mt-3 grid grid-cols-4 gap-3">
                {Array.from({ length: 4 }, (_, cell) => (
                  <div key={cell}>
                    <Skeleton className="h-2.5 w-12" rounded="md" />
                    <Skeleton className="mt-1.5 h-3.5 w-16 max-w-full" rounded="md" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ActivitiesView({
  initialCustomRange,
}: {
  initialCustomRange: ActivityDateRange | null;
}) {
  const todayKey = useTodayKey();
  const unitSystem = useUnitSystem();
  const router = useRouter();

  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<ActivitySort>("date-desc");
  const [dateMode, setDateMode] = useState<ActivityRangePreset>(
    initialCustomRange ? "custom" : "3m",
  );
  const [customFrom, setCustomFrom] = useState(
    initialCustomRange?.from ?? "",
  );
  const [customTo, setCustomTo] = useState(initialCustomRange?.to ?? "");
  const [selectedSports, setSelectedSports] = useState<Set<SportGroupId>>(
    () => new Set(),
  );

  const range = useMemo<ActivityDateRange | null>(() => {
    if (!todayKey) return null;
    if (dateMode === "custom") {
      if (!isValidDateKey(customFrom) || !isValidDateKey(customTo)) {
        return getPresetRange("3m", todayKey);
      }
      const resolved = resolveActivityDateRange(
        "custom",
        todayKey,
        clampDate(customFrom, todayKey),
        clampDate(customTo, todayKey),
      );
      if (!resolved) return getPresetRange("3m", todayKey);
      return resolved.from <= resolved.to
        ? resolved
        : { from: resolved.to, to: resolved.from };
    }
    return resolveActivityDateRange(dateMode, todayKey, "", "");
  }, [customFrom, customTo, dateMode, todayKey]);

  const {
    data,
    isPending,
    isError,
    error,
    refetch,
    isFetching,
    isPlaceholderData,
  } = useActivitiesRange(range);

  const activities = data ?? EMPTY_ACTIVITIES;

  // Paging resets automatically when any filter changes: the saved count only
  // applies while its filter signature matches.
  const filterKey = [
    dateMode,
    range?.from ?? "",
    range?.to ?? "",
    search,
    sort,
    [...selectedSports].sort().join(","),
  ].join("|");
  const [pageState, setPageState] = useState<{
    key: string;
    count: number;
  }>({ key: filterKey, count: ACTIVITY_PAGE_SIZE });
  const visibleCount =
    pageState.key === filterKey ? pageState.count : ACTIVITY_PAGE_SIZE;

  const rangeActivities = useMemo(
    () =>
      range
        ? filterActivities(activities, {
            from: range.from,
            to: range.to,
            search: "",
            sports: EMPTY_SPORTS,
          })
        : [],
    [activities, range],
  );

  const filtered = useMemo(() => {
    if (!range) return [];
    const matching = filterActivities(activities, {
      from: range.from,
      to: range.to,
      search,
      sports: selectedSports,
    });
    return sortActivities(matching, sort);
  }, [activities, range, search, selectedSports, sort]);

  const availableGroups = useMemo(() => {
    const found = new Set<SportGroupId>(collectSportGroups(rangeActivities, []));
    for (const group of selectedSports) found.add(group);
    return orderSportGroups(found);
  }, [rangeActivities, selectedSports]);

  if (!todayKey || !range) {
    return (
      <div className="space-y-6 sm:space-y-8">
        <PageHeading
          title="Activities"
          description="Search and review every session. Filter by sport or date, then sort by what matters."
        />
        <div className="space-y-5">
          <FiltersSkeleton />
          <ListSkeleton />
        </div>
      </div>
    );
  }

  const hasSearch = search.trim().length > 0;
  const hasSearchOrSport = hasSearch || selectedSports.size > 0;
  const hasActiveFilters =
    hasSearchOrSport || dateMode !== "3m" || sort !== "date-desc";
  const showInitialSkeleton = isPending && !data;
  const showDataError = isError && !data;
  const showRangeError = isError && Boolean(data) && !isPlaceholderData;
  const totalCount = filtered.length;
  const shownCount = Math.min(visibleCount, totalCount);
  const rangeSummary =
    range.from === range.to
      ? formatDayLong(range.from)
      : formatDateRange(range.from, range.to);
  const hasMore = totalCount > visibleCount;

  function clearDeepLink() {
    if (initialCustomRange) router.replace("/activities", { scroll: false });
  }

  function selectRangeMode(mode: ActivityRangePreset) {
    if (mode !== "custom") clearDeepLink();
    if (mode === "custom" && todayKey) {
      const current = range ?? getPresetRange("3m", todayKey);
      setCustomFrom((previous) =>
        isValidDateKey(previous) ? previous : current.from,
      );
      setCustomTo((previous) =>
        isValidDateKey(previous) ? previous : current.to,
      );
    }
    setDateMode(mode);
  }

  function showMore() {
    setPageState({
      key: filterKey,
      count: visibleCount + ACTIVITY_PAGE_SIZE,
    });
  }

  function handleCustomFrom(value: string) {
    if (!isValidDateKey(value) || !todayKey) return;
    const next = clampDate(value, todayKey);
    setCustomFrom(next);
    if (isValidDateKey(customTo) && next > customTo) setCustomTo(next);
  }

  function handleCustomTo(value: string) {
    if (!isValidDateKey(value) || !todayKey) return;
    const next = clampDate(value, todayKey);
    setCustomTo(next);
    if (isValidDateKey(customFrom) && next < customFrom) setCustomFrom(next);
  }

  function clearSearchAndSports() {
    setSearch("");
    setSelectedSports(new Set());
  }

  function resetFilters() {
    clearDeepLink();
    setSearch("");
    setSelectedSports(new Set());
    setSort("date-desc");
    setCustomFrom("");
    setCustomTo("");
    setDateMode("3m");
  }

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeading
        title="Activities"
        description="Search and review every session. Filter by sport or date, then sort by what matters."
        icon={List}
      />

      <section
        aria-label="Activity filters"
        className="rounded-3xl border border-outline bg-surface p-4 shadow-lift sm:p-6"
      >
        <div className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_14rem]">
            <div className="relative min-w-0">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search by activity name"
                aria-label="Search activities by name"
                autoComplete="off"
                className="h-11 w-full rounded-xl border border-outline-strong bg-surface pl-10 pr-10 text-sm text-on-surface placeholder:text-muted transition-colors hover:border-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
              {search ? (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                  className="absolute right-1.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-muted hover:text-on-surface"
                >
                  <X aria-hidden="true" className="size-4" />
                </button>
              ) : null}
            </div>

            <label className="relative flex min-w-0 items-center">
              <span className="sr-only">Sort activities</span>
              <ArrowDownUp
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 size-4 text-muted"
              />
              <select
                value={sort}
                onChange={(event) => setSort(parseSort(event.target.value))}
                className="h-11 w-full appearance-none rounded-xl border border-outline-strong bg-surface pl-10 pr-9 text-sm font-medium text-on-surface transition-colors hover:border-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                {ACTIVITY_SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute right-3 size-4 text-muted"
              />
            </label>
          </div>

          <div>
            <p
              id="activity-range-label"
              className="text-xs font-medium text-muted"
            >
              Date range
            </p>
            <div
              role="group"
              aria-labelledby="activity-range-label"
              className="mt-2 flex flex-wrap gap-2"
            >
              {ACTIVITY_RANGE_PRESETS.map((option) => {
                const active = dateMode === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => selectRangeMode(option.value)}
                    className={cn(
                      "inline-flex h-8 items-center rounded-lg border px-2.5 text-xs font-medium transition-[background-color,border-color,color] duration-150",
                      active
                        ? "border-outline-strong bg-surface text-on-surface shadow-panel"
                        : "border-outline bg-transparent text-muted hover:bg-surface-muted hover:text-on-surface",
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            {dateMode === "custom" ? (
              <div className="mt-3 grid max-w-md grid-cols-2 gap-3">
                <label className="block min-w-0">
                  <span className="mb-1 block text-xs font-medium text-muted">
                    From
                  </span>
                  <input
                    type="date"
                    value={customFrom}
                    min={MIN_DATE_KEY}
                    max={todayKey}
                    onChange={(event) => handleCustomFrom(event.target.value)}
                    className="tnum h-11 w-full rounded-xl border border-outline-strong bg-surface px-3 text-sm text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  />
                </label>
                <label className="block min-w-0">
                  <span className="mb-1 block text-xs font-medium text-muted">
                    To
                  </span>
                  <input
                    type="date"
                    value={customTo}
                    min={MIN_DATE_KEY}
                    max={todayKey}
                    onChange={(event) => handleCustomTo(event.target.value)}
                    className="tnum h-11 w-full rounded-xl border border-outline-strong bg-surface px-3 text-sm text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  />
                </label>
              </div>
            ) : null}

            <p className="tnum mt-2 text-xs text-muted">{rangeSummary}</p>
          </div>

          {availableGroups.length > 0 || selectedSports.size > 0 ? (
            <div>
              <p
                id="activity-sport-label"
                className="text-xs font-medium text-muted"
              >
                Sport
              </p>
              <SportFilter
                className="mt-2"
                groups={availableGroups}
                selected={selectedSports}
                onChange={setSelectedSports}
                labelledBy="activity-sport-label"
              />
            </div>
          ) : null}
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p
          role="status"
          aria-live="polite"
          className="text-sm text-muted"
        >
          {showInitialSkeleton ? (
            "Loading activities..."
          ) : showDataError ? (
            "Activities could not load."
          ) : showRangeError ? (
            "Could not update activities for this date range."
          ) : (
            <>
              Showing{" "}
              <span className="tnum font-semibold text-on-surface">
                {shownCount}
              </span>{" "}
              of{" "}
              <span className="tnum font-semibold text-on-surface">
                {totalCount}
              </span>{" "}
              {totalCount === 1 ? "activity" : "activities"} · {rangeSummary}
            </>
          )}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          {isFetching && !showInitialSkeleton ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted">
              <LoaderCircle
                aria-hidden="true"
                className="size-3.5 animate-spin"
              />
              Updating
            </span>
          ) : null}
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-md text-xs font-medium text-secondary underline-offset-4 hover:underline"
            >
              Clear filters
            </button>
          ) : null}
        </div>
      </div>

      {showRangeError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[color-mix(in_oklab,var(--error)_35%,transparent)] bg-error-container px-4 py-3 text-sm text-on-error-container"
        >
          <span>{error.message}</span>
          <button
            type="button"
            onClick={() => void refetch()}
            disabled={isFetching}
            className="inline-flex items-center gap-1.5 rounded-lg border border-current/30 px-3 py-1.5 text-xs font-semibold transition-colors hover:bg-error-container/50 disabled:opacity-60"
          >
            {isFetching ? (
              <LoaderCircle
                aria-hidden="true"
                className="size-3.5 animate-spin"
              />
            ) : (
              <RefreshCw aria-hidden="true" className="size-3.5" />
            )}
            Try again
          </button>
        </div>
      ) : null}

      {showInitialSkeleton ? (
        <ListSkeleton />
      ) : showDataError ? (
        <DataError
          title="Could not load your activities"
          error={error}
          onRetry={() => void refetch()}
          isRetrying={isFetching}
        />
      ) : totalCount === 0 ? (
        <section
          aria-label="No activities"
          className="flex flex-col items-center rounded-3xl border border-outline bg-surface px-5 py-10 text-center shadow-lift sm:px-8 sm:py-12"
        >
          <div className="grid size-14 place-items-center rounded-2xl bg-primary-container text-on-primary-container">
            <List aria-hidden="true" className="size-6" />
          </div>
          {rangeActivities.length === 0 ? (
            <>
              <h2 className="display-title mt-4 text-[1.45rem] text-on-surface">
                {dateMode === "all"
                  ? "No activities found"
                  : "No activities in this range"}
              </h2>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
                {dateMode === "all"
                  ? "When sessions sync to intervals.icu, they will show up here."
                  : "Try a wider date range, or search all time for older sessions."}
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                {dateMode !== "1y" && dateMode !== "all" ? (
                  <Button
                    variant="outline"
                    onClick={() => selectRangeMode("1y")}
                  >
                    Last year
                  </Button>
                ) : null}
                {dateMode !== "all" ? (
                  <Button onClick={() => selectRangeMode("all")}>
                    Search all time
                  </Button>
                ) : null}
              </div>
            </>
          ) : (
            <>
              <h2 className="display-title mt-4 text-[1.45rem] text-on-surface">
                No activities match your filters
              </h2>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
                Try a different name or sport.{" "}
                {hasSearchOrSport
                  ? "Clear the search and sport filters to see every session in this date range."
                  : "Choose a different date range to see more sessions."}
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                {hasSearchOrSport ? (
                  <Button variant="outline" onClick={clearSearchAndSports}>
                    Clear search and sports
                  </Button>
                ) : null}
                <Button onClick={resetFilters}>Reset filters</Button>
              </div>
            </>
          )}
        </section>
      ) : (
        <>
          <ul
            aria-label="Activities"
            className="divide-y divide-outline overflow-hidden rounded-3xl border border-outline bg-surface shadow-lift"
          >
            {filtered.slice(0, visibleCount).map((activity, index) => (
              <ActivityRow
                key={activity.id}
                activity={activity}
                unitSystem={unitSystem}
                todayKey={todayKey}
                index={index}
              />
            ))}
          </ul>

          {hasMore ? (
            <div className="flex flex-col items-center gap-2">
              <Button variant="outline" onClick={showMore}>
                Load more activities
              </Button>
              <p className="text-xs text-muted">
                Showing {shownCount} of {totalCount}. Load{" "}
                {Math.min(ACTIVITY_PAGE_SIZE, totalCount - visibleCount)} more.
              </p>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
