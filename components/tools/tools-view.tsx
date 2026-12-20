"use client";

import { useState } from "react";
import { AgeCalculator } from "@/components/tools/age-calculator";
import { CurveExplorer } from "@/components/tools/curve-explorer";
import { DistanceConverter } from "@/components/tools/distance-converter";
import { FormCalculator } from "@/components/tools/form-calculator";
import { InstagramPost } from "@/components/tools/instagram-post";
import { RacePredictor } from "@/components/tools/race-predictor";
import { ShoeTracker } from "@/components/tools/shoe-tracker";
import { SplitsCalculator } from "@/components/tools/splits-calculator";
import { StaminaCalculator } from "@/components/tools/stamina-calculator";
import { ZonesViewer } from "@/components/tools/zones-viewer";
import { MascotBadge } from "@/components/ui/mascot";
import { cn } from "@/lib/utils";

const TOOL_OPTIONS = [
  { value: "zones", label: "Zones" },
  { value: "insta", label: "Insta" },
  { value: "curves", label: "Curves" },
  { value: "predictor", label: "Predictor" },
  { value: "splits", label: "Splits" },
  { value: "shoes", label: "Shoes" },
  { value: "convert", label: "Convert" },
  { value: "form", label: "Form" },
  { value: "stamina", label: "Stamina" },
  { value: "age", label: "Age" },
] as const;

export type ToolId = (typeof TOOL_OPTIONS)[number]["value"];

const TOOL_PANELS: Record<ToolId, () => React.JSX.Element> = {
  zones: ZonesViewer,
  insta: InstagramPost,
  curves: CurveExplorer,
  predictor: RacePredictor,
  splits: SplitsCalculator,
  shoes: ShoeTracker,
  convert: DistanceConverter,
  form: FormCalculator,
  stamina: StaminaCalculator,
  age: AgeCalculator,
};

export function ToolsView({
  initialTool = "zones",
}: {
  initialTool?: ToolId;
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
      <header className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="display-title text-[1.55rem] leading-tight text-on-surface sm:text-[1.85rem]">
            Tools
          </h1>
          <p className="mt-1 max-w-xl text-sm leading-relaxed text-muted">
            Calculators and charts for zones, pace, power, and race times.
          </p>
        </div>
        <MascotBadge pose="search" size={52} className="hidden sm:inline-grid" />
      </header>

      <div
        role="tablist"
        aria-label="Training tool"
        className="scrollbar-none flex gap-1 overflow-x-auto overflow-y-hidden border-b border-outline"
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
                "relative whitespace-nowrap px-3.5 py-2.5 text-sm font-medium transition-colors duration-150 after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-primary",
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

      <div
        key={tool}
        id={`tool-panel-${tool}`}
        role="tabpanel"
        aria-labelledby={`tool-tab-${tool}`}
        className="row-enter"
      >
        <Panel />
      </div>
    </div>
  );
}
