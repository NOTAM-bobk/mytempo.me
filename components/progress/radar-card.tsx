"use client";

import { Share2 } from "lucide-react";
import { RadarChart } from "@/components/progress/radar-chart";
import { Button } from "@/components/ui/button";
import type { RadarAxis } from "@/lib/progress/types";

export function RadarCard({
  axes,
  onShare,
}: {
  axes: readonly RadarAxis[];
  onShare: () => void;
}) {
  return (
    <section
      aria-labelledby="radar-heading"
      className="flex flex-col rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2
            id="radar-heading"
            className="display-title text-[1.3rem] text-on-surface"
          >
            Athlete profile
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Five axes scored 0–100, with the change over the last 30 days.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={onShare}>
          <Share2 aria-hidden="true" className="size-3.5" strokeWidth={1.8} />
          Share card
        </Button>
      </div>
      <div className="mt-4 flex-1">
        <RadarChart axes={axes} />
      </div>
    </section>
  );
}
