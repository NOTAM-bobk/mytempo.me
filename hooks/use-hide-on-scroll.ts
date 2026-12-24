"use client";

import { useEffect, useState } from "react";

/**
 * True while the page is scrolling down, false again after the person
 * scrolls back up. Small movements are ignored so the controls do not flicker.
 */
export function useHideOnScrollDown(threshold = 8): boolean {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    let lastY = window.scrollY;
    let ticking = false;

    const update = () => {
      ticking = false;
      const y = Math.max(0, window.scrollY);
      if (y <= 24) {
        lastY = y;
        setHidden(false);
        return;
      }
      const delta = y - lastY;
      if (delta > threshold) {
        lastY = y;
        setHidden(true);
      } else if (delta < -threshold) {
        lastY = y;
        setHidden(false);
      }
    };

    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [threshold]);

  return hidden;
}

/** Classes that slide a block out of view and collapse its space. */
export function hideOnScrollClass(hidden: boolean): string {
  return hidden
    ? "pointer-events-none max-h-0 overflow-hidden opacity-0"
    : "max-h-[48rem] opacity-100";
}
