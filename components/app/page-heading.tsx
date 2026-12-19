import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export function PageHeading({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  icon?: LucideIcon;
  children?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <span
          aria-hidden="true"
          className="lane-tape mb-3 block h-1.5 w-12 rounded-full"
        />
        <h1 className="display-title text-[1.7rem] leading-tight text-on-surface sm:text-[2.05rem]">
          {title}
        </h1>
        {description ? (
          <p className="mt-1.5 max-w-2xl text-[0.85rem] leading-relaxed text-muted">
            {description}
          </p>
        ) : null}
      </div>
      {children ? <div className="shrink-0">{children}</div> : null}
    </header>
  );
}
