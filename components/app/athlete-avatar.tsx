import { UserRound } from "lucide-react";
import { cn, getInitials } from "@/lib/utils";

const sizeClasses = {
  sm: "size-8 text-[11px]",
  md: "size-9 text-xs",
  lg: "size-12 text-sm",
} as const;

export function AthleteAvatar({
  name,
  size = "md",
  className,
}: {
  name?: string | null;
  size?: keyof typeof sizeClasses;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid shrink-0 place-items-center rounded-full bg-surface-container font-medium text-on-surface ring-1 ring-outline",
        sizeClasses[size],
        className,
      )}
    >
      {name ? (
        getInitials(name)
      ) : (
        <UserRound className="size-[45%]" strokeWidth={1.75} />
      )}
    </span>
  );
}
