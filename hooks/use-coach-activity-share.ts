"use client";

import { useEffect, useMemo } from "react";
import { useCoachOverview } from "@/hooks/use-coach";
import { apiJson } from "@/lib/api-client";
import type { CoachActivityShareItem } from "@/lib/coach/rules";
import type { ActivitySummary } from "@/lib/intervals/types";

/**
 * Shares recent activity summaries with the athlete's accepted coaches so the
 * coach calendar can show completed activities. Only the summary is sent:
 * name, sport, start time, distance, moving time, heart rate, and load.
 *
 * The send is quiet and idempotent: it runs when the athlete has an accepted
 * coach and the payload changed since the last successful send.
 */

const SHARE_DIGEST_KEY = "splitline:coach-activity-share:v1";
const SHARE_LIMIT = 120;

let memoryDigest: string | null = null;

function readDigest(): string | null {
  if (memoryDigest) return memoryDigest;
  try {
    return window.localStorage.getItem(SHARE_DIGEST_KEY);
  } catch {
    return null;
  }
}

function writeDigest(value: string): void {
  memoryDigest = value;
  try {
    window.localStorage.setItem(SHARE_DIGEST_KEY, value);
  } catch {
    // Storage is off. The in-memory digest still stops repeat sends.
  }
}

function bounded(
  value: number | null | undefined,
  max: number,
): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.min(Math.max(0, value), max);
}

function toShareItem(activity: ActivitySummary): CoachActivityShareItem | null {
  const startDateLocal = (
    activity.startDateLocal ??
    activity.startDate ??
    ""
  ).trim();
  if (startDateLocal.length < 10) return null;
  return {
    activityId: activity.id.slice(0, 120),
    name: (activity.name || "Activity").slice(0, 200),
    type: activity.type?.trim().slice(0, 80) || null,
    startDateLocal: startDateLocal.slice(0, 40),
    distanceMeters: bounded(activity.distanceMeters, 1_000_000),
    movingTimeSeconds: bounded(activity.movingTimeSeconds, 1_000_000),
    averageHeartRate: bounded(activity.averageHeartRate, 400),
    trainingLoad: bounded(activity.trainingLoad, 10_000),
  };
}

function digestOf(text: string): string {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `${text.length}:${(hash >>> 0).toString(36)}`;
}

export function useCoachActivityShare({
  activities,
  enabled,
}: {
  activities: readonly ActivitySummary[];
  enabled: boolean;
}) {
  const overviewQuery = useCoachOverview(enabled);
  const hasCoach = (overviewQuery.data?.coaches.length ?? 0) > 0;

  const payload = useMemo(() => {
    if (!enabled || !hasCoach) return null;
    const seen = new Set<string>();
    const items: CoachActivityShareItem[] = [];
    for (const activity of activities) {
      if (!activity.id || seen.has(activity.id)) continue;
      const item = toShareItem(activity);
      if (!item) continue;
      seen.add(activity.id);
      items.push(item);
      if (items.length >= SHARE_LIMIT) break;
    }
    if (items.length === 0) return null;
    items.sort(
      (a, b) =>
        a.startDateLocal.localeCompare(b.startDateLocal) ||
        a.activityId.localeCompare(b.activityId),
    );
    const json = JSON.stringify(items);
    return { items, digest: digestOf(json) };
  }, [activities, enabled, hasCoach]);

  useEffect(() => {
    if (!payload) return;
    if (readDigest() === payload.digest) return;
    let cancelled = false;
    void apiJson<{ ok: true; saved: number }>("/api/coach/activities", {
      method: "POST",
      body: JSON.stringify({ activities: payload.items }),
    })
      .then(() => {
        if (!cancelled) writeDigest(payload.digest);
      })
      .catch(() => {
        // Stay quiet. The next calendar load tries again.
      });
    return () => {
      cancelled = true;
    };
  }, [payload]);
}
