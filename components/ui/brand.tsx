import Link from "next/link";
import { cn } from "@/lib/utils";

export function BrandMark({
  size = 36,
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
      <rect width="64" height="64" rx="18" fill="var(--lane-papaya)" />
      <rect x="15" y="33" width="8" height="16" rx="3" fill="#3B1200" />
      <rect x="28" y="23" width="8" height="26" rx="3" fill="#3B1200" />
      <rect x="41" y="14" width="8" height="35" rx="3" fill="#3B1200" />
    </svg>
  );
}

export function Brand({
  href = "/calendar",
  size = 34,
  className,
}: {
  href?: string;
  size?: number;
  className?: string;
}) {
  return (
    <Link
      href={href}
      aria-label="Splitline calendar"
      className={cn(
        "inline-flex items-center gap-2.5 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--primary)]",
        className,
      )}
    >
      <BrandMark size={size} />
      <span className="wordmark text-[1.42rem] leading-none text-on-surface">
        splitline
      </span>
    </Link>
  );
}
