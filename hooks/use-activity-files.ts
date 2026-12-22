"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiJson } from "@/lib/api-client";
import type {
  ActivityFileDetailResponse,
  ActivityFileStreamsResponse,
  ActivityFileSummary,
  ActivityFilesOverview,
} from "@/lib/activity-files/types";
import { apiRetryDelay, shouldRetryApiQuery } from "@/lib/query-retry";

const OVERVIEW_STALE_MS = 30 * 1_000;
const DETAIL_STALE_MS = 5 * 60 * 1_000;
const STREAMS_STALE_MS = 30 * 60 * 1_000;

export function activityFilesQueryKey() {
  return ["activity-files"] as const;
}

export function activityFileQueryKey(fileId: string) {
  return ["activity-files", fileId] as const;
}

export function activityFileStreamsQueryKey(fileId: string) {
  return ["activity-files", fileId, "streams"] as const;
}

/** Summaries and daily fitness scores from Postgres. */
export function useActivityFilesOverview() {
  return useQuery<ActivityFilesOverview, Error>({
    queryKey: activityFilesQueryKey(),
    queryFn: () => apiJson<ActivityFilesOverview>("/api/activity-files"),
    staleTime: OVERVIEW_STALE_MS,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}

/** One file summary from Postgres (no streams). */
export function useActivityFileSummary(fileId: string) {
  return useQuery<ActivityFileSummary, Error>({
    queryKey: activityFileQueryKey(fileId),
    queryFn: async () => {
      const data = await apiJson<ActivityFileDetailResponse>(
        `/api/activity-files/${encodeURIComponent(fileId)}`,
      );
      return data.file;
    },
    staleTime: DETAIL_STALE_MS,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}

/**
 * Chart-ready streams from the compressed blob in object storage. Mount this
 * only on screens that draw charts, so list pages never download streams.
 */
export function useActivityFileStreams(fileId: string, enabled = true) {
  return useQuery<ActivityFileStreamsResponse, Error>({
    queryKey: activityFileStreamsQueryKey(fileId),
    queryFn: () =>
      apiJson<ActivityFileStreamsResponse>(
        `/api/activity-files/${encodeURIComponent(fileId)}/streams`,
      ),
    enabled,
    staleTime: STREAMS_STALE_MS,
    gcTime: STREAMS_STALE_MS,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}

export function useUploadActivityFile() {
  const queryClient = useQueryClient();
  return useMutation<ActivityFileSummary, Error, { file: File; title: string }>({
    mutationFn: async ({ file, title }) => {
      const form = new FormData();
      form.append("file", file, file.name);
      const trimmed = title.trim();
      if (trimmed.length > 0) form.append("title", trimmed);
      const data = await apiJson<{ file: ActivityFileSummary }>(
        "/api/activity-files",
        { method: "POST", body: form },
      );
      return data.file;
    },
    onSuccess: (file) => {
      queryClient.setQueryData(activityFileQueryKey(file.id), file);
      void queryClient.invalidateQueries({
        queryKey: activityFilesQueryKey(),
        exact: true,
      });
    },
  });
}

export function useDeleteActivityFile() {
  const queryClient = useQueryClient();
  return useMutation<{ ok: true }, Error, string>({
    mutationFn: (fileId) =>
      apiJson<{ ok: true }>(
        `/api/activity-files/${encodeURIComponent(fileId)}`,
        { method: "DELETE" },
      ),
    onSuccess: (_data, fileId) => {
      queryClient.removeQueries({ queryKey: activityFileQueryKey(fileId) });
      void queryClient.invalidateQueries({
        queryKey: activityFilesQueryKey(),
        exact: true,
      });
    },
  });
}
