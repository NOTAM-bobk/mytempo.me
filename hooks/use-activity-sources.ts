"use client";

import { useCallback, useMemo } from "react";
import { useActivitiesRange } from "@/hooks/use-activities";
import { useSavedActivities } from "@/hooks/use-saved-activities";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import {
  activitySourceKey,
  activitySourceMeta,
  RECENT_ACTIVITY_DAYS,
  RECENT_ACTIVITY_LIMIT,
  type ActivitySourceChoice,
} from "@/lib/activity-sources";
import { addDays, type DateKey } from "@/lib/date-keys";
import type { ActivitySummary } from "@/lib/intervals/types";
import { savedActivityToSummary } from "@/lib/saved-activities";

export type ActivitySourceEntry = ActivitySourceChoice & {
  kind: "activity" | "saved";
  activity: ActivitySummary;
};

export function recentActivityRange(
  todayKey: DateKey | null,
): { from: DateKey; to: DateKey } | null {
  if (!todayKey) return null;
  return {
    from: addDays(todayKey, -(RECENT_ACTIVITY_DAYS - 1)),
    to: todayKey,
  };
}

/** Newest first, without limited stubs, capped so the picker stays short. */
export function selectRecentActivities(
  activities: readonly ActivitySummary[],
): ActivitySummary[] {
  return [...activities]
    .filter((activity) => !activity.limited)
    .sort(
      (a, b) =>
        (b.startDateLocal ?? b.startDate ?? "").localeCompare(
          a.startDateLocal ?? a.startDate ?? "",
        ) || b.id.localeCompare(a.id),
    )
    .slice(0, RECENT_ACTIVITY_LIMIT);
}

/**
 * Picker sources for provider activities and saved activities. Saved
 * snapshots stay in localStorage, so they show even when the provider list
 * cannot load.
 */
export function useActivitySourceEntries(enabled: boolean) {
  const todayKey = useTodayKey();
  const unitSystem = useUnitSystem(false);
  const range = useMemo(() => recentActivityRange(todayKey), [todayKey]);
  const query = useActivitiesRange(enabled ? range : null);
  const { saved } = useSavedActivities();

  const activities = useMemo<ActivitySourceEntry[]>(() => {
    if (!enabled) return [];
    return selectRecentActivities(query.data ?? []).map((activity) => ({
      key: activitySourceKey("activity", activity.id),
      kind: "activity",
      id: activity.id,
      title: activity.name,
      meta: activitySourceMeta(activity, unitSystem),
      activity,
    }));
  }, [enabled, query.data, unitSystem]);

  const savedEntries = useMemo<ActivitySourceEntry[]>(
    () =>
      saved.map((item) => {
        const activity = savedActivityToSummary(item);
        return {
          key: activitySourceKey("saved", item.id),
          kind: "saved",
          id: item.id,
          title: item.name,
          meta: activitySourceMeta(activity, unitSystem),
          activity,
        };
      }),
    [saved, unitSystem],
  );

  const refetch = useCallback(() => {
    void query.refetch();
  }, [query]);

  return {
    activities,
    saved: savedEntries,
    activitiesPending: enabled && (!todayKey || query.isPending),
    activitiesError: enabled && query.isError ? query.error : null,
    activitiesRetrying: query.isFetching,
    activitiesRefetch: refetch,
  };
}
