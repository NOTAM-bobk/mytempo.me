"use client";

import { useState } from "react";
import { Pause, Play } from "lucide-react";
import RotatingText from "@/components/reactbits/rotating-text";

const AUDIENCES = ["runners", "riders", "triathletes", "swimmers"];

/**
 * Rotating audience word in a fixed-width pill, with pause controls.
 * Auto-rotation pauses on hover, while the control has focus, or when the
 * visitor presses Pause. Reduced-motion visitors see a still pill (the
 * RotatingText component stops its timer and the pause button is hidden).
 */
export function AudiencePill() {
  const [paused, setPaused] = useState(false);
  const [focusWithin, setFocusWithin] = useState(false);
  const stopped = paused || focusWithin;

  return (
    <span
      className="inline-flex items-center gap-1"
      onFocusCapture={() => setFocusWithin(true)}
      onBlurCapture={() => setFocusWithin(false)}
    >
      <span className="inline-flex h-8 min-w-[7.25rem] items-center justify-center overflow-hidden rounded-xl bg-secondary-container px-3 text-[0.95rem] font-semibold leading-none text-on-secondary-container">
        <RotatingText
          texts={AUDIENCES}
          splitBy="characters"
          staggerDuration={0.018}
          rotationInterval={2400}
          effect="slide"
          direction="up"
          mainClassName="justify-center"
          loop
          auto={!stopped}
          pauseOnHover
        />
      </span>
      <button
        type="button"
        onClick={() => setPaused((value) => !value)}
        aria-pressed={paused}
        aria-label={
          paused
            ? "Resume rotating athlete types"
            : "Pause rotating athlete types"
        }
        title={paused ? "Resume" : "Pause"}
        className="grid size-7 shrink-0 place-items-center rounded-lg text-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface motion-reduce:hidden"
      >
        {paused ? (
          <Play aria-hidden="true" className="size-3.5" strokeWidth={1.9} />
        ) : (
          <Pause aria-hidden="true" className="size-3.5" strokeWidth={1.9} />
        )}
      </button>
    </span>
  );
}
