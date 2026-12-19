import { Lock } from "lucide-react";
import { cn } from "@/lib/utils";

/** Marks a Strava-sourced stub that intervals.icu cannot share details for. */
export function LimitedBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-md border border-outline bg-surface-muted px-1.5 py-0.5 text-[0.68rem] font-medium leading-none text-muted",
        className,
      )}
    >
      <Lock aria-hidden="true" className="size-2.5" strokeWidth={2} />
      Limited data
    </span>
  );
}
