import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function EmptyStage({
  icon: Icon,
  title,
  body,
  badge,
  children,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
  badge?: string;
  children?: ReactNode;
}) {
  return (
    <section className="relative overflow-hidden rounded-[2rem] border border-outline bg-surface p-6 sm:p-8">
      <div className="relative z-10 flex flex-col gap-5 sm:flex-row sm:items-start sm:gap-6">
        <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary-container text-on-primary-container">
          <Icon aria-hidden="true" className="size-5" strokeWidth={2} />
        </div>
        <div className="min-w-0 max-w-2xl sm:pr-16">
          {badge ? (
            <span className="inline-flex rounded-full bg-surface-container px-3 py-1 text-xs font-semibold text-muted">
              {badge}
            </span>
          ) : null}
          <h2
            className={cn(
              "display-title text-[1.55rem] text-on-surface",
              badge && "mt-3",
            )}
          >
            {title}
          </h2>
          <p className="mt-2 text-[0.95rem] leading-relaxed text-muted">
            {body}
          </p>
          {children ? <div className="mt-5">{children}</div> : null}
        </div>
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-5 right-6 hidden items-end gap-2 opacity-80 sm:flex"
      >
        <span className="h-9 w-3 rounded-full bg-lane-aqua/70" />
        <span className="h-14 w-3 rounded-full bg-lane-papaya/70" />
        <span className="h-20 w-3 rounded-full bg-lane-citron/80" />
        <span className="h-11 w-3 rounded-full bg-lane-aqua/40" />
      </div>
    </section>
  );
}
