import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Lane colours used for top stripes and tiny dots on the printed cards. */
export const LANE_ACCENT = {
  papaya: "bg-[var(--lane-papaya)]",
  aqua: "bg-[var(--lane-aqua)]",
  citron: "bg-[var(--lane-citron)]",
  blue: "bg-[var(--sport-swim)]",
  violet: "bg-[var(--sport-walk)]",
} as const;

export type LaneAccent = keyof typeof LANE_ACCENT;

/** Printed card: ink edge, hard offset shadow, and a slight lift on hover. */
export function ZineCard({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("sticker relative overflow-hidden rounded-2xl bg-surface", className)}>
      {children}
    </div>
  );
}

/** Race-bib micro label, optionally with a lane dot. */
export function BibTag({
  children,
  accent,
  className,
}: {
  children: ReactNode;
  accent?: LaneAccent;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "bib inline-flex items-center gap-1.5 rounded-md border border-[color:var(--edge)] px-1.5 py-1 text-muted",
        className,
      )}
    >
      {accent ? (
        <span
          aria-hidden="true"
          className={cn("size-1.5 rounded-full", LANE_ACCENT[accent])}
        />
      ) : null}
      {children}
    </span>
  );
}

/** One sticker-sheet stat: lane stripe, bib label, big figure, tiny hint. */
export function StickerStat({
  label,
  value,
  hint,
  accent = "papaya",
  status,
  className,
}: {
  label: string;
  value: string;
  hint?: string;
  accent?: LaneAccent;
  status?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "sticker relative min-w-0 overflow-hidden rounded-2xl bg-surface p-3.5 sm:p-4",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn("absolute inset-x-0 top-0 h-1.5", LANE_ACCENT[accent])}
      />
      <div className="flex items-start justify-between gap-2 pt-1">
        <p className="bib text-muted">{label}</p>
        {status ? (
          <span className="shrink-0 -rotate-2 rounded-md border border-[color:var(--edge)] bg-surface-muted px-1.5 py-1 text-[0.6rem] font-bold uppercase leading-none tracking-[0.08em] text-on-surface">
            {status}
          </span>
        ) : null}
      </div>
      <p className="display-number mt-2 text-[1.5rem] leading-none text-on-surface sm:text-[1.65rem]">
        {value}
      </p>
      {hint ? (
        <p className="mt-1.5 text-[0.7rem] leading-snug text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

/** Section header with a bib kicker, a big title, and an optional action. */
export function ZineSection({
  kicker,
  title,
  action,
  children,
  className,
}: {
  kicker?: string;
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("space-y-3", className)}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-0">
          {kicker ? <p className="bib text-muted">{kicker}</p> : null}
          <h2 className="display-title mt-1 text-[1.15rem] text-on-surface">
            {title}
          </h2>
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      {children}
    </section>
  );
}

/** Small lane-tape rule used under page titles. */
export function LaneTape({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("lane-tape block h-1.5 w-14 rounded-full", className)}
    />
  );
}
