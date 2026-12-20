import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export function PageHeading({
  title,
  children,
}: {
  title: string;
  icon?: LucideIcon;
  children?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="display-title text-[1.55rem] leading-tight text-on-surface sm:text-[1.85rem]">
          {title}
        </h1>
      </div>
      {children ? <div className="shrink-0">{children}</div> : null}
    </header>
  );
}
