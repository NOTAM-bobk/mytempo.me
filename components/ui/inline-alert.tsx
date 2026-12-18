import type { ReactNode } from "react";
import { CircleAlert, Info, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

type AlertTone = "error" | "info" | "success";

const toneStyles: Record<AlertTone, string> = {
  error:
    "border-[color-mix(in_oklab,var(--error)_30%,transparent)] bg-error-surface text-on-error-surface",
  info: "border-outline bg-surface-muted text-on-surface",
  success:
    "border-[color-mix(in_oklab,var(--data)_30%,transparent)] bg-data-soft text-on-surface",
};

export function InlineAlert({
  tone = "error",
  children,
  className,
  role = tone === "error" ? "alert" : "status",
}: {
  tone?: AlertTone;
  children: ReactNode;
  className?: string;
  role?: "alert" | "status" | "note";
}) {
  const Icon =
    tone === "error" ? CircleAlert : tone === "success" ? ShieldCheck : Info;

  return (
    <div
      role={role === "note" ? undefined : role}
      className={cn(
        "flex items-start gap-2.5 rounded-[10px] border px-3.5 py-3 text-sm leading-relaxed",
        toneStyles[tone],
        className,
      )}
    >
      <Icon
        aria-hidden="true"
        className="mt-0.5 size-4 shrink-0"
        strokeWidth={1.75}
      />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
