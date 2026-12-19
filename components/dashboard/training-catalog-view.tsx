"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowDownUp,
  ChevronDown,
  ListChecks,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { PageHeading } from "@/components/app/page-heading";
import { BibTag, StickerStat, ZineCard } from "@/components/dashboard/zine";
import { Button, buttonClassName } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { SportFilter } from "@/components/ui/sport-filter";
import { SportTile } from "@/components/ui/sport-mark";
import { useActivitiesRange } from "@/hooks/use-activities";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import {
  ACTIVITY_SORT_OPTIONS,
  filterActivities,
  getPresetRange,
  sortActivities,
  type ActivitySort,
  type BuiltInRangePreset,
} from "@/lib/activities";
import { collectSportGroups } from "@/lib/calendar";
import { formatActivityDate } from "@/lib/calendar-format";
import { getActivityDateKey } from "@/lib/calendar";
import { getSportGroup, getSportLabel, type SportGroupId } from "@/lib/sports";
import {
  formatDistanceShort,
  formatDurationShort,
  type UnitSystem,
} from "@/lib/units";
import { cn } from "@/lib/utils";
import type { LaneAccent } from "@/components/dashboard/zine";

const PAGE_SIZE = 18;

const RANGE_OPTIONS = [
  { value: "3m", label: "3 mo" },
  { value: "6m", label: "6 mo" },
  { value: "1y", label: "1 yr" },
] as const;

const SPORT_LANE: Record<SportGroupId, LaneAccent> = {
  run: "papaya",
  ride: "aqua",
  swim: "blue",
  strength: "citron",
  walk: "violet",
  other: "aqua",
};

const LANE_CLASS: Record<LaneAccent, string> = {
  papaya: "bg-[var(--lane-papaya)]",
  aqua: "bg-[var(--lane-aqua)]",
  citron: "bg-[var(--lane-citron)]",
  blue: "bg-[var(--sport-swim)]",
  violet: "bg-[var(--sport-walk)]",
};

function CatalogSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading training catalog">
      <span className="sr-only">Loading training catalog...</span>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-44" rounded="2xl" />
        ))}
      </div>
    </div>
  );
}

function MetricCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="bib text-[0.58rem] text-muted">{label}</p>
      <p className="tnum mt-1 truncate text-[0.8rem] font-semibold text-on-surface">
        {value}
      </p>
    </div>
  );
}

