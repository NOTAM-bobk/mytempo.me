"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import {
  CUSTOM_METRICS_STORAGE_KEY,
  parseStoredCustomMetrics,
  serializeCustomMetrics,
  type CustomMetric,
} from "@/lib/activity-files/custom-metrics";

const CHANGE_EVENT = "splitline:custom-metrics-changed";

function subscribeCustomMetrics(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

function readStoredMetricsRaw(): string {
  try {
    return localStorage.getItem(CUSTOM_METRICS_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

/** Saved custom metric formulas from this browser's localStorage. */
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
      window.dispatchEvent(new Event(CHANGE_EVENT));
      return true;
    } catch {
      return false;
    }
  }, []);

  return { metrics, save };
}
