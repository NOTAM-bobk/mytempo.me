"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import {
  CUSTOM_METRICS_CHANGE_EVENT,
  CUSTOM_METRICS_STORAGE_KEY,
  parseStoredCustomMetrics,
  serializeCustomMetrics,
  type CustomMetric,
} from "@/lib/activity-files/custom-metrics";

function subscribeCustomMetrics(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(CUSTOM_METRICS_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CUSTOM_METRICS_CHANGE_EVENT, onChange);
  };
}

function readStoredMetricsRaw(): string {
  try {
    return localStorage.getItem(CUSTOM_METRICS_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

/**
 * Saved custom metric formulas. They live in this browser's localStorage and
 * sync to the signed-in account, so the server can apply them to new
 * activities and other devices see the same list.
 */
export function useCustomMetrics() {
  const raw = useSyncExternalStore(
    subscribeCustomMetrics,
    readStoredMetricsRaw,
    () => "",
  );
  const metrics = useMemo<CustomMetric[]>(
    () => parseStoredCustomMetrics(raw || null),
    [raw],
  );

  const save = useCallback((next: readonly CustomMetric[]) => {
    try {
      localStorage.setItem(
        CUSTOM_METRICS_STORAGE_KEY,
        serializeCustomMetrics(next),
      );
      window.dispatchEvent(new Event(CUSTOM_METRICS_CHANGE_EVENT));
      return true;
    } catch {
      return false;
    }
  }, []);

  return { metrics, save };
}
