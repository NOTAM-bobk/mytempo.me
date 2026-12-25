"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useIsFetching, useIsMutating } from "@tanstack/react-query";

const ROUTE_TIMEOUT_MS = 10_000;
const SAME_PAGE_TIMEOUT_MS = 1_500;

type RouteStart = { path: string };

/**
 * A slim progress bar at the top of the page. It moves while data loads, a
 * save is in flight, or a link is opening another page. It completes and
 * fades out when loading stops.
 */
export function TopProgressBar() {
  const pathname = usePathname();
  // Only first loads and error retries move the bar. Background refreshes of
  // cached data (polling, invalidation) stay quiet.
  const fetchingCount = useIsFetching({
    predicate: (query) => query.state.data === undefined,
  });
  const mutatingCount = useIsMutating();
  const [routeStart, setRouteStart] = useState<RouteStart | null>(null);
  const [display, setDisplay] = useState({ visible: false, progress: 0 });
  const progressRef = useRef(0);
  const routeTimerRef = useRef<number | null>(null);

  // A route bar from an earlier path stops as soon as the path changes.
  const routeLoading = routeStart !== null && routeStart.path === pathname;
  const active = fetchingCount > 0 || mutatingCount > 0 || routeLoading;

  // Start the bar when a link points to a different page.
  useEffect(() => {
    function clearRouteTimer() {
      if (routeTimerRef.current !== null) {
        window.clearTimeout(routeTimerRef.current);
        routeTimerRef.current = null;
      }
    }
    function startRoute(samePath: boolean) {
      setRouteStart({ path: window.location.pathname });
      clearRouteTimer();
      routeTimerRef.current = window.setTimeout(
        () => {
          setRouteStart(null);
          routeTimerRef.current = null;
        },
        samePath ? SAME_PAGE_TIMEOUT_MS : ROUTE_TIMEOUT_MS,
      );
    }
    function onClick(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const target =
        event.target instanceof Element
          ? event.target.closest("a[href]")
          : null;
      if (!(target instanceof HTMLAnchorElement)) return;
      if (target.target && target.target !== "_self") return;
      if (target.hasAttribute("download")) return;
      let url: URL;
      try {
        url = new URL(target.href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      if (url.pathname.startsWith("/api/")) return;
      const samePath = url.pathname === window.location.pathname;
      const samePage = samePath && url.search === window.location.search;
      if (samePage) return;
      startRoute(samePath);
    }
    function onPopState() {
      startRoute(false);
    }
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPopState);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPopState);
      clearRouteTimer();
    };
  }, []);

  // Grow toward 92 percent while loading. The bar waits a moment before it
  // shows, so fast page switches finish without a flash. State updates run
  // in timers.
  useEffect(() => {
    if (!active) return;
    let timer: number | null = null;
    function tick() {
      const current = progressRef.current;
      progressRef.current =
        current <= 0 || current >= 100
          ? 10
          : Math.min(92, current + Math.max(1.5, (92 - current) * 0.12));
      setDisplay({ visible: true, progress: progressRef.current });
    }
    const startTimer = window.setTimeout(() => {
      tick();
      timer = window.setInterval(tick, 160);
    }, 140);
    return () => {
      window.clearTimeout(startTimer);
      if (timer !== null) window.clearInterval(timer);
    };
  }, [active]);

  // Complete to 100 percent, then fade out. State updates run in timers.
  useEffect(() => {
    if (active || !display.visible) return;
    const completeTimer = window.setTimeout(() => {
      progressRef.current = 100;
      setDisplay({ visible: true, progress: 100 });
    }, 0);
    const hideTimer = window.setTimeout(() => {
      progressRef.current = 0;
      setDisplay({ visible: false, progress: 0 });
    }, 300);
    return () => {
      window.clearTimeout(completeTimer);
      window.clearTimeout(hideTimer);
    };
  }, [active, display.visible]);

  if (!display.visible) return null;

  return (
    <div
      className="top-progress"
      role="progressbar"
      aria-label="Loading"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(display.progress)}
    >
      <div
        className="top-progress-bar"
        style={{
          width: `${Math.max(0, Math.min(100, display.progress))}%`,
        }}
      />
    </div>
  );
}
