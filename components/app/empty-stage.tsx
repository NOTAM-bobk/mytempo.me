import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export function EmptyStage({
  label,
  title,
  body,
  children,
}: {
  icon?: LucideIcon;
  label?: string;
  title: string;
  body?: string;
  children?: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-dashed border-outline-strong bg-surface p-5 sm:p-7">
      <div className="min-w-0 max-w-xl">
        {label ? <p className="text-xs font-medium text-secondary">{label}</p> : null}
        <h2 className="display-title text-xl text-on-surface sm:text-[1.4rem]">
          {title}
        </h2>
        {body ? (
          <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
        ) : null}
        {children ? <div className="mt-4">{children}</div> : null}
      </div>
    </section>
  );
}
