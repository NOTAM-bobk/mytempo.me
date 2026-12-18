import type { ComplianceState } from "@/lib/planning";
import { cn } from "@/lib/utils";

const STATE_TONES: Record<ComplianceState, string> = {
  done: "bg-secondary-container text-on-secondary-container",
  partial: "bg-tertiary-container text-on-tertiary-container",
  missed: "bg-error-container text-on-error-container",
  upcoming: "border border-outline-strong bg-transparent text-muted",
};

const STATE_LABELS: Record<ComplianceState, string> = {
  done: "Done",
  partial: "Partial",
  missed: "Missed",
  upcoming: "Planned",
};

export function ComplianceBadge({
  state = "upcoming",
  percent = null,
  note = false,
  compact = false,
  className,
}: {
  state?: ComplianceState;
  percent?: number | null;
  note?: boolean;
  /** Short labels for tight month cells. */
  compact?: boolean;
  className?: string;
}) {
  if (note) {
    return (
      <span
        className={cn(
          "inline-flex shrink-0 items-center rounded-full border border-outline-strong px-2 py-0.5 text-[0.62rem] font-semibold uppercase leading-none tracking-[0.08em] text-muted",
          compact && "px-1.5 text-[0.56rem]",
          className,
        )}
      >
        Note
      </span>
    );
  }

  const label =
    compact && state === "upcoming" ? "Plan" : STATE_LABELS[state];
  const showPercent = !compact && percent !== null && state !== "upcoming";

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[0.62rem] font-semibold uppercase leading-none tracking-[0.06em]",
        compact && "px-1.5 text-[0.56rem] tracking-[0.04em]",
        STATE_TONES[state],
        className,
      )}
    >
      {label}
      {showPercent ? (
        <span className="tnum font-bold normal-case tracking-normal">
          {percent}%
        </span>
      ) : null}
    </span>
  );
}
