"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchActivityStreams } from "@/hooks/use-activity-detail";
import { fetchActivitiesRange } from "@/hooks/use-activities";
import { fetchGarminCalendarDays } from "@/hooks/use-calendar-data";
import {
  fetchActivityZones,
  fetchWellnessRange,
} from "@/hooks/use-fitness-data";
import { apiJson } from "@/lib/api-client";
import { getActivityDateKey } from "@/lib/calendar";
import { addDays, startOfWeekKey, type DateKey } from "@/lib/date-keys";
import type { GarminDay } from "@/lib/garmin/types";
import type {
  ActivitySummary,
  ActivityZoneSummary,
  CalendarEventSummary,
  WellnessDay,
} from "@/lib/intervals/types";
import { apiRetryDelay, shouldRetryApiQuery } from "@/lib/query-retry";
import {
  evaluateAchievements,
} from "@/lib/progress/achievements";
import {
  buildWeeklyHistory,
  type WeekAnalysis,
} from "@/lib/progress/compliance";
import { getUpcomingRaces } from "@/lib/progress/quests";
import { buildRadarProfile } from "@/lib/progress/radar";
import {
  buildRecoverySamples,
  scoreRecoveryRange,
} from "@/lib/progress/recovery";
import { detectNegativeSplit, detectSilentPrs } from "@/lib/progress/silentPrs";
import type { Achievement, RadarAxis, SilentPr } from "@/lib/progress/types";
import type { ProviderStatus } from "@/lib/providers";
import { getSportGroup } from "@/lib/sports";
import type { UnitSystem } from "@/lib/units";

/** Weeks of history used for badges, XP, ranks, and the radar. */
export const PROGRESS_HISTORY_WEEKS = 24;
/** Days of Garmin summaries loaded for recovery scoring (two 31-day chunks). */
export const PROGRESS_GARMIN_DAYS = 62;
/** How far forward races are loaded for quest binding. */
export const PROGRESS_RACE_LOOKAHEAD_DAYS = 112;
/** Recent run/ride stream checks used for the Negative Split badge. */
export const NEGATIVE_SPLIT_CANDIDATES = 3;
export const NEGATIVE_SPLIT_WINDOW_DAYS = 45;

export type ProgressData = {
  today: DateKey;
  firstWeekStart: DateKey;
  currentWeekStart: DateKey;
  history: WeekAnalysis[];
  achievements: Achievement[];
  detectedPrs: SilentPr[];
  radar: RadarAxis[];
  upcomingRaces: CalendarEventSummary[];
  activities: ActivitySummary[];
  events: CalendarEventSummary[];
  garminDays: GarminDay[];
  recoveryNow: number | null;
  recoveryBaseline: number | null;
  /** True when optional data (wellness, zones, Garmin, streams) failed to load. */
  partial: boolean;
};

function recoveryScoreAt(
  samples: ReturnType<typeof buildRecoverySamples>,
  endDate: DateKey,
): number | null {
  const result = scoreRecoveryRange(samples, endDate, 14);
  return result && result.hasData ? result.score : null;
}

async function fetchNegativeSplitIds(
  activities: readonly ActivitySummary[],
  today: DateKey,
): Promise<Set<string>> {
  const ids = new Set<string>();
  const cutoff = addDays(today, -NEGATIVE_SPLIT_WINDOW_DAYS);
  const candidates = activities
    .filter((activity) => {
      if (activity.limited) return false;
      const day = getActivityDateKey(activity);
      if (!day || day < cutoff) return false;
      const group = getSportGroup(activity.type);
      if (group !== "run" && group !== "ride") return false;
      return (activity.movingTimeSeconds ?? 0) >= 20 * 60;
    })
    .sort((a, b) => {
      const byDay = (getActivityDateKey(b) ?? "").localeCompare(
        getActivityDateKey(a) ?? "",
      );
      if (byDay !== 0) return byDay;
      return (b.movingTimeSeconds ?? 0) - (a.movingTimeSeconds ?? 0);
    })
    .slice(0, NEGATIVE_SPLIT_CANDIDATES);

  const results = await Promise.all(
    candidates.map(async (activity) => {
      try {
        const streams = await fetchActivityStreams(activity.id);
        return { id: activity.id, streams };
      } catch {
        return { id: activity.id, streams: null };
      }
    }),
  );
  for (const result of results) {
    if (result.streams && detectNegativeSplit(result.streams).detected) {
      ids.add(result.id);
    }
  }
  return ids;
}

