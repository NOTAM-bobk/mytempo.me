"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import type {
  CircleMarker,
  Map as LeafletMap,
  Polyline,
} from "leaflet";
import { MapPin, RefreshCw } from "lucide-react";
import { getRoutePoints } from "@/lib/activity-analysis";
import type { ActivityStreams } from "@/lib/intervals/types";

type MapStatus = "loading" | "ready" | "error";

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
  const routeLineRef = useRef<Polyline | null>(null);
  const highlightLineRef = useRef<Polyline | null>(null);
  const cursorMarkerRef = useRef<CircleMarker | null>(null);

  const highlightFrom = highlightRange ? highlightRange[0] : null;
  const highlightTo = highlightRange ? highlightRange[1] : null;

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
          zoomControl: true,
          attributionControl: true,
          scrollWheelZoom: false,
          minZoom: 2,
          maxZoom: 19,
          worldCopyJump: true,
        });
        mapRef.current = map;

        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
          maxZoom: 19,
        }).addTo(map);

        const routeLine = L.polyline(route, {
          className: "activity-route",
          weight: 4,
          opacity: 0.9,
          lineJoin: "round",
          lineCap: "round",
          interactive: false,
        }).addTo(map);
        routeLineRef.current = routeLine;

        const startIcon = L.divIcon({
          className: "activity-map-pin-wrap",
          html: '<span class="activity-map-pin activity-map-pin-start">S</span>',
          iconSize: [26, 26],
          iconAnchor: [13, 13],
        });
        const finishIcon = L.divIcon({
          className: "activity-map-pin-wrap",
          html: '<span class="activity-map-pin activity-map-pin-finish">F</span>',
          iconSize: [26, 26],
          iconAnchor: [13, 13],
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
          padding: [28, 28],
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
      routeLineRef.current = null;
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
        radius: 6,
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
        const line = L.polyline(segment, {
          className: "activity-route-highlight",
          weight: 7,
          opacity: 1,
          lineJoin: "round",
          lineCap: "round",
          interactive: false,
        }).addTo(map);
        highlightLineRef.current = line;
        line.bringToFront();
        map.fitBounds(line.getBounds(), {
          padding: [28, 28],
          maxZoom: 16,
        });
        cursorMarkerRef.current?.bringToFront();
        return;
      }
    }

    if (routeLineRef.current) {
      map.fitBounds(routeLineRef.current.getBounds(), {
        padding: [28, 28],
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
      {status === "loading" ? (
        <div
          aria-busy="true"
          aria-label="Loading map"
          className="absolute inset-0 z-[500] grid place-items-center bg-surface-container/80 backdrop-blur-sm"
        >
          <span className="inline-flex items-center gap-2 text-sm font-medium text-muted">
            <span className="skeleton block size-4 rounded-full" />
            Loading map...
          </span>
        </div>
      ) : null}
      {status === "error" ? (
        <div className="absolute inset-0 z-[500] grid place-items-center bg-surface-container/90 px-5 text-center">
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
