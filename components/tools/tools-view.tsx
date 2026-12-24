"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import { MascotBadge } from "@/components/ui/mascot";
import { Skeleton } from "@/components/ui/skeleton";
import { TOOL_IDS, type ToolId } from "@/lib/tool-ids";
import { cn } from "@/lib/utils";

export type { ToolId };

const TOOL_LABELS: Record<ToolId, string> = {
  zones: "Zones",
  insta: "Insta",
  curves: "Curves",
  heatmap: "Heatmap",
  predictor: "Predictor",
  splits: "Splits",
  gear: "Gear",
  convert: "Convert",
  form: "Form",
  stamina: "Stamina",
  age: "Age",
  paces: "Paces",
  gap: "GAP",
  track: "Track",
  band: "Pace band",
  calories: "Calories",
};

const TOOL_OPTIONS = TOOL_IDS.map((value) => ({
  value,
  label: TOOL_LABELS[value],
}));

type ToolPanelProps = { intervalsConnected: boolean; filesOnly?: boolean };

/** Matches the shared tool card frame while a tool chunk loads on demand. */
function ToolPanelSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading tool"
      className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
    >
      <span className="sr-only">Loading tool...</span>
      <div aria-hidden="true">
        <div className="flex items-start gap-3">
          <Skeleton className="size-10 shrink-0" rounded="xl" />
          <div className="min-w-0 flex-1">
            <Skeleton className="h-6 w-40 max-w-full" rounded="md" />
            <Skeleton className="mt-2 h-4 w-64 max-w-full" rounded="md" />
          </div>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <Skeleton className="h-11 w-full" rounded="lg" />
          <Skeleton className="h-11 w-full" rounded="lg" />
        </div>
        <Skeleton className="mt-4 h-36 w-full" rounded="xl" />
      </div>
    </div>
  );
}

function lazyTool(
  loader: () => Promise<ComponentType<ToolPanelProps>>,
): ComponentType<ToolPanelProps> {
  return dynamic(loader, { loading: () => <ToolPanelSkeleton /> });
}

/**
 * Each tool is its own chunk. Only the open tool loads, so the page and the
 * tab strip show at once and the rest of the tool code stays off the wire.
 */
const TOOL_PANELS: Record<ToolId, ComponentType<ToolPanelProps>> = {
  zones: lazyTool(() =>
    import("@/components/tools/zones-viewer").then((mod) => mod.ZonesViewer),
  ),
  insta: lazyTool(() =>
    import("@/components/tools/instagram-post").then((mod) => mod.InstagramPost),
  ),
  curves: lazyTool(() =>
    import("@/components/tools/curve-explorer").then((mod) => mod.CurveExplorer),
  ),
  heatmap: lazyTool(() =>
    import("@/components/tools/heatmap-tool").then((mod) => mod.HeatmapTool),
  ),
  predictor: lazyTool(() =>
    import("@/components/tools/race-predictor").then((mod) => mod.RacePredictor),
  ),
  splits: lazyTool(() =>
    import("@/components/tools/splits-calculator").then(
      (mod) => mod.SplitsCalculator,
    ),
  ),
  gear: lazyTool(() =>
    import("@/components/tools/gear-tracker").then((mod) => mod.GearTracker),
  ),
  convert: lazyTool(() =>
    import("@/components/tools/distance-converter").then(
      (mod) => mod.DistanceConverter,
    ),
  ),
  form: lazyTool(() =>
    import("@/components/tools/form-calculator").then((mod) => mod.FormCalculator),
  ),
  stamina: lazyTool(() =>
    import("@/components/tools/stamina-calculator").then(
      (mod) => mod.StaminaCalculator,
    ),
  ),
  age: lazyTool(() =>
    import("@/components/tools/age-calculator").then((mod) => mod.AgeCalculator),
  ),
  paces: lazyTool(() =>
    import("@/components/tools/training-paces").then((mod) => mod.TrainingPaces),
  ),
  gap: lazyTool(() =>
    import("@/components/tools/gap-calculator").then((mod) => mod.GapCalculator),
  ),
  track: lazyTool(() =>
    import("@/components/tools/track-calculator").then((mod) => mod.TrackCalculator),
  ),
  band: lazyTool(() =>
    import("@/components/tools/pace-band").then((mod) => mod.PaceBand),
  ),
  calories: lazyTool(() =>
    import("@/components/tools/calorie-calculator").then(
      (mod) => mod.CalorieCalculator,
    ),
  ),
};

