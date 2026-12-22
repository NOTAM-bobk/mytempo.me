"use client";

import { useState } from "react";
import { AgeCalculator } from "@/components/tools/age-calculator";
import { CalorieCalculator } from "@/components/tools/calorie-calculator";
import { CurveExplorer } from "@/components/tools/curve-explorer";
import { DistanceConverter } from "@/components/tools/distance-converter";
import { FormCalculator } from "@/components/tools/form-calculator";
import { GapCalculator } from "@/components/tools/gap-calculator";
import { HeatmapTool } from "@/components/tools/heatmap-tool";
import { InstagramPost } from "@/components/tools/instagram-post";
import { PaceBand } from "@/components/tools/pace-band";
import { RacePredictor } from "@/components/tools/race-predictor";
import { GearTracker } from "@/components/tools/gear-tracker";
import { SplitsCalculator } from "@/components/tools/splits-calculator";
import { StaminaCalculator } from "@/components/tools/stamina-calculator";
import { TrackCalculator } from "@/components/tools/track-calculator";
import { TrainingPaces } from "@/components/tools/training-paces";
import { ZonesViewer } from "@/components/tools/zones-viewer";
import { MascotBadge } from "@/components/ui/mascot";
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

type ToolPanelProps = { intervalsConnected: boolean };

const TOOL_PANELS: Record<ToolId, (props: ToolPanelProps) => React.JSX.Element> = {
  zones: ZonesViewer,
  insta: InstagramPost,
  curves: CurveExplorer,
  heatmap: HeatmapTool,
  predictor: RacePredictor,
  splits: SplitsCalculator,
  gear: GearTracker,
  convert: DistanceConverter,
  form: FormCalculator,
  stamina: StaminaCalculator,
  age: AgeCalculator,
  paces: TrainingPaces,
  gap: GapCalculator,
  track: TrackCalculator,
  band: PaceBand,
  calories: CalorieCalculator,
};

export function ToolsView({
  initialTool = "zones",
  intervalsConnected = true,
}: {
  initialTool?: ToolId;
  intervalsConnected?: boolean;
}) {
  const [tool, setTool] = useState<ToolId>(initialTool);
  const [previousInitial, setPreviousInitial] = useState(initialTool);
  // Follow a new ?tool= value from site search links while the page is open.
  if (initialTool !== previousInitial) {
    setPreviousInitial(initialTool);
    setTool(initialTool);
  }
  const Panel = TOOL_PANELS[tool];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Training tool"
          className="scrollbar-none flex min-w-0 flex-1 gap-x-1 overflow-x-auto border-b border-outline"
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
                      (index + step + TOOL_OPTIONS.length) % TOOL_OPTIONS.length
                    ];
                  if (!next) return;
                  setTool(next.value);
                  document.getElementById(`tool-tab-${next.value}`)?.focus();
                }}
                className={cn(
                  "relative shrink-0 whitespace-nowrap px-2.5 py-2.5 text-sm font-medium transition-colors duration-150 after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-primary",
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
        <Panel intervalsConnected={intervalsConnected} />
      </div>
    </div>
  );
}
