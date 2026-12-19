"use client";

import { useState } from "react";
import { PageHeading } from "@/components/app/page-heading";
import { CurveExplorer } from "@/components/tools/curve-explorer";
import { RacePredictor } from "@/components/tools/race-predictor";
import { ZonesViewer } from "@/components/tools/zones-viewer";
import { cn } from "@/lib/utils";

const TOOL_OPTIONS = [
  { value: "zones", label: "Zones" },
  { value: "curves", label: "Curves" },
  { value: "predictor", label: "Predictor" },
] as const;

export type ToolId = (typeof TOOL_OPTIONS)[number]["value"];

export function ToolsView({
  initialTool = "zones",
}: {
  initialTool?: ToolId;
}) {
  const [tool, setTool] = useState<ToolId>(initialTool);

  return (
    <div className="space-y-6">
      <PageHeading
        title="Tools"
        description="Zones, best efforts, and race times."
      />

      <div
        role="tablist"
        aria-label="Training tool"
        className="flex gap-1 overflow-x-auto border-b border-outline"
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
                "-mb-px whitespace-nowrap border-b-2 px-3.5 py-2.5 text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                active
                  ? "border-primary text-on-surface"
                  : "border-transparent text-muted hover:text-on-surface",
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
        {tool === "zones" ? (
          <ZonesViewer />
        ) : tool === "curves" ? (
          <CurveExplorer />
        ) : (
          <RacePredictor />
        )}
      </div>
    </div>
  );
}
