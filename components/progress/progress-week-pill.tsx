"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { usePreferences } from "@/components/providers/preferences-provider";
import { useActivitiesRange } from "@/hooks/use-activities";
import { useCalendarGarminDays } from "@/hooks/use-calendar-data";
import {
  useActivityZones,
  useWellnessRange,
} from "@/hooks/use-fitness-data";
import { useTodayKey } from "@/hooks/use-today-key";
import { apiJson } from "@/lib/api-client";
import { addDays, startOfWeekKey } from "@/lib/date-keys";
import type { CalendarEventSummary } from "@/lib/intervals/types";
import { analyzeWeek } from "@/lib/progress/compliance";
import type { ProviderStatus } from "@/lib/providers";
import { apiRetryDelay, shouldRetryApiQuery } from "@/lib/query-retry";
import { cn } from "@/lib/utils";

/**
 * Small weekly score pill for the calendar toolbar. Opt-in through Settings
 * and hidden unless intervals.icu is connected. The score is the same Monday
 * week compliance used on the Progress page, with no 0% for weeks without
 * planned sessions.
 */
export function ProgressWeekPill({ providers }: { providers: ProviderStatus }) {
  const todayKey = useTodayKey();
  const { preferences } = usePreferences();
  const active =
    todayKey !== null &&
    preferences.progressEnabled &&
    preferences.progressInlineBadges &&
    providers.intervals;

  const weekStart = todayKey ? startOfWeekKey(todayKey, 1) : null;
  const weekEnd = weekStart ? addDays(weekStart, 6) : null;
  const range = useMemo(
    () =>
      active && weekStart && weekEnd
        ? { from: weekStart, to: weekEnd }
        : null,
    [active, weekEnd, weekStart],
  );

  const activitiesQuery = useActivitiesRange(range);
  const zonesQuery = useActivityZones(range);
  const wellnessQuery = useWellnessRange(range);
  const garminQuery = useCalendarGarminDays(range, active && providers.garmin);
  const eventsQuery = useQuery<CalendarEventSummary[], Error>({
    queryKey: ["progress", "week-events", weekStart ?? "idle"],
    queryFn: async () => {
      if (!weekStart || !weekEnd) throw new Error("No week selected.");
      const data = await apiJson<{ events: CalendarEventSummary[] }>(
        `/api/intervals/athlete/0/events?oldest=${encodeURIComponent(
          weekStart,
        )}&newest=${encodeURIComponent(weekEnd)}`,
      );
      return data.events;
    },
    enabled: range !== null,
    staleTime: 5 * 60 * 1_000,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });

  const analysis = useMemo(() => {
    if (!active || !todayKey || !weekStart) return null;
    if (
      !activitiesQuery.data ||
      !zonesQuery.data ||
      !wellnessQuery.data ||
      !eventsQuery.data
    ) {
      return null;
    }
    if (providers.garmin && garminQuery.isFetching && !garminQuery.data) {
      return null;
    }
    return analyzeWeek({
      weekStart,
      today: todayKey,
      activities: activitiesQuery.data,
      events: eventsQuery.data,
      wellness: wellnessQuery.data,
      zoneSummaries: zonesQuery.data,
      garminDays: providers.garmin ? (garminQuery.data ?? []) : [],
    });
  }, [
    active,
    activitiesQuery.data,
    eventsQuery.data,
    garminQuery.data,
    garminQuery.isFetching,
    providers.garmin,
    todayKey,
    weekStart,
    wellnessQuery.data,
    zonesQuery.data,
  ]);

  if (!active || !analysis) return null;

  const { breakdown } = analysis;
  const hasScore = breakdown.mode !== "empty";
  const label = hasScore ? `Week ${breakdown.overallScore}%` : "Week —";
  const tone = !hasScore
    ? "bg-outline-strong"
    : breakdown.overallScore >= 80
      ? "bg-secondary"
      : breakdown.overallScore >= 60
        ? "bg-primary"
        : "bg-error";
  const title = hasScore
    ? breakdown.mode === "fallback"
      ? `Weekly score ${breakdown.overallScore}% from active days and recovery. No planned sessions this week. Open Progress.`
      : `Weekly compliance ${breakdown.overallScore}%. Open Progress.`
    : "No sessions or recovery readings scored this week yet. Open Progress.";

  return (
    <Link
      href="/progress"
      title={title}
      aria-label={title}
      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-outline bg-surface px-2.5 text-xs font-medium text-on-surface transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <span
        aria-hidden="true"
        className={cn("size-1.5 shrink-0 rounded-full", tone)}
      />
      <span className="tnum whitespace-nowrap">{label}</span>
    </Link>
  );
}
