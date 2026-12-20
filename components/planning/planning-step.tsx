import type { ReactNode } from "react";

/**
 * Numbered step used inside the planning builders. Steps are a real sequence:
 * fill in one part, then the next, then build.
 */
export function PlanningStep({
  step,
  title,
  description,
  className,
  children,
}: {
  step: number;
  title: string;
  description?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={className}>
      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
        <span
          aria-hidden="true"
          className="tnum inline-grid size-6 shrink-0 translate-y-0.5 place-items-center rounded-full bg-primary-container text-[0.7rem] font-semibold text-on-primary-container"
        >
          {step}
        </span>
        <h3 className="text-sm font-semibold text-on-surface">{title}</h3>
        {description ? (
          <p className="text-xs text-muted">{description}</p>
        ) : null}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}
