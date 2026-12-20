import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Mascot } from "@/components/ui/mascot";
import type { MascotPose } from "@/lib/mascot";

/** Compact empty state used inside a fitness or wellness section. */
export function EmptyPanel({
  icon: Icon,
  title,
  body,
  pose = "rest",
  children,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
  pose?: MascotPose;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-outline bg-surface-muted/50 px-5 py-6">
      <div className="flex items-start gap-3">
        <span className="relative mt-0.5 inline-grid size-11 shrink-0 place-items-center">
          <Mascot pose={pose} size={44} className="rounded-xl" />
          <span className="absolute -bottom-1 -right-1 grid size-5 place-items-center rounded-full bg-surface text-muted ring-2 ring-surface-muted">
            <Icon aria-hidden="true" className="size-2.5" strokeWidth={2} />
          </span>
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
