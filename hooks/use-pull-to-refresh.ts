"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

export type PullRefreshPhase = "idle" | "pulling" | "ready" | "refreshing";

/** Visual pull distance (px) needed before release refreshes. */
export const PULL_READY_DISTANCE = 44;
/** Indicator height (px) held while the refresh runs. */
export const PULL_REFRESH_HEIGHT = 44;

const RESISTANCE = 0.5;
const MAX_DISTANCE = 88;
const MIN_REFRESH_MS = 450;
const START_SLOP = 6;

/**
 * Pull-to-refresh inside one scroll container. A downward touch drag that
 * starts at the top of the container reveals an indicator; release past the
 * ready distance calls onRefresh and keeps the indicator until it settles.
 * Native scroll, horizontal swipes, and long-press drags are left alone.
 */
export function usePullToRefresh(
  scrollRef: RefObject<HTMLElement | null>,
  onRefresh: () => void | Promise<unknown>,
  enabled = true,
): { phase: PullRefreshPhase; distance: number } {
  const [phase, setPhase] = useState<PullRefreshPhase>("idle");
  const [distance, setDistance] = useState(0);
  const refreshRef = useRef(onRefresh);
  const phaseRef = useRef<PullRefreshPhase>("idle");

  useEffect(() => {
    refreshRef.current = onRefresh;
  });

  useEffect(() => {
    const element = scrollRef.current;
    if (!element || !enabled) return;

    let tracking = false;
    let captured = false;
    let startX = 0;
    let startY = 0;
    let disposed = false;

    const setPhaseBoth = (next: PullRefreshPhase) => {
      phaseRef.current = next;
      setPhase(next);
    };

    const reset = () => {
      tracking = false;
      captured = false;
      setPhaseBoth("idle");
      setDistance(0);
    };

    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) {
        // A second finger ends the pull, so the indicator never stays stuck.
        if (tracking || captured) reset();
        tracking = false;
        captured = false;
        return;
      }
      tracking = false;
      captured = false;
      if (phaseRef.current === "refreshing") return;
      if (element.scrollTop > 0) return;
      const touch = event.touches[0];
      if (!touch) return;
      startX = touch.clientX;
      startY = touch.clientY;
      tracking = true;
    };

    const onTouchMove = (event: TouchEvent) => {
      if (!tracking) return;
      if (event.touches.length !== 1) {
        reset();
        return;
      }
      // A drag handler (calendar events) owns this gesture.
      if (event.defaultPrevented) {
        reset();
        return;
      }
      const touch = event.touches[0];
      if (!touch) return;
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;

      if (!captured) {
        if (dy < START_SLOP) {
          if (dy < -START_SLOP || Math.abs(dx) > START_SLOP) tracking = false;
          return;
        }
        if (Math.abs(dx) >= dy) {
          tracking = false;
          return;
        }
        if (element.scrollTop > 0) {
          tracking = false;
          return;
        }
        captured = true;
      }

      if (event.cancelable) event.preventDefault();
      const nextDistance = Math.min(MAX_DISTANCE, dy * RESISTANCE);
      setDistance(nextDistance);
      setPhaseBoth(nextDistance >= PULL_READY_DISTANCE ? "ready" : "pulling");
    };

    const onTouchEnd = () => {
      if (!tracking) return;
      const shouldRefresh = captured && phaseRef.current === "ready";
      tracking = false;
      captured = false;
      if (!shouldRefresh) {
        reset();
        return;
      }

      setPhaseBoth("refreshing");
      setDistance(PULL_REFRESH_HEIGHT);
      const startedAt = Date.now();
      let result: void | Promise<unknown>;
      try {
        result = refreshRef.current();
      } catch {
        result = undefined;
      }
      void Promise.resolve(result)
        .catch(() => undefined)
        .then(
          () =>
            new Promise<void>((resolve) => {
              const remaining = Math.max(
                0,
                MIN_REFRESH_MS - (Date.now() - startedAt),
              );
              if (remaining === 0) resolve();
              else window.setTimeout(resolve, remaining);
            }),
        )
        .then(() => {
          if (disposed) return;
          setPhaseBoth("idle");
          setDistance(0);
        });
    };

    const onTouchCancel = () => {
      if (!tracking) return;
      reset();
    };

    element.addEventListener("touchstart", onTouchStart, { passive: true });
    element.addEventListener("touchmove", onTouchMove, { passive: false });
    element.addEventListener("touchend", onTouchEnd);
    element.addEventListener("touchcancel", onTouchCancel);
    return () => {
      disposed = true;
      element.removeEventListener("touchstart", onTouchStart);
      element.removeEventListener("touchmove", onTouchMove);
      element.removeEventListener("touchend", onTouchEnd);
      element.removeEventListener("touchcancel", onTouchCancel);
    };
  }, [scrollRef, enabled]);

  return { phase, distance };
}
