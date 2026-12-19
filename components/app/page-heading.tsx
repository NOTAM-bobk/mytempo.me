import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export function PageHeading({
  title,
  description,
  icon: Icon,
  children,
}: {
  title: string;
  description?: string;
  icon?: LucideIcon;
  children?: ReactNode;
}) {
  return (
    <header className="reveal flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex items-start gap-3.5">
        {Icon ? (
          <span className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-xl border border-outline bg-surface text-secondary shadow-panel">
            <Icon aria-hidden="true" className="size-[18px]" strokeWidth={1.8} />
          </span>
        ) : null}
        <div className="min-w-0">
          <h1 className="display-title text-[1.75rem] leading-tight text-on-surface sm:text-[2.15rem]">
            {title}
          </h1>
          {description ? (
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted sm:text-[0.95rem]">
              {description}
            </p>
          ) : null}
        </div>
      </div>
      {children ? <div className="shrink-0">{children}</div> : null}
    </header>
  );
}
