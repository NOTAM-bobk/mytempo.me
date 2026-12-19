"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import "leaflet/dist/leaflet.css";
import type { CircleMarker, Map as LeafletMap, Polyline } from "leaflet";
import { ChevronRight, MapPin, RefreshCw } from "lucide-react";
import { EmptyPanel } from "@/components/fitness/empty-panel";
import { SPORT_COLORS, SportTile } from "@/components/ui/sport-mark";
import { Skeleton } from "@/components/ui/skeleton";
import { useHeatmapRoutes } from "@/hooks/use-activity-heatmap";
import { useTodayKey } from "@/hooks/use-today-key";
import {
  formatActivityDate,
  formatDayShort,
} from "@/lib/calendar-format";
import type { HeatmapRoute } from "@/lib/activity-heatmap";
import type { ActivitySummary } from "@/lib/intervals/types";
import { SPORT_GROUPS, type SportGroupId } from "@/lib/sports";
import {
  formatDistanceShort,
  type UnitSystem,
} from "@/lib/units";

const FALLBACK_SPORT_COLORS: Record<SportGroupId, string> = {
  run: "#b84312",
  ride: "#0b6b60",
  swim: "#1d5fbf",
  strength: "#5c6a00",
  walk: "#6b4bb8",
  other: "#4d6468",
};

/** Resolve a CSS custom property (which may use light-dark) to a real color. */
function resolveColor(variable: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  const probe = document.createElement("span");
  probe.style.position = "absolute";
  probe.style.visibility = "hidden";
  probe.style.pointerEvents = "none";
  probe.style.color = variable;
  document.body.appendChild(probe);
  const color = getComputedStyle(probe).color;
  probe.remove();
  return color && color !== "rgba(0, 0, 0, 0)" ? color : fallback;
}

let heatSprite: HTMLCanvasElement | null = null;

/** Soft orange blob drawn once and stamped along each route for the heat layer. */
function getHeatSprite(): HTMLCanvasElement | null {
  if (heatSprite) return heatSprite;
  const sprite = document.createElement("canvas");
  sprite.width = 64;
  sprite.height = 64;
  const ctx = sprite.getContext("2d");
  if (!ctx) return null;
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, "rgba(255, 158, 64, 0.95)");
  gradient.addColorStop(0.4, "rgba(255, 108, 24, 0.55)");
  gradient.addColorStop(1, "rgba(255, 90, 0, 0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  heatSprite = sprite;
  return sprite;
}

type LayerState = {
  lines: Polyline[];
  dots: CircleMarker[];
  canvas: HTMLCanvasElement | null;
  redraw: (() => void) | null;
};

