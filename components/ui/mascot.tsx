import { mascotPoseMeta, type MascotPose } from "@/lib/mascot";
import { cn } from "@/lib/utils";

/**
 * The golden hare from the mytempo.me app icon. Pick a `pose` so the hare
 * acts out the page or state. Decorative by default; pass `alt` only when the
 * image is the main content of a section.
 */
export function Mascot({
  size = 72,
  pose = "rest",
  className,
  alt,
}: {
  size?: number;
  pose?: MascotPose;
  className?: string;
  alt?: string;
}) {
  const meta = mascotPoseMeta(pose);
  return (
    // Poses are fixed local images, so plain image elements stay crisp at
    // every size without an image optimizer round trip.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={meta.src}
      width={size}
      height={size}
      alt={alt ?? ""}
      aria-hidden={alt ? undefined : "true"}
      draggable={false}
      data-pose={pose}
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
  pose = "rest",
  className,
}: {
  size?: number;
  pose?: MascotPose;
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
        pose={pose}
        className="relative rounded-[28%] shadow-panel ring-1 ring-outline"
      />
    </span>
  );
}
