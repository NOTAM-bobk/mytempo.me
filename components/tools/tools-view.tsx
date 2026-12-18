"use client";

import { useState } from "react";
import { PageHeading } from "@/components/app/page-heading";
import { CurveExplorer } from "@/components/tools/curve-explorer";
import { RacePredictor } from "@/components/tools/race-predictor";
import { ZonesViewer } from "@/components/tools/zones-viewer";
import { SegmentedControl } from "@/components/ui/segmented-control";

const TOOL_OPTIONS = [
  { value: "zones", label: "Zones" },
  { value: "curves", label: "Curves" },
  { value: "predictor", label: "Predictor" },
] as const;

type ToolId = (typeof TOOL_OPTIONS)[number]["value"];

export function ToolsView() {
  const [tool, setTool] = useState<ToolId>("zones");

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeading
        title="Tools"
        description="Training answers without a spreadsheet."
      >
        <div className="flex items-center gap-2">
          <span id="tools-tool-label" className="sr-only">
            Training tool
          </span>
          <SegmentedControl
            name="tools-tool"
            value={tool}
            options={TOOL_OPTIONS}
            onChange={setTool}
            labelledBy="tools-tool-label"
          />
        </div>
      </PageHeading>

      {tool === "zones" ? (
        <ZonesViewer />
      ) : tool === "curves" ? (
        <CurveExplorer />
      ) : (
        <RacePredictor />
      )}
    </div>
  );
}
