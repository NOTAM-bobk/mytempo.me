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
    // The mark is a fixed local image, so the plain image element keeps it
    // crisp at every size without an image optimizer round trip.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/icons/brand-mark.png"
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={cn("shrink-0 select-none rounded-[28%]", className)}
    />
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
