"use client";

import { useSyncExternalStore } from "react";
import { dateKeyFromLocalDate } from "@/lib/date-keys";

let cached: { checkedAt: number; key: string } | null = null;

function getSnapshot(): string {
  const now = Date.now();
  if (!cached || now - cached.checkedAt > 60_000) {
    cached = { checkedAt: now, key: dateKeyFromLocalDate(new Date()) };
  }
  return cached.key;
}

function getServerSnapshot(): null {
  return null;
}

/** Midnight rollover is picked up on the next render; no interval is needed. */
function subscribe(): () => void {
  return () => {};
}

/**
 * Returns today's local YYYY-MM-DD after hydration, and null during SSR and
 * the first hydration render. This avoids server/client timezone mismatches.
 */
export function useTodayKey(): string | null {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
