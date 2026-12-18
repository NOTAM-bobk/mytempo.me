import { UserRound } from "lucide-react";
import { cn, getInitials } from "@/lib/utils";

const sizeClasses = {
  sm: "size-8 text-[0.7rem]",
  md: "size-10 text-xs",
  lg: "size-14 text-base",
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
        "grid shrink-0 place-items-center rounded-full bg-secondary-container font-semibold tracking-wide text-on-secondary-container",
        sizeClasses[size],
        className,
      )}
    >
      {name ? (
        getInitials(name)
      ) : (
        <UserRound className="size-[45%]" strokeWidth={2} />
      )}
    </span>
  );
}
