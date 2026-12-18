import type { ReactNode } from "react";
import { CircleAlert, Info, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

type AlertTone = "error" | "info" | "success";

const toneStyles: Record<AlertTone, string> = {
  error:
    "border-[color-mix(in_oklab,var(--error)_35%,transparent)] bg-error-container text-on-error-container",
  info: "border-outline bg-surface-container text-on-surface",
  success:
    "border-[color-mix(in_oklab,var(--secondary)_35%,transparent)] bg-secondary-container text-on-secondary-container",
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
  const Icon = tone === "error" ? CircleAlert : tone === "success" ? ShieldCheck : Info;

  return (
    <div
      role={role === "note" ? undefined : role}
      className={cn(
        "flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm leading-relaxed",
        toneStyles[tone],
        className,
      )}
    >
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
