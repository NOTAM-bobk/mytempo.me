import { cn } from "@/lib/utils";

/**
 * Real screenshots captured from the zone2.fyi demo athlete. Every capture
 * lives in /public/screenshots. Warm graphite chrome frames the app so the
 * screens read as product plates on ivory paper and on dark bands.
 */
export type Shot = {
  src: string;
  alt: string;
  width: number;
  height: number;
};

const DOTS = [0, 1, 2] as const;

/** Desktop app capture inside a quiet window frame. */
export function AppWindow({
  shot,
  label,
  priority = false,
  className,
}: {
  shot: Shot;
  label: string;
  /** Set on the first screen in view so it loads before the rest. */
  priority?: boolean;
  className?: string;
}) {
  return (
    <figure className={cn("lp-window", className)}>
      <div className="lp-window-bar" aria-hidden="true">
        <span className="lp-window-dots">
          {DOTS.map((dot) => (
            <span key={dot} />
          ))}
        </span>
        <span className="lp-window-label">{label}</span>
      </div>
      {/* Local capture: a plain image keeps the page light and cacheable. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={shot.src}
        alt={shot.alt}
        width={shot.width}
        height={shot.height}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : undefined}
        decoding="async"
        draggable={false}
      />
    </figure>
  );
}

/** Phone capture inside a simple dark bezel. */
export function PhoneShot({
  shot,
  priority = false,
  className,
}: {
  shot: Shot;
  priority?: boolean;
  className?: string;
}) {
  return (
    <figure className={cn("lp-phone", className)}>
      {/* Local capture: a plain image keeps the page light and cacheable. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={shot.src}
        alt={shot.alt}
        width={shot.width}
        height={shot.height}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        draggable={false}
      />
    </figure>
  );
}
