import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export function EmptyStage({
  icon: Icon,
  label,
  title,
  body,
  children,
}: {
  icon: LucideIcon;
  label?: string;
  title: string;
  body: string;
  children?: ReactNode;
}) {
  return (
    <section className="reveal rounded-3xl border border-outline bg-surface p-5 shadow-lift sm:p-7">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary-container text-on-primary-container">
          <Icon aria-hidden="true" className="size-5" strokeWidth={1.8} />
        </div>
        <div className="min-w-0 max-w-xl">
          {label ? (
            <p className="text-xs font-medium text-secondary">{label}</p>
          ) : null}
          <h2 className="display-title text-xl text-on-surface sm:text-[1.4rem]">
            {title}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
          {children ? <div className="mt-4">{children}</div> : null}
        </div>
      </div>
    </section>
  );
}
