import { z } from "zod";
import type { ActivityDetail, ActivitySummary } from "@/lib/intervals/types";

/**
 * Client-side saved activities: a small snapshot of provider activities the
 * athlete wants to find again quickly. Stored in localStorage only, with the
 * same shape as an activity list row so the saved list can reuse ActivityRow.
 */

export const SAVED_ACTIVITIES_STORAGE_KEY = "splitline:saved-activities:v1";
export const MAX_SAVED_ACTIVITIES = 100;

const savedActivitySchema = z.object({
  id: z.string().min(1).max(160),
  name: z.string().min(1).max(300),
  startDateLocal: z.string().max(40).nullable(),
  startDate: z.string().max(60).nullable(),
  type: z.string().max(80).nullable(),
  distanceMeters: z.number().nullable(),
  movingTimeSeconds: z.number().nullable(),
  elevationGainMeters: z.number().nullable(),
  averageSpeedMps: z.number().nullable(),
  averageHeartRate: z.number().nullable(),
  averageWatts: z.number().nullable(),
  trainingLoad: z.number().nullable(),
  limited: z.boolean(),
  savedAt: z.string().max(40),
});

export type SavedActivity = z.infer<typeof savedActivitySchema>;
export type SavedActivityDraft = Omit<SavedActivity, "savedAt">;

/** Fields shared by the detail page and list rows. */
export type SavedActivitySource = Pick<
  ActivitySummary,
  | "id"
  | "name"
  | "startDateLocal"
  | "startDate"
  | "type"
  | "distanceMeters"
  | "movingTimeSeconds"
  | "elevationGainMeters"
  | "averageSpeedMps"
  | "averageHeartRate"
  | "trainingLoad"
  | "limited"
> & {
  averageWatts?: number | null;
};

export function toSavedActivityDraft(
  activity: SavedActivitySource & { averageWatts?: number | null },
): SavedActivityDraft {
  return {
    id: activity.id,
    name: activity.name,
    startDateLocal: activity.startDateLocal,
    startDate: activity.startDate,
    type: activity.type,
    distanceMeters: activity.distanceMeters,
    movingTimeSeconds: activity.movingTimeSeconds,
    elevationGainMeters: activity.elevationGainMeters,
    averageSpeedMps: activity.averageSpeedMps,
    averageHeartRate: activity.averageHeartRate,
    averageWatts: activity.averageWatts ?? null,
    trainingLoad: activity.trainingLoad,
    limited: activity.limited,
  };
}

export function toSavedActivityDraftFromDetail(
  detail: ActivityDetail,
): SavedActivityDraft {
  return toSavedActivityDraft({
    id: detail.id,
    name: detail.name,
    startDateLocal: detail.startDateLocal,
    startDate: detail.startDate,
    type: detail.type,
    distanceMeters: detail.distanceMeters,
    movingTimeSeconds: detail.movingTimeSeconds,
    elevationGainMeters: detail.elevationGainMeters,
    averageSpeedMps: detail.averageSpeedMps,
    averageHeartRate: detail.averageHeartRate,
    averageWatts: detail.averageWatts,
    trainingLoad: detail.trainingLoad,
    limited: detail.limited,
  });
}

/** Read saved activities from localStorage text. Bad entries are dropped. */
export function parseSavedActivities(raw: string | null): SavedActivity[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  return parsed
    .flatMap((item) => {
      const single = savedActivitySchema.safeParse(item);
      return single.success ? [single.data] : [];
    })
    .slice(0, MAX_SAVED_ACTIVITIES);
}

export function serializeSavedActivities(
  activities: readonly SavedActivity[],
): string {
  return JSON.stringify(activities.slice(0, MAX_SAVED_ACTIVITIES));
}

/** Project a saved snapshot back to a list row summary. */
export function savedActivityToSummary(
  activity: SavedActivity,
): ActivitySummary {
  return {
    id: activity.id,
    name: activity.name,
    startDateLocal: activity.startDateLocal,
    startDate: activity.startDate,
    type: activity.type,
    distanceMeters: activity.distanceMeters,
    movingTimeSeconds: activity.movingTimeSeconds,
    elevationGainMeters: activity.elevationGainMeters,
    averageSpeedMps: activity.averageSpeedMps,
    averageHeartRate: activity.averageHeartRate,
    averageWatts: activity.averageWatts,
    trainingLoad: activity.trainingLoad,
    limited: activity.limited,
  };
}