export function TrainingCatalogView() {
  const today = useTodayKey();
  const unitSystem: UnitSystem = useUnitSystem();
  const [preset, setPreset] = useState<BuiltInRangePreset>("6m");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<ActivitySort>("date-desc");
  const [sports, setSports] = useState<Set<SportGroupId>>(() => new Set());
  const [limit, setLimit] = useState(PAGE_SIZE);

  const range = useMemo(
    () => (today ? getPresetRange(preset, today) : null),
    [preset, today],
  );
  const activitiesQuery = useActivitiesRange(range);
  const activities = useMemo(
    () => activitiesQuery.data ?? [],
    [activitiesQuery.data],
  );
  const availableGroups = useMemo(
    () => collectSportGroups(activities, []),
    [activities],
  );
  const filtered = useMemo(() => {
    if (!range) return [];
    return sortActivities(
      filterActivities(activities, {
        from: range.from,
        to: range.to,
        search,
        sports,
      }),
      sort,
    );
  }, [activities, range, search, sort, sports]);

  const visible = filtered.slice(0, limit);
  const hasFilters = search.trim().length > 0 || sports.size > 0;
  const totalDistance = filtered.reduce(
    (sum, activity) => sum + (activity.distanceMeters ?? 0),
    0,
  );
  const totalTime = filtered.reduce(
    (sum, activity) => sum + (activity.movingTimeSeconds ?? 0),
    0,
  );
  const totalLoad = filtered.reduce(
    (sum, activity) => sum + (activity.trainingLoad ?? 0),
    0,
  );

  function resetFilters() {
    setSearch("");
    setSports(new Set());
    setSort("date-desc");
    setLimit(PAGE_SIZE);
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeading
        title="Training catalog"
        description="Every session in one binder. Search it, sort it, or pick a sport and flip through."
      >
        <span className="bib inline-flex -rotate-1 items-center gap-1.5 rounded-md border border-[color:var(--edge)] bg-[var(--lane-citron)] px-2 py-1.5 text-[color:var(--on-lane)] shadow-sticker-sm">
          {filtered.length} {filtered.length === 1 ? "session" : "sessions"}
        </span>
      </PageHeading>

      <ZineCard className="p-4 sm:p-5">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_13rem]">
          <div className="relative min-w-0">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setLimit(PAGE_SIZE);
              }}
              placeholder="Search sessions by name"
              aria-label="Search sessions by name"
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
            <span className="sr-only">Sort sessions</span>
            <ArrowDownUp
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 size-4 text-muted"
            />
            <select
              value={sort}
              onChange={(event) => {
                const next = ACTIVITY_SORT_OPTIONS.find(
                  (option) => option.value === event.target.value,
                );
                setSort(next?.value ?? "date-desc");
              }}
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

        <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="bib text-muted">Time window</p>
            <SegmentedControl
              name="catalog-range"
              value={preset}
              options={RANGE_OPTIONS}
              onChange={(next) => {
                setPreset(next);
                setLimit(PAGE_SIZE);
              }}
              labelledBy="catalog-range-label"
              className="mt-1.5"
            />
            <span id="catalog-range-label" className="sr-only">
              Time window
            </span>
          </div>
          {hasFilters ? (
            <Button variant="ghost" size="sm" onClick={resetFilters}>
              <X aria-hidden="true" className="size-3.5" />
              Clear filters
            </Button>
          ) : null}
        </div>

        {availableGroups.length > 0 ? (
          <div className="mt-4 border-t border-dashed border-outline pt-3">
            <p id="catalog-sport-label" className="bib text-muted">
              Sport
            </p>
            <SportFilter
              className="mt-2"
              groups={availableGroups}
              selected={sports}
              onChange={(next) => {
                setSports(next);
                setLimit(PAGE_SIZE);
              }}
              labelledBy="catalog-sport-label"
            />
          </div>
        ) : null}
      </ZineCard>

      <div className="grid grid-cols-3 gap-3">
        <StickerStat
          label="Distance"
          value={formatDistanceShort(totalDistance, unitSystem)}
          accent="papaya"
        />
        <StickerStat
          label="Time"
          value={formatDurationShort(totalTime)}
          accent="aqua"
        />
        <StickerStat
          label="Load"
          value={String(Math.round(totalLoad))}
          accent="citron"
        />
      </div>

      {activitiesQuery.isPending ? (
        <CatalogSkeleton />
      ) : filtered.length === 0 ? (
        <ZineCard className="p-6 text-center sm:p-10">
          <ListChecks
            aria-hidden="true"
            className="mx-auto size-6 text-muted"
          />
          <p className="display-title mt-3 text-lg text-on-surface">
            {hasFilters ? "No sessions match that" : "No sessions in this window"}
          </p>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-muted">
            {hasFilters
              ? "Try a different sport, a wider time window, or clear the search."
              : "Pick a wider time window, or sync more activities in intervals.icu."}
          </p>
          {hasFilters ? (
            <Button variant="outline" size="sm" className="mt-4" onClick={resetFilters}>
              <SlidersHorizontal aria-hidden="true" className="size-3.5" />
              Reset filters
            </Button>
          ) : null}
        </ZineCard>
      ) : (
        <>
          <ul
            role="list"
            className="stagger grid list-none grid-cols-2 gap-3 lg:grid-cols-3"
          >
            {visible.map((activity) => {
              const group = getSportGroup(activity.type);
              const day = getActivityDateKey(activity);
              const lane = SPORT_LANE[group];
              return (
                <li key={activity.id} className="min-w-0">
                  <Link
                    href={`/session-details?id=${encodeURIComponent(activity.id)}`}
                    className="sticker group flex h-full flex-col overflow-hidden rounded-2xl bg-surface p-3.5 sm:p-4"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "absolute inset-x-0 top-0 h-1.5",
                        LANE_CLASS[lane],
                      )}
                    />
                    <div className="flex items-start justify-between gap-2 pt-1">
                      <SportTile group={group} size="sm" />
                      <BibTag className="max-w-[70%] truncate">
                        {activity.limited ? "Strava" : getSportLabel(activity.type)}
                      </BibTag>
                    </div>
                    <p className="mt-3 line-clamp-2 text-[0.9rem] font-semibold leading-snug text-on-surface">
                      {activity.name}
                    </p>
                    <p className="mt-1 text-[0.7rem] text-muted">
                      {day ? formatActivityDate(day, today ?? day) : "Date unavailable"}
                    </p>
                    <div className="mt-auto grid grid-cols-3 gap-2 border-t border-dashed border-outline pt-2.5">
                      <MetricCell
                        label="Dist"
                        value={
                          activity.distanceMeters !== null
                            ? formatDistanceShort(
                                activity.distanceMeters,
                                unitSystem,
                              )
                            : "—"
                        }
                      />
                      <MetricCell
                        label="Time"
                        value={
                          activity.movingTimeSeconds !== null
                            ? formatDurationShort(activity.movingTimeSeconds)
                            : "—"
                        }
                      />
                      <MetricCell
                        label="Load"
                        value={
                          activity.trainingLoad !== null
                            ? String(Math.round(activity.trainingLoad))
                            : "—"
                        }
                      />
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>

          {filtered.length > visible.length ? (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => setLimit((current) => current + PAGE_SIZE)}
                className={buttonClassName({ variant: "outline", size: "md" })}
              >
                Show {Math.min(PAGE_SIZE, filtered.length - visible.length)} more
              </button>
            </div>
          ) : (
            <p className="text-center text-xs text-muted">
              That is the whole binder — {filtered.length}{" "}
              {filtered.length === 1 ? "session" : "sessions"}.
            </p>
          )}
        </>
      )}
    </div>
  );
}
