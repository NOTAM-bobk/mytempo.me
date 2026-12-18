"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import type { SportGroupId } from "@/lib/sports";

type LeafletModule = typeof import("leaflet");

type RoutePoint = { lat: number; lng: number; index: number };

function buildRoutePoints(
  lat: (number | null)[],
  lng: (number | null)[],
  indices: number[],
): RoutePoint[] {
  const points: RoutePoint[] = [];
  const count = Math.min(lat.length, lng.length, indices.length);
  for (let position = 0; position < count; position += 1) {
    const latitude = lat[position];
    const longitude = lng[position];
    const index = indices[position];
    if (
      typeof latitude === "number" &&
      typeof longitude === "number" &&
      Number.isFinite(latitude) &&
      Number.isFinite(longitude) &&
      index !== undefined
    ) {
      points.push({ lat: latitude, lng: longitude, index });
    }
  }
  return points;
}

function readCssVar(name: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  return value || fallback;
}

function useThemeVersion(): number {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const observer = new MutationObserver(() =>
      setVersion((current) => current + 1),
    );
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, []);
  return version;
}

export function ActivityMap({
  lat,
  lng,
  indices,
  selectedRange,
  hoverIndex,
  sportGroup,
}: {
  lat: (number | null)[];
  lng: (number | null)[];
  indices: number[];
  selectedRange: { fromIndex: number; toIndex: number } | null;
  hoverIndex: number | null;
  sportGroup: SportGroupId;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Leaflet.Map | null>(null);
  const leafletRef = useRef<LeafletModule | null>(null);
  const routeLayerRef = useRef<Leaflet.Polyline | null>(null);
  const startLayerRef = useRef<Leaflet.CircleMarker | null>(null);
  const finishLayerRef = useRef<Leaflet.CircleMarker | null>(null);
  const selectedLayerRef = useRef<Leaflet.Polyline | null>(null);
  const hoverLayerRef = useRef<Leaflet.CircleMarker | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const themeVersion = useThemeVersion();

  const points = useMemo(
    () => buildRoutePoints(lat, lng, indices),
    [lat, lng, indices],
  );
  const routeKey = useMemo(
    () => `${points.length}:${points[0]?.lat ?? 0}:${points[0]?.lng ?? 0}:${points[points.length - 1]?.lat ?? 0}:${points[points.length - 1]?.lng ?? 0}`,
    [points],
  );

  // Create the Leaflet map once, after hydration.
  useEffect(() => {
    let cancelled = false;
    const container = containerRef.current;
    if (!container) return;

    (async () => {
      try {
        const mod = (await import("leaflet")) as unknown as {
          default?: LeafletModule;
        };
        const L = mod.default ?? (mod as unknown as LeafletModule);
        if (cancelled) return;

        const map = L.map(container, {
          zoomControl: true,
          attributionControl: true,
          scrollWheelZoom: false,
          preferCanvas: true,
        });
        map.attributionControl.setPrefix(false);
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
        }).addTo(map);

        leafletRef.current = L;
        mapRef.current = map;
        setReady(true);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();

    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      leafletRef.current = null;
      routeLayerRef.current = null;
      startLayerRef.current = null;
      finishLayerRef.current = null;
      selectedLayerRef.current = null;
      hoverLayerRef.current = null;
    };
  }, []);

  // Keep the map sized to its container.
  useEffect(() => {
    const container = containerRef.current;
    const map = mapRef.current;
    if (!ready || !container || !map) return;
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(container);
    map.invalidateSize();
    return () => observer.disconnect();
  }, [ready]);

  // Draw the route and start/finish markers.
  useEffect(() => {
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!ready || !map || !L) return;

    if (routeLayerRef.current) map.removeLayer(routeLayerRef.current);
    if (startLayerRef.current) map.removeLayer(startLayerRef.current);
    if (finishLayerRef.current) map.removeLayer(finishLayerRef.current);
    routeLayerRef.current = null;
    startLayerRef.current = null;
    finishLayerRef.current = null;

    if (points.length < 2) return;

    const latlngs = points.map(
      (point) => [point.lat, point.lng] as [number, number],
    );
    const routeColor = readCssVar(`--sport-${sportGroup}`, "#0b6b60");
    const surfaceColor = readCssVar("--surface", "#ffffff");
    const startColor = readCssVar("--secondary", "#0b6b60");
    const finishColor = readCssVar("--primary", "#b84212");

    const route = L.polyline(latlngs, {
      color: routeColor,
      weight: 4,
      opacity: 0.9,
      lineJoin: "round",
      lineCap: "round",
    }).addTo(map);
    routeLayerRef.current = route;

    const first = points[0]!;
    const last = points[points.length - 1]!;
    startLayerRef.current = L.circleMarker([first.lat, first.lng], {
      radius: 7,
      color: surfaceColor,
      weight: 2,
      fillColor: startColor,
      fillOpacity: 1,
    })
      .addTo(map)
      .bindTooltip("Start");
    finishLayerRef.current = L.circleMarker([last.lat, last.lng], {
      radius: 7,
      color: surfaceColor,
      weight: 2,
      fillColor: finishColor,
      fillOpacity: 1,
    })
      .addTo(map)
      .bindTooltip("Finish");

    map.fitBounds(route.getBounds(), { padding: [20, 20], maxZoom: 16 });
  }, [ready, points, routeKey, sportGroup, themeVersion]);

  // Highlight the selected interval on the route.
  useEffect(() => {
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!ready || !map || !L) return;

    if (selectedLayerRef.current) map.removeLayer(selectedLayerRef.current);
    selectedLayerRef.current = null;

    if (!selectedRange) return;
    const slice = points.filter(
      (point) =>
        point.index >= selectedRange.fromIndex &&
        point.index <= selectedRange.toIndex,
    );
    if (slice.length < 2) return;

    selectedLayerRef.current = L.polyline(
      slice.map((point) => [point.lat, point.lng] as [number, number]),
      {
        color: readCssVar("--primary", "#b84212"),
        weight: 7,
        opacity: 0.95,
        lineCap: "round",
        lineJoin: "round",
      },
    )
      .addTo(map)
      .bringToFront();
  }, [ready, points, selectedRange, themeVersion]);

  // Crosshair marker synced with the chart cursor.
  useEffect(() => {
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!ready || !map || !L) return;

    if (hoverLayerRef.current) map.removeLayer(hoverLayerRef.current);
    hoverLayerRef.current = null;

    if (hoverIndex === null || points.length === 0) return;
    let nearest = points[0]!;
    for (const point of points) {
      if (
        Math.abs(point.index - hoverIndex) < Math.abs(nearest.index - hoverIndex)
      ) {
        nearest = point;
      }
    }
    hoverLayerRef.current = L.circleMarker([nearest.lat, nearest.lng], {
      radius: 6,
      color: readCssVar("--surface", "#ffffff"),
      weight: 2,
      fillColor: readCssVar("--primary", "#b84212"),
      fillOpacity: 1,
    }).addTo(map);
  }, [ready, points, hoverIndex, themeVersion]);

  const ariaLabel = `Route map with ${points.length} GPS points, a start marker and a finish marker.`;

  return (
    <div className="map-surface relative h-[300px] overflow-hidden rounded-2xl border border-outline bg-surface-container sm:h-[360px]">
      {failed ? (
        <div className="flex h-full items-center justify-center px-5 text-center text-sm text-muted">
          The map could not load. The route data is still used by the charts.
        </div>
      ) : (
        <>
          <div
            ref={containerRef}
            role="img"
            aria-label={ariaLabel}
            className="h-full w-full"
          />
          {!ready ? (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-surface-container text-sm text-muted">
              Loading map…
            </div>
          ) : null}
          {ready ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-2 left-2 z-[1000] flex items-center gap-3 rounded-full border border-outline bg-surface/95 px-3 py-1 text-[0.62rem] font-semibold text-on-surface shadow-lift"
            >
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="size-2 rounded-full"
                  style={{ backgroundColor: "var(--secondary)" }}
                />
                Start
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="size-2 rounded-full"
                  style={{ backgroundColor: "var(--primary)" }}
                />
                Finish
              </span>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
