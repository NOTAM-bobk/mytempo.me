"use client";

import { useState } from "react";
import { Compass, Gauge, LineChart, Timer } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { PageHeading } from "@/components/app/page-heading";
import { CurveExplorer } from "@/components/tools/curve-explorer";
import { RacePredictor } from "@/components/tools/race-predictor";
import { ZonesViewer } from "@/components/tools/zones-viewer";
import { cn } from "@/lib/utils";

const TOOL_OPTIONS = [
  {
    value: "zones",
    label: "Zones",
    description: "Heart-rate, pace, and power zones from your thresholds.",
    icon: Gauge,
  },
  {
    value: "curves",
    label: "Curves",
    description: "Best efforts over time for power and pace.",
    icon: LineChart,
  },
  {
    value: "predictor",
    label: "Predictor",
    description: "Race times based on a recent hard effort.",
    icon: Timer,
  },
] as const;

type ToolId = (typeof TOOL_OPTIONS)[number]["value"];

export function ToolsView() {
  const [tool, setTool] = useState<ToolId>("zones");

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeading
        title="Tools"
        description="Training answers without a spreadsheet."
        icon={Compass}
      />

      <div
        role="group"
        aria-label="Training tool"
        className="grid gap-2.5 sm:grid-cols-3"
      >
        {TOOL_OPTIONS.map((option) => {
          const active = option.value === tool;
          const Icon = option.icon;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              onClick={() => setTool(option.value)}
              className={cn(
                "group relative flex items-start gap-3 rounded-2xl border p-4 text-left transition-[background-color,border-color,box-shadow,transform] duration-200 active:translate-y-px",
                active
                  ? "border-[color-mix(in_oklab,var(--primary)_45%,var(--outline))] bg-surface shadow-lift"
                  : "border-outline bg-surface/50 hover:border-outline-strong hover:bg-surface",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "grid size-10 shrink-0 place-items-center rounded-xl transition-colors duration-200",
                  active
                    ? "bg-primary text-on-primary"
                    : "bg-surface-muted text-muted group-hover:text-on-surface",
                )}
              >
                <Icon className="size-[18px]" strokeWidth={1.8} />
              </span>
              <span className="min-w-0">
                <span className="flex items-center gap-2 text-sm font-semibold text-on-surface">
                  {option.label}
                  {active ? (
                    <span
                      aria-hidden="true"
                      className="size-1.5 rounded-full bg-primary"
                    />
                  ) : null}
                </span>
                <span className="mt-1 block text-xs leading-relaxed text-muted">
                  {option.description}
                </span>
              </span>
              {active ? (
                <motion.span
                  aria-hidden="true"
                  layoutId="tool-card-ring"
                  className="pointer-events-none absolute inset-0 rounded-2xl ring-2 ring-primary/25"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                />
              ) : null}
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={tool}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        >
          {tool === "zones" ? (
            <ZonesViewer />
          ) : tool === "curves" ? (
            <CurveExplorer />
          ) : (
            <RacePredictor />
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
