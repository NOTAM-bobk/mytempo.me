import Link from "next/link";
import { cn } from "@/lib/utils";

export function BrandMark({
  size = 32,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      aria-hidden="true"
      className={cn("shrink-0", className)}
    >
      <rect width="64" height="64" rx="15" fill="var(--brand)" />
      <rect x="15" y="35" width="8" height="14" rx="2.5" fill="var(--on-brand)" />
      <rect x="28" y="25" width="8" height="24" rx="2.5" fill="var(--on-brand)" />
      <rect x="41" y="15" width="8" height="34" rx="2.5" fill="var(--on-brand)" />
    </svg>
  );
}

export function Brand({
  href = "/calendar",
  size = 32,
  compact = false,
  className,
  onClick,
}: {
  href?: string;
  size?: number;
  compact?: boolean;
  className?: string;
  onClick?: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      aria-label="Splitline calendar"
      className={cn(
        "inline-flex items-center gap-2 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary",
        className,
      )}
    >
      <BrandMark size={size} />
      {compact ? null : (
        <span className="wordmark text-xl leading-none text-on-surface">
          splitline
        </span>
      )}
    </Link>
  );
}
