import { cn } from "@/lib/utils";

/**
 * Voice transcriber mark: five up and down lines with the tall line in the
 * middle. While `active` is true the lines bounce like a live voice meter.
 * The motion stops when the user prefers reduced motion.
 */
export function VoiceWaveIcon({
  active = false,
  className,
}: {
  active?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      data-active={active ? "true" : undefined}
      className={cn("voice-wave", active && "is-active", className)}
    >
      {[0, 1, 2, 3, 4].map((bar) => (
        <span key={bar} className="voice-wave-bar" />
      ))}
    </span>
  );
}
