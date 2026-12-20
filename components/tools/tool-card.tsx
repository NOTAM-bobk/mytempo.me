import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

/** Shared card frame for calculator tools: icon, title, description, body. */
export function ToolCard({
  icon: Icon,
  headingId,
  title,
  description,
  children,
}: {
  icon: LucideIcon;
  headingId: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={headingId}
      className="rounded-xl border border-outline bg-surface p-4 shadow-panel sm:p-6"
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-container text-on-primary-container"
        >
          <Icon className="size-5" strokeWidth={1.75} />
        </span>
        <div className="min-w-0">
          <h2
            id={headingId}
            className="display-title text-[1.35rem] text-on-surface"
          >
            {title}
          </h2>
          <p className="mt-0.5 text-sm text-muted">{description}</p>
        </div>
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}