async function fetchProgressData(
  today: DateKey,
  unitSystem: UnitSystem,
  providers: ProviderStatus,
): Promise<ProgressData> {
  const currentWeekStart = startOfWeekKey(today, 1);
  const firstWeekStart = addDays(
    currentWeekStart,
    -(PROGRESS_HISTORY_WEEKS - 1) * 7,
  );
  const historyRange = { from: firstWeekStart, to: today };
  const eventsNewest = addDays(today, PROGRESS_RACE_LOOKAHEAD_DAYS);

  let activities: ActivitySummary[] = [];
  let events: CalendarEventSummary[] = [];
  let wellness: WellnessDay[] = [];
  let zoneSummaries: ActivityZoneSummary[] = [];
  let negativeSplitIds = new Set<string>();
  let partial = false;

  if (providers.intervals) {
    const [activitiesResult, eventsResult, wellnessResult, zonesResult] =
      await Promise.all([
        fetchActivitiesRange(historyRange),
        apiJson<{ events: CalendarEventSummary[] }>(
          `/api/intervals/athlete/0/events?oldest=${encodeURIComponent(
            firstWeekStart,
          )}&newest=${encodeURIComponent(eventsNewest)}`,
        ).then((response) => response.events),
        fetchWellnessRange(historyRange).catch(() => null),
        fetchActivityZones(historyRange).catch(() => null),
      ]);
    activities = activitiesResult;
    events = eventsResult;
    if (wellnessResult === null) partial = true;
    else wellness = wellnessResult;
    if (zonesResult === null) partial = true;
    else zoneSummaries = zonesResult;

    try {
      negativeSplitIds = await fetchNegativeSplitIds(activities, today);
    } catch {
      partial = true;
    }
  }

  let garminDays: GarminDay[] = [];
  if (providers.garmin) {
    try {
      garminDays = await fetchGarminCalendarDays({
        from: addDays(today, -(PROGRESS_GARMIN_DAYS - 1)),
        to: today,
      });
    } catch {
      garminDays = [];
      partial = true;
    }
  }

  const history = buildWeeklyHistory({
    today,
    firstWeekStart,
    lastWeekStart: currentWeekStart,
    activities,
    events,
    wellness,
    zoneSummaries,
    garminDays,
  });

  const achievements = evaluateAchievements({
    history,
    activities,
    events,
    today,
    negativeSplitActivityIds: negativeSplitIds,
  });

  const detectedPrs = detectSilentPrs({
    today,
    unitSystem,
    activities,
    wellness,
    garminDays,
    zoneSummaries,
  });

  const radar = buildRadarProfile({
    today,
    activities,
    events,
    wellness,
    zoneSummaries,
    garminDays,
  });

  const upcomingRaces = getUpcomingRaces(events, today);
  const samples = buildRecoverySamples(wellness, garminDays);
  const recoveryNow = recoveryScoreAt(samples, today);
  const recoveryBaseline = recoveryScoreAt(samples, addDays(today, -30));

  return {
    today,
    firstWeekStart,
    currentWeekStart,
    history,
    achievements,
    detectedPrs,
    radar,
    upcomingRaces,
    activities,
    events,
    garminDays,
    recoveryNow,
    recoveryBaseline,
    partial,
  };
}

export function progressDataQueryKey(args: {
  today: DateKey | null;
  unitSystem: UnitSystem;
  providers: ProviderStatus;
}) {
  return [
    "progress",
    "data",
    args.today ?? "idle",
    args.unitSystem,
    args.providers.intervals,
    args.providers.garmin,
  ] as const;
}

/**
 * Load every data source the Progress hub needs from the existing intervals
 * and Garmin proxy routes, then compute weekly scores, badges, PRs, and the
 * athlete profile in the browser.
 */
export function useProgressData({
  today,
  unitSystem,
  providers,
  enabled = true,
}: {
  today: DateKey | null;
  unitSystem: UnitSystem;
  providers: ProviderStatus;
  enabled?: boolean;
}) {
  const hasSource = providers.intervals || providers.garmin;
  return useQuery<ProgressData, Error>({
    queryKey: progressDataQueryKey({ today, unitSystem, providers }),
    queryFn: () => {
      if (!today) throw new Error("Today is not ready.");
      return fetchProgressData(today, unitSystem, providers);
    },
    enabled: enabled && today !== null && hasSource,
    staleTime: 5 * 60 * 1_000,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}