const EDGE_BASE =
  "pointer-events-none absolute inset-y-0 z-10 w-7 from-background/80 via-background/40 to-transparent backdrop-blur-[3px] transition-opacity duration-200";

export function ToolsView({
  initialTool = "zones",
  intervalsConnected = true,
  filesOnly = false,
}: {
  initialTool?: ToolId;
  intervalsConnected?: boolean;
  filesOnly?: boolean;
}) {
  const [tool, setTool] = useState<ToolId>(initialTool);
  const [previousInitial, setPreviousInitial] = useState(initialTool);
  // Follow a new ?tool= value from site search links while the page is open.
  if (initialTool !== previousInitial) {
    setPreviousInitial(initialTool);
    setTool(initialTool);
  }
  const Panel = TOOL_PANELS[tool];
  const tablistRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  const updateEdges = useCallback(() => {
    const element = tablistRef.current;
    if (!element) return;
    const maxScroll = element.scrollWidth - element.clientWidth;
    const next = {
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
    updateEdges();
    const element = tablistRef.current;
    if (!element) return;
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", updateEdges);
      return () => window.removeEventListener("resize", updateEdges);
    }
    const observer = new ResizeObserver(updateEdges);
    observer.observe(element);
    return () => observer.disconnect();
  }, [updateEdges]);

  // Keep the active tab visible when it sits past the scroll edge.
  useEffect(() => {
    const list = tablistRef.current;
    if (!list) return;
    const active = list.querySelector<HTMLElement>(
      '[role="tab"][aria-selected="true"]',
    );
    if (!active) return;
    const listRect = list.getBoundingClientRect();
    const tabRect = active.getBoundingClientRect();
    // Leave room for the 28px edge blur so the active tab is never softened.
    const edgeInset = 32;
    if (tabRect.left < listRect.left) {
      list.scrollLeft -= listRect.left - tabRect.left + edgeInset;
    } else if (tabRect.right > listRect.right) {
      list.scrollLeft += tabRect.right - listRect.right + edgeInset;
    }
    updateEdges();
  }, [tool, updateEdges]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="relative min-w-0 flex-1">
          <div
            ref={tablistRef}
            role="tablist"
            aria-label="Training tool"
            onScroll={updateEdges}
            className="scrollbar-none flex min-w-0 gap-x-1 overflow-x-auto border-b border-outline pr-8"
          >
            {TOOL_OPTIONS.map((option) => {
              const active = option.value === tool;
              return (
                <button
                  key={option.value}
                  id={`tool-tab-${option.value}`}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-controls={`tool-panel-${option.value}`}
                  tabIndex={active ? 0 : -1}
                  onClick={() => setTool(option.value)}
                  onKeyDown={(event) => {
                    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") {
                      return;
                    }
                    event.preventDefault();
                    const index = TOOL_OPTIONS.findIndex(
                      (item) => item.value === tool,
                    );
                    const step = event.key === "ArrowRight" ? 1 : -1;
                    const next =
                      TOOL_OPTIONS[
                        (index + step + TOOL_OPTIONS.length) %
                          TOOL_OPTIONS.length
                      ];
                    if (!next) return;
                    setTool(next.value);
                    document.getElementById(`tool-tab-${next.value}`)?.focus();
                  }}
                  className={cn(
                    "relative shrink-0 whitespace-nowrap px-2.5 py-2.5 text-sm font-medium transition-colors duration-150 after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring",
                    active
                      ? "text-on-surface after:bg-primary"
                      : "text-muted after:bg-transparent hover:text-on-surface",
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
          <span
            aria-hidden="true"
            className={cn(
              EDGE_BASE,
              "scroll-edge-left left-0 bg-gradient-to-r",
              edges.left ? "opacity-100" : "opacity-0",
            )}
          />
          <span
            aria-hidden="true"
            className={cn(
              EDGE_BASE,
              "scroll-edge-right right-0 bg-gradient-to-l",
              edges.right ? "opacity-100" : "opacity-0",
            )}
          />
        </div>
        <MascotBadge
          pose="search"
          size={52}
          className="hidden shrink-0 sm:inline-grid"
        />
      </div>

      <div
        key={tool}
        id={`tool-panel-${tool}`}
        role="tabpanel"
        aria-labelledby={`tool-tab-${tool}`}
        className="row-enter"
      >
        <Panel intervalsConnected={intervalsConnected} filesOnly={filesOnly} />
      </div>
    </div>
  );
}
