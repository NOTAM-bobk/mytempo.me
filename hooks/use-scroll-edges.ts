"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type ScrollEdges = { left: boolean; right: boolean };

const NONE: ScrollEdges = { left: false, right: false };

/**
 * Track whether a horizontal scroller has hidden content past either edge.
 * Pair it with ScrollEdgeMask to frost the cut-off side on phones. Resize is
 * observed on the scroller and its first child so wrapping layouts and new
 * options update the edges.
 */
export function useScrollEdges<T extends HTMLElement>(contentKey?: unknown) {
  const ref = useRef<T>(null);
  const [edges, setEdges] = useState<ScrollEdges>(NONE);

  const update = useCallback(() => {
    const element = ref.current;
    if (!element) return;
    const maxScroll = element.scrollWidth - element.clientWidth;
    const next: ScrollEdges = {
      left: element.scrollLeft > 4,
      right: maxScroll - element.scrollLeft > 4,
    };
    setEdges((current) =>
      current.left === next.left && current.right === next.right
        ? current
        : next,
    );
  }, []);

  useEffect(() => {
    // contentKey only exists so callers can re-measure after options change.
    void contentKey;
    update();
    const element = ref.current;
    if (!element) return;
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", update);
      return () => window.removeEventListener("resize", update);
    }
    const observer = new ResizeObserver(update);
    observer.observe(element);
    if (element.firstElementChild) observer.observe(element.firstElementChild);
    return () => observer.disconnect();
  }, [contentKey, update]);

  /** Scroll the selected tab fully into view, clear of the edge blur. */
  const revealActive = useCallback(
    (selector: string, inset = 28) => {
      const element = ref.current;
      if (!element) return;
      const active = element.querySelector<HTMLElement>(selector);
      if (!active) return;
      const listRect = element.getBoundingClientRect();
      const tabRect = active.getBoundingClientRect();
      if (tabRect.left < listRect.left) {
        element.scrollLeft -= listRect.left - tabRect.left + inset;
      } else if (tabRect.right > listRect.right) {
        element.scrollLeft += tabRect.right - listRect.right + inset;
      }
      update();
    },
    [update],
  );

  return { ref, edges, onScroll: update, update, revealActive };
}
