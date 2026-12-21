"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import type {
  CircleMarker,
  Map as LeafletMap,
  Polyline,
} from "leaflet";
import { MapPin, RefreshCw, Route } from "lucide-react";
import { getRoutePoints } from "@/lib/activity-analysis";
import type { ActivityStreams } from "@/lib/intervals/types";

type MapStatus = "loading" | "ready" | "error";

const START_ICON_HTML =
  '<span class="activity-map-pin activity-map-pin-start"><span class="activity-map-pin-pip"></span><span class="activity-map-pin-label">Start</span></span>';
const FINISH_ICON_HTML =
  '<span class="activity-map-pin activity-map-pin-finish"><span class="activity-map-pin-pip"></span><span class="activity-map-pin-label">Finish</span></span>';

export function ActivityMap({
  streams,
  cursorIndex,
  highlightRange,
}: {
  streams: ActivityStreams;
  cursorIndex: number | null;
  highlightRange: [number, number] | null;
}) {
  const route = useMemo(() => getRoutePoints(streams), [streams]);
  const hasRoute = route.length >= 2;
  const [status, setStatus] = useState<MapStatus>("loading");
  const [retryKey, setRetryKey] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const routeCasingRef = useRef<Polyline | null>(null);
  const routeLineRef = useRef<Polyline | null>(null);
  const highlightCasingRef = useRef<Polyline | null>(null);
  const highlightLineRef = useRef<Polyline | null>(null);
  const cursorMarkerRef = useRef<CircleMarker | null>(null);

  const highlightFrom = highlightRange ? highlightRange[0] : null;
  const highlightTo = highlightRange ? highlightRange[1] : null;
  const hasHighlight = highlightFrom !== null && highlightTo !== null;

  useEffect(() => {
    if (!hasRoute) return;
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    let map: LeafletMap | null = null;
    let resizeObserver: ResizeObserver | null = null;

    async function createMap() {
      try {
        const L = (await import("leaflet")).default;
        if (cancelled || !containerRef.current) return;
        leafletRef.current = L;
        map = L.map(containerRef.current, {
          zoomControl: false,
          attributionControl: false,
          scrollWheelZoom: false,
          minZoom: 2,
          maxZoom: 19,
          worldCopyJump: true,
          zoomSnap: 0.25,
        });
        mapRef.current = map;

        L.control.zoom({ position: "bottomright" }).addTo(map);
        L.control.attribution({ position: "bottomleft", prefix: false }).addTo(map);
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
          maxZoom: 19,
          className: "activity-map-tiles",
        }).addTo(map);

        // A soft casing under the route line lifts it off the muted basemap.
        const routeCasing = L.polyline(route, {
          className: "activity-route-casing",
          weight: 8,
          opacity: 0.92,
          lineJoin: "round",
          lineCap: "round",
          interactive: false,
        }).addTo(map);
        routeCasingRef.current = routeCasing;

        const routeLine = L.polyline(route, {
          className: "activity-route",
          weight: 4,
          opacity: 0.96,
          lineJoin: "round",
          lineCap: "round",
          interactive: false,
        }).addTo(map);
        routeLineRef.current = routeLine;

        const startIcon = L.divIcon({
          className: "activity-map-pin-wrap",
          html: START_ICON_HTML,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        });
        const finishIcon = L.divIcon({
          className: "activity-map-pin-wrap",
          html: FINISH_ICON_HTML,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        });
        L.marker(route[0]!, {
          icon: startIcon,
          title: "Start",
          alt: "Start",
          interactive: false,
          keyboard: false,
        }).addTo(map);
        L.marker(route[route.length - 1]!, {
          icon: finishIcon,
          title: "Finish",
          alt: "Finish",
          interactive: false,
          keyboard: false,
        }).addTo(map);

        map.fitBounds(routeLine.getBounds(), {
          padding: [44, 44],
          maxZoom: 15,
        });

        resizeObserver = new ResizeObserver(() => {
          map?.invalidateSize();
        });
        resizeObserver.observe(containerRef.current);

        if (!cancelled) setStatus("ready");
      } catch {
        if (!cancelled) setStatus("error");
      }
    }

    void createMap();

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      if (map) map.remove();
      mapRef.current = null;
      leafletRef.current = null;
      routeCasingRef.current = null;
      routeLineRef.current = null;
      highlightCasingRef.current = null;
      highlightLineRef.current = null;
      cursorMarkerRef.current = null;
    };
  }, [hasRoute, retryKey, route]);

  useEffect(() => {
    if (status !== "ready") return;
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!map || !L) return;

    const latitude =
      cursorIndex !== null ? streams.latitude[cursorIndex] : null;
    const longitude =
      cursorIndex !== null ? streams.longitude[cursorIndex] : null;
    const valid =
      typeof latitude === "number" &&
      Number.isFinite(latitude) &&
      latitude >= -90 &&
      latitude <= 90 &&
      typeof longitude === "number" &&
      Number.isFinite(longitude) &&
      longitude >= -180 &&
      longitude <= 180;

    if (!valid) {
      if (cursorMarkerRef.current) {
        map.removeLayer(cursorMarkerRef.current);
        cursorMarkerRef.current = null;
      }
      return;
    }

    if (!cursorMarkerRef.current) {
      cursorMarkerRef.current = L.circleMarker([latitude, longitude], {
        radius: 5.5,
        className: "activity-map-cursor",
        interactive: false,
        weight: 3,
      }).addTo(map);
    } else {
      cursorMarkerRef.current.setLatLng([latitude, longitude]);
    }
    cursorMarkerRef.current.bringToFront();
  }, [cursorIndex, status, streams.latitude, streams.longitude]);

  useEffect(() => {
    if (status !== "ready") return;
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!map || !L) return;

    if (highlightCasingRef.current) {
      map.removeLayer(highlightCasingRef.current);
      highlightCasingRef.current = null;
    }
    if (highlightLineRef.current) {
      map.removeLayer(highlightLineRef.current);
      highlightLineRef.current = null;
    }

    if (highlightFrom !== null && highlightTo !== null) {
      const count = streams.time.length;
      const from = Math.max(0, Math.min(count - 1, Math.min(highlightFrom, highlightTo)));
      const to = Math.max(0, Math.min(count - 1, Math.max(highlightFrom, highlightTo)));
      const segment: [number, number][] = [];
      for (let index = from; index <= to; index += 1) {
        const latitude = streams.latitude[index];
        const longitude = streams.longitude[index];
        if (
          typeof latitude === "number" &&
          Number.isFinite(latitude) &&
          latitude >= -90 &&
          latitude <= 90 &&
          typeof longitude === "number" &&
          Number.isFinite(longitude) &&
          longitude >= -180 &&
          longitude <= 180
        ) {
          segment.push([latitude, longitude]);
        }
      }
      if (segment.length >= 2) {
        const casing = L.polyline(segment, {
          className: "activity-route-highlight-casing",
          weight: 10,
          opacity: 0.95,
          lineJoin: "round",
          lineCap: "round",
          interactive: false,
        }).addTo(map);
        highlightCasingRef.current = casing;

        const line = L.polyline(segment, {
          className: "activity-route-highlight",
          weight: 5,
          opacity: 1,
          lineJoin: "round",
          lineCap: "round",
          interactive: false,
        }).addTo(map);
        highlightLineRef.current = line;
        casing.bringToFront();
        line.bringToFront();
        map.fitBounds(line.getBounds(), {
          padding: [44, 44],
          maxZoom: 16,
        });
        cursorMarkerRef.current?.bringToFront();
        return;
      }
    }

    if (routeLineRef.current) {
      map.fitBounds(routeLineRef.current.getBounds(), {
        padding: [44, 44],
        maxZoom: 15,
      });
    }
    cursorMarkerRef.current?.bringToFront();
  }, [
    highlightFrom,
    highlightTo,
    status,
    streams.latitude,
    streams.longitude,
    streams.time.length,
  ]);

  if (!hasRoute) {
    return (
      <div className="flex min-h-[220px] flex-col items-center justify-center rounded-2xl border border-dashed border-outline bg-surface-muted/60 px-5 py-8 text-center">
        <MapPin aria-hidden="true" className="size-6 text-muted" />
        <p className="mt-3 text-sm font-semibold text-on-surface">
          No GPS route recorded
        </p>
        <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted">
          This activity has no location stream, so there is no map to show.
        </p>
      </div>
    );
  }

  return (
    <div className="activity-map relative overflow-hidden rounded-2xl border border-outline bg-surface-muted/60">
      <div
        ref={containerRef}
        role="region"
        aria-label="Route map"
        className="h-[320px] w-full sm:h-[380px]"
      />
      {status === "ready" ? (
        <div className="pointer-events-none absolute left-3 top-3 z-[500]">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-outline/70 bg-[color-mix(in_oklab,var(--surface)_86%,transparent)] px-2.5 py-1.5 text-[0.7rem] font-medium leading-none text-on-surface shadow-panel backdrop-blur-md">
            <Route
              aria-hidden="true"
              className="size-3.5 shrink-0 text-muted"
              strokeWidth={1.8}
            />
            <span
              aria-hidden="true"
              className="h-1 w-3.5 rounded-full"
              style={{
                background: hasHighlight
                  ? "var(--chart-route-highlight)"
                  : "var(--chart-route)",
              }}
            />
            {hasHighlight ? "Highlighted interval" : "Route"}
          </span>
        </div>
      ) : null}
      {status === "loading" ? (
        <div
          aria-busy="true"
          aria-label="Loading map"
          className="absolute inset-0 z-[900] grid place-items-center bg-surface-container/80 backdrop-blur-sm"
        >
          <span className="inline-flex items-center gap-2 text-sm font-medium text-muted">
            <span className="skeleton block size-4 rounded-full" />
            Loading map...
          </span>
        </div>
      ) : null}
      {status === "error" ? (
        <div className="absolute inset-0 z-[900] grid place-items-center bg-surface-container/90 px-5 text-center">
          <div>
            <p className="text-sm font-semibold text-on-surface">
              The map could not load.
            </p>
            <p className="mt-1 text-xs text-muted">
              Check your connection and try again.
            </p>
            <button
              type="button"
              onClick={() => {
                setStatus("loading");
                setRetryKey((value) => value + 1);
              }}
              className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-xl border border-outline-strong bg-surface px-3.5 text-xs font-medium text-on-surface transition-colors hover:bg-surface-muted"
            >
              <RefreshCw aria-hidden="true" className="size-3.5" />
              Try again
            </button>
          </div>
        </div>
      ) : null}
      <p className="sr-only">
        Route map with start and finish markers. The highlighted segment follows
        the selected interval, and the cursor dot follows the chart cursor.
      </p>
    </div>
  );
}
