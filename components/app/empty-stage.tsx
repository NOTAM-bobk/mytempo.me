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
    <section className="rounded-2xl border border-outline bg-surface p-5 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface-muted text-muted">
          <Icon aria-hidden="true" className="size-[18px]" strokeWidth={1.75} />
        </div>
        <div className="min-w-0 max-w-xl">
          {label ? (
            <p className="text-xs font-medium text-faint">{label}</p>
          ) : null}
          <h2 className="text-lg font-semibold leading-snug text-on-surface">
            {title}
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">{body}</p>
          {children ? <div className="mt-4">{children}</div> : null}
        </div>
      </div>
    </section>
  );
}
