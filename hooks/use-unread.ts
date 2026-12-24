"use client";

import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { activityNoteQueryKey } from "@/hooks/use-activity-notes";
import { apiJson } from "@/lib/api-client";
import type { ActivityNoteResponse } from "@/lib/activity-notes";
import type { IntervalsOverview, MyTempoOverview } from "@/lib/messages/types";

/** Shared with the messages inboxes so reading a chat clears the nav badge. */
export const INTERVALS_OVERVIEW_KEY = [
  "messages",
  "intervals",
  "overview",
] as const;
export const MYTEMPO_OVERVIEW_KEY = [
  "messages",
  "mytempo",
  "overview",
] as const;
export const UNREAD_NOTES_KEY = ["activities", "unread-notes"] as const;

const BADGE_POLL_MS = 30_000;
const EMPTY_IDS: string[] = [];

export type UnreadNotesResponse = {
  ok: true;
  count: number;
  activityIds: string[];
};

function sumUnread(
  chats: readonly { unreadCount?: number | null }[],
): number {
  return chats.reduce(
    (sum, chat) => sum + Math.max(0, Math.floor(chat.unreadCount ?? 0)),
    0,
  );
}

/**
 * Total unread messages across the intervals.icu and Zone2 Group inboxes.
 * Uses the same cache keys as the inboxes, so opening an unread chat drops
 * the badge right away. Errors stay silent and read as zero.
 */
export function useUnreadMessageCount({
  intervals = true,
  mytempo = true,
}: {
  intervals?: boolean;
  mytempo?: boolean;
} = {}): number {
  const intervalsQuery = useQuery<IntervalsOverview, Error, number>({
    queryKey: INTERVALS_OVERVIEW_KEY,
    queryFn: () => apiJson<IntervalsOverview>("/api/messages/intervals"),
    select: (data) => sumUnread(data.chats),
    enabled: intervals,
    staleTime: BADGE_POLL_MS,
    refetchInterval: BADGE_POLL_MS,
    retry: false,
  });
  const mytempoQuery = useQuery<MyTempoOverview, Error, number>({
    queryKey: MYTEMPO_OVERVIEW_KEY,
    queryFn: () => apiJson<MyTempoOverview>("/api/messages/mytempo"),
    select: (data) => sumUnread(data.groups),
    enabled: mytempo,
    staleTime: BADGE_POLL_MS,
    refetchInterval: BADGE_POLL_MS,
    retry: false,
  });
  return (intervalsQuery.data ?? 0) + (mytempoQuery.data ?? 0);
}

/**
 * Activities with an unread note from a coach. Drives the Activities nav
 * badge and the "Coach note" pill on activity rows.
 */
export function useUnreadActivityNotes(enabled = true): {
  count: number;
  activityIds: ReadonlySet<string>;
} {
  const query = useQuery<UnreadNotesResponse, Error>({
    queryKey: UNREAD_NOTES_KEY,
    queryFn: async () => {
      try {
        return await apiJson<UnreadNotesResponse>("/api/activities/unread-notes");
      } catch {
        return { ok: true as const, count: 0, activityIds: [] };
      }
    },
    enabled,
    staleTime: BADGE_POLL_MS,
    refetchInterval: BADGE_POLL_MS,
    retry: false,
  });
  const ids = query.data?.activityIds ?? EMPTY_IDS;
  const activityIds = useMemo(() => new Set(ids), [ids]);
  return { count: ids.length, activityIds };
}

/**
 * Mark coach notes on one activity as read. Updates the activity note cache
 * and the unread-notes cache right away, so the badge clears when the athlete
 * opens the Notes panel.
 */
export function useMarkCoachNotesRead(activityId: string) {
  const queryClient = useQueryClient();
  return useMutation<{ ok: true; marked?: boolean }, Error, void>({
    mutationFn: () =>
      apiJson<{ ok: true; marked?: boolean }>(
        `/api/activities/${encodeURIComponent(activityId)}/notes`,
        { method: "PATCH" },
      ),
    onMutate: () => {
      const now = new Date().toISOString();
      queryClient.setQueryData<ActivityNoteResponse>(
        activityNoteQueryKey(activityId),
        (previous) =>
          previous
            ? {
                ...previous,
                coachNotes: (previous.coachNotes ?? []).map((note) =>
                  note.readAt ? note : { ...note, readAt: now },
                ),
              }
            : previous,
      );
      queryClient.setQueryData<UnreadNotesResponse>(
        UNREAD_NOTES_KEY,
        (previous) => {
          if (!previous) return previous;
          const activityIds = previous.activityIds.filter(
            (id) => id !== activityId,
          );
          return { ...previous, count: activityIds.length, activityIds };
        },
      );
    },
    onError: () => {
      void queryClient.invalidateQueries({
        queryKey: activityNoteQueryKey(activityId),
      });
      void queryClient.invalidateQueries({ queryKey: UNREAD_NOTES_KEY });
    },
  });
}
