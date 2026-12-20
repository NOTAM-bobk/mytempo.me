import { mascotPoseMeta, type MascotPose } from "@/lib/mascot";
import { cn } from "@/lib/utils";

/**
 * The golden hare from the mytempo.me app icon. Pick a `pose` so the hare
 * acts out the page or state. Decorative by default; pass `alt` only when the
 * image is the main content of a section.
 *
 * Pass `bare` to use the transparent cutout, so the hare sits directly on the
 * page with no tile or frame behind it.
 */
export function Mascot({
  size = 72,
  pose = "rest",
  bare = false,
  className,
  alt,
}: {
  size?: number;
  pose?: MascotPose;
  bare?: boolean;
  className?: string;
  alt?: string;
}) {
  const meta = mascotPoseMeta(pose);
  return (
    // Poses are fixed local images, so plain image elements stay crisp at
    // every size without an image optimizer round trip.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={bare ? meta.cutoutSrc : meta.src}
      width={size}
      height={size}
      alt={alt ?? ""}
      aria-hidden={alt ? undefined : "true"}
      draggable={false}
      data-pose={pose}
      data-bare={bare ? "true" : undefined}
      className={cn(
        "shrink-0 select-none",
        bare ? "object-contain" : "rounded-[28%] object-cover",
        className,
      )}
    />
  );
}

/**
 * Mascot for welcome, empty, and error screens. It sits straight on the page
 * with no card or halo behind it. Decorative only.
 */
export function MascotBadge({
  size = 72,
  pose = "rest",
  className,
}: {
  size?: number;
  pose?: MascotPose;
  className?: string;
}) {
  return <Mascot bare size={size} pose={pose} className={className} />;
}