function HeatmapCanvas({ routes }: { routes: readonly HeatmapRoute[] }) {
  const router = useRouter();
  const todayKey = useTodayKey();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const layersRef = useRef<LayerState>({
    lines: [],
    dots: [],
    canvas: null,
    redraw: null,
  });
  const routesRef = useRef(routes);
  useEffect(() => {
    routesRef.current = routes;
  }, [routes]);
  const fittedKeyRef = useRef<string>("");
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [retryKey, setRetryKey] = useState(0);

  // Create the map, tile layer, and heat canvas once per mount or retry.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;

    async function init() {
      try {
        const L = (await import("leaflet")).default;
        if (cancelled || !containerRef.current) return;
        leafletRef.current = L;
        const map = L.map(containerRef.current, {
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

        const canvas = document.createElement("canvas");
        canvas.className = "activity-heat-canvas";
        canvas.style.position = "absolute";
        canvas.style.left = "0";
        canvas.style.top = "0";
        canvas.style.pointerEvents = "none";
        map.getPanes().overlayPane.appendChild(canvas);

        const drawHeat = () => {
          const currentMap = mapRef.current;
          const currentCanvas = layersRef.current.canvas;
          if (!currentMap || !currentCanvas) return;
          const size = currentMap.getSize();
          if (size.x <= 0 || size.y <= 0) return;
          const dpr = Math.min(2, window.devicePixelRatio || 1);
          currentCanvas.width = Math.max(1, Math.round(size.x * dpr));
          currentCanvas.height = Math.max(1, Math.round(size.y * dpr));
          currentCanvas.style.width = `${size.x}px`;
          currentCanvas.style.height = `${size.y}px`;
          L.DomUtil.setPosition(
            currentCanvas,
            currentMap.containerPointToLayerPoint([0, 0]),
          );
          const ctx = currentCanvas.getContext("2d");
          const sprite = getHeatSprite();
          if (!ctx || !sprite) return;
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, size.x, size.y);
          ctx.globalCompositeOperation = "lighter";
          const radius = 22;
          for (const route of routesRef.current) {
            const count = route.points.length;
            const step = Math.max(1, Math.ceil(count / 90));
            for (let index = 0; index < count; index += step) {
              const point = route.points[index];
              if (!point) continue;
              const projected = currentMap.latLngToContainerPoint(point);
              if (
                projected.x < -radius ||
                projected.y < -radius ||
                projected.x > size.x + radius ||
                projected.y > size.y + radius
              ) {
                continue;
              }
              ctx.globalAlpha = 0.085;
              ctx.drawImage(
                sprite,
                projected.x - radius,
                projected.y - radius,
                radius * 2,
                radius * 2,
              );
            }
          }
          ctx.globalAlpha = 1;
          ctx.globalCompositeOperation = "source-over";
        };

        layersRef.current.canvas = canvas;
        layersRef.current.redraw = drawHeat;
        map.on("moveend zoomend resize", drawHeat);
        resizeObserver = new ResizeObserver(() => {
          map.invalidateSize();
        });
        resizeObserver.observe(containerRef.current);

        if (!cancelled) setStatus("ready");
      } catch {
        if (!cancelled) setStatus("error");
      }
    }

    void init();

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
      leafletRef.current = null;
      layersRef.current = { lines: [], dots: [], canvas: null, redraw: null };
    };
  }, [retryKey]);

  // Draw route overlays and fit the map whenever the route list changes.
  useEffect(() => {
    if (status !== "ready") return;
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!map || !L) return;

    const layers = layersRef.current;
    for (const line of layers.lines) map.removeLayer(line);
    for (const dot of layers.dots) map.removeLayer(dot);
    layers.lines = [];
    layers.dots = [];

    const bounds = L.latLngBounds([]);
    for (const route of routes) {
      const color = resolveColor(
        SPORT_COLORS[route.group],
        FALLBACK_SPORT_COLORS[route.group],
      );
      const line = L.polyline(route.points, {
        color,
        weight: 2.5,
        opacity: 0.85,
        lineJoin: "round",
        lineCap: "round",
      }).addTo(map);

      const tooltip = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = route.activity.name;
      tooltip.appendChild(title);
      const dateLabel = route.date
        ? todayKey
          ? formatActivityDate(route.date, todayKey)
          : formatDayShort(route.date, true)
        : null;
      if (dateLabel) {
        const meta = document.createElement("span");
        meta.textContent = ` · ${dateLabel}`;
        tooltip.appendChild(meta);
      }
      line.bindTooltip(tooltip, {
        sticky: true,
        direction: "top",
        className: "activity-heat-tooltip",
      });
      line.on("click", () => {
        router.push(`/activities/${encodeURIComponent(route.activity.id)}`);
      });

      const first = route.points[0];
      if (first) {
        const dot = L.circleMarker(first, {
          radius: 3.5,
          color: "#ffffff",
          weight: 1.5,
          fillColor: color,
          fillOpacity: 1,
          interactive: false,
        }).addTo(map);
        layers.dots.push(dot);
      }
      layers.lines.push(line);
      for (const point of route.points) bounds.extend(point);
    }

    const fittedKey = routes.map((route) => route.activity.id).join(",");
    if (routes.length > 0 && bounds.isValid() && fittedKey !== fittedKeyRef.current) {
      fittedKeyRef.current = fittedKey;
      map.fitBounds(bounds, { padding: [32, 32], maxZoom: 14 });
    }
    layers.redraw?.();
  }, [routes, status, router, todayKey]);

  return (
    <>
      <div
        ref={containerRef}
        role="region"
        aria-label="Activity heatmap with routes"
        className="h-[420px] w-full sm:h-[520px]"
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
                fittedKeyRef.current = "";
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
    </>
  );
}

