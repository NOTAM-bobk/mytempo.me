"use client";

import { useSyncExternalStore, type ReactNode } from "react";

// Mirrors the strip breakpoint in landing.css (.lp-shots-grid).
const SCROLLER_QUERY = "(max-width: 1023px)";

function subscribe(onChange: () => void) {
  const media = window.matchMedia(SCROLLER_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function getSnapshot() {
  return window.matchMedia(SCROLLER_QUERY).matches;
}

function getServerSnapshot() {
  return false;
}

/**
 * Wraps the hero screenshots. Only when the strip actually scrolls (tablet and
 * phone widths) does it become a focusable scroll region, so desktop keyboard
 * users do not land on a dead extra tab stop.
 */
export function ShotsScroller({ children }: { children: ReactNode }) {
  const scrollable = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  return (
    <div
      className="lp-shots-scroll"
      role="region"
      aria-label="App screenshots from the demo athlete. Scroll or swipe sideways on small screens."
      tabIndex={scrollable ? 0 : undefined}
    >
      {children}
    </div>
  );
}
