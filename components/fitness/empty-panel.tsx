import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

/** Compact empty state used inside a fitness or wellness section. */
export function EmptyPanel({
  icon: Icon,
  title,
  body,
  children,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-outline bg-surface-muted/50 px-5 py-6">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-[color:var(--edge)] bg-[var(--lane-citron)] text-on-lane shadow-sticker-sm">
          <Icon aria-hidden="true" className="size-4" />
        </span>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-on-surface">{title}</h3>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
            {body}
          </p>
          {children ? <div className="mt-4">{children}</div> : null}
        </div>
      </div>
    </div>
  );
}