export function ActivityHeatmap({
  activities,
  unitSystem,
  periodLabel,
}: {
  activities: readonly ActivitySummary[];
  unitSystem: UnitSystem;
  periodLabel: string;
}) {
  const todayKey = useTodayKey();
  const { routes, pending } = useHeatmapRoutes(activities);

  if (activities.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-outline bg-surface-muted/50 p-4">
        <EmptyPanel
          icon={MapPin}
          title="No routed activities in this period"
          body="Activities with a GPS route appear on the map. Move to another period or clear the sport filter."
        />
      </div>
    );
  }

  if (routes.length === 0 && pending > 0) {
    return (
      <div
        aria-busy="true"
        aria-label="Loading activity map"
        className="rounded-2xl border border-outline"
      >
        <span className="sr-only">Loading activity routes...</span>
        <Skeleton className="h-[420px] w-full sm:h-[520px]" rounded="2xl" />
      </div>
    );
  }

  if (routes.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-outline bg-surface-muted/50 p-4">
        <EmptyPanel
          icon={MapPin}
          title="No GPS routes in this period"
          body="None of the activities in this period recorded a route."
        />
      </div>
    );
  }

  const sportGroups = [
    ...new Set(routes.map((route) => route.group)),
  ].sort() as SportGroupId[];
  const totalMeters = routes.reduce(
    (sum, route) => sum + (route.activity.distanceMeters ?? 0),
    0,
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-xs text-muted">
          <span className="font-semibold text-on-surface">{routes.length}</span>{" "}
          {routes.length === 1 ? "activity" : "activities"} with GPS ·{" "}
          <span className="tnum font-semibold text-on-surface">
            {formatDistanceShort(totalMeters, unitSystem)}
          </span>
        </p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.68rem] text-muted">
          <span className="inline-flex items-center gap-1.5">
            Activity heat
            <span
              aria-hidden="true"
              className="h-2 w-14 rounded-full"
              style={{
                background:
                  "linear-gradient(90deg, rgba(255,108,24,0.25), rgba(255,180,70,0.85), rgba(255,235,150,0.95))",
              }}
            />
          </span>
          {sportGroups.map((group) => (
            <span key={group} className="inline-flex items-center gap-1">
              <span
                aria-hidden="true"
                className="size-2 rounded-full"
                style={{ backgroundColor: SPORT_COLORS[group] }}
              />
              {SPORT_GROUPS[group].label}
            </span>
          ))}
        </div>
      </div>

      <div className="activity-map relative overflow-hidden rounded-2xl border border-outline bg-surface-muted/60">
        <HeatmapCanvas routes={routes} />
      </div>

      {pending > 0 ? (
        <p role="status" className="text-xs text-muted">
          Loading {pending} more {pending === 1 ? "route" : "routes"}...
        </p>
      ) : null}

      <section
        aria-label="Activities on the map"
        className="overflow-hidden rounded-2xl border border-outline bg-surface"
      >
        <ul className="divide-y divide-outline">
          {routes.map((route) => {
            const date = route.date;
            const meta = [
              SPORT_GROUPS[route.group].label,
              date
                ? todayKey
                  ? formatActivityDate(date, todayKey)
                  : formatDayShort(date, true)
                : null,
              route.activity.distanceMeters !== null
                ? formatDistanceShort(
                    route.activity.distanceMeters,
                    unitSystem,
                  )
                : null,
            ]
              .filter(Boolean)
              .join(" · ");
            return (
              <li key={route.activity.id}>
                <Link
                  href={`/activities/${encodeURIComponent(route.activity.id)}`}
                  className="group flex items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-surface-muted/60 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary"
                >
                  <SportTile group={route.group} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-on-surface transition-colors group-hover:text-primary">
                      {route.activity.name}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-muted">
                      {meta}
                    </span>
                  </span>
                  <ChevronRight
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted transition-colors group-hover:text-on-surface"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <p className="sr-only">
        Activity heatmap for {periodLabel} with {routes.length}{" "}
        {routes.length === 1 ? "route" : "routes"}. Select an activity in the
        list below the map to open its workout.
      </p>
    </div>
  );
}
