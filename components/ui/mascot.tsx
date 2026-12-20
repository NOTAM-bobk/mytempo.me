import { cn } from "@/lib/utils";

/**
 * The golden hare from the mytempo.me app icon. Decorative by default;
 * pass `alt` only when the image is the main content of a section.
 */
export function Mascot({
  size = 72,
  className,
  alt,
}: {
  size?: number;
  className?: string;
  alt?: string;
}) {
  return (
    // The mark is a fixed local image, so a plain image element stays crisp
    // at every size without an image optimizer round trip.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/icons/brand-mark.png"
      width={size}
      height={size}
      alt={alt ?? ""}
      aria-hidden={alt ? undefined : "true"}
      draggable={false}
      className={cn(
        "shrink-0 select-none rounded-[28%] object-cover",
        className,
      )}
    />
  );
}

/** Mascot in a soft halo frame for welcome, empty, and error screens. */
export function MascotBadge({
  size = 72,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn("relative inline-grid shrink-0 place-items-center", className)}
      style={{ width: size, height: size }}
    >
      <span className="absolute inset-0 rounded-[32%] bg-[radial-gradient(circle_at_30%_20%,color-mix(in_oklab,var(--primary)_28%,transparent),transparent_70%)] blur-md" />
      <Mascot
        size={size}
        className="relative rounded-[28%] shadow-panel ring-1 ring-outline"
      />
    </span>
  );
}
