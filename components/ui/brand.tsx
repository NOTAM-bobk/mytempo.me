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
      <g
        fill="none"
        stroke="var(--on-brand)"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M43.5 14H26.5a9 9 0 0 0 0 18" />
        <path d="M37.5 32a9 9 0 0 1 0 18h-17" />
      </g>
    </svg>
  );
}

export function Brand({
  href = "/calendar",
  size = 32,
  compact = false,
  compactWordmarkOnMobile = false,
  className,
  onClick,
}: {
  href?: string;
  size?: number;
  compact?: boolean;
  /** Hide the wordmark below the sm breakpoint so phone headers have room. */
  compactWordmarkOnMobile?: boolean;
  className?: string;
  onClick?: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      aria-label="mytempo.me home"
      className={cn(
        "inline-flex items-center gap-2 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary",
        className,
      )}
    >
      <BrandMark size={size} />
      {compact ? null : (
        <span
          className={cn(
            "wordmark text-[1.15rem] leading-none text-on-surface sm:text-xl",
            compactWordmarkOnMobile && "hidden sm:inline",
          )}
        >
          mytempo.me
        </span>
      )}
    </Link>
  );
}
