import type { ReactNode } from "react";

export function PageHeading({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="display-title text-[clamp(2.05rem,7vw,2.8rem)] text-on-surface">
          {title}
        </h1>
        {description ? (
          <p className="mt-2 max-w-2xl text-[0.98rem] leading-relaxed text-muted">
            {description}
          </p>
        ) : null}
      </div>
      {children ? <div className="shrink-0">{children}</div> : null}
    </header>
  );
}
