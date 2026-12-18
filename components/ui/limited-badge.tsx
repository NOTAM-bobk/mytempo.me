import { Lock } from "lucide-react";
import { cn } from "@/lib/utils";

/** Marks a Strava-sourced stub that intervals.icu cannot share details for. */
export function LimitedBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full border border-outline-strong bg-surface-container px-2 py-0.5 text-[0.65rem] font-semibold leading-none text-muted",
        className,
      )}
    >
      <Lock aria-hidden="true" className="size-2.5" strokeWidth={2.2} />
      Limited data
    </span>
  );
}
