"use client";

import { useEffect, useState } from "react";

type EdgeState = { top: boolean; bottom: boolean };

const HIDDEN: EdgeState = { top: false, bottom: false };

/**
 * Soft frosted bands at the top and bottom of the window scroll area.
 * A band fades in only when there is content past that edge, so pages that
 * fit on screen stay clean.
 */
export function ScrollEdgeBlur() {
  const [edges, setEdges] = useState<EdgeState>(HIDDEN);

  useEffect(() => {
    const root = document.documentElement;
    let frame = 0;
    const update = () => {
      frame = 0;
      const scrollTop = window.scrollY;
      const maxScroll = Math.max(root.scrollHeight - window.innerHeight, 0);
      const top = scrollTop > 6;
      const bottom = maxScroll - scrollTop > 6;
      setEdges((prev) =>
        prev.top === top && prev.bottom === bottom ? prev : { top, bottom },
      );
    };
    const schedule = () => {
      if (frame !== 0) return;
      frame = window.requestAnimationFrame(update);
    };

    update();
    // Check again after the first paint, once the page has settled.
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(schedule);
    observer?.observe(document.body);
    observer?.observe(root);

    return () => {
      if (frame !== 0) window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      observer?.disconnect();
    };
  }, []);

  return (
    <>
      <div
        aria-hidden="true"
        data-visible={edges.top ? "true" : "false"}
        className="page-edge-blur page-edge-blur-top"
      />
      <div
        aria-hidden="true"
        data-visible={edges.bottom ? "true" : "false"}
        className="page-edge-blur page-edge-blur-bottom"
      />
    </>
  );
}
