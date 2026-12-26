"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { ScrollEdgeMask } from "@/components/ui/scroll-edge-mask";
import { useScrollEdges } from "@/hooks/use-scroll-edges";
import { cn } from "@/lib/utils";

export type SegmentedOption<T extends string> = {
  value: T;
  label: string;
};

type SegmentedControlProps<T extends string> = {
  name: string;
  value: T;
  options: readonly SegmentedOption<T>[];
  onChange: (value: T) => void;
  labelledBy?: string;
  disabled?: boolean;
  /** "md" adds taller padding for touch toolbars. */
  size?: "sm" | "md";
  /** Fill the container and share the width equally between options. */
  fill?: boolean;
  className?: string;
};

const useIsomorphicLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

export function SegmentedControl<T extends string>({
  name,
  value,
  options,
  onChange,
  labelledBy,
  disabled = false,
  size = "sm",
  fill = false,
  className,
}: SegmentedControlProps<T>) {
  const trackRef = useRef<HTMLDivElement>(null);
  const labelRefs = useRef<Array<HTMLLabelElement | null>>([]);
  const pillRef = useRef<HTMLSpanElement>(null);
  const checkedIndex = options.findIndex((option) => option.value === value);
  const {
    ref: scrollerRef,
    edges,
    onScroll,
    revealActive,
  } = useScrollEdges<HTMLDivElement>(`${value}:${options.length}`);

  // Bring a newly selected option into view on narrow screens so the active
  // pill is never hidden behind the frosted edge.
  useEffect(() => {
    revealActive('[data-active="true"]');
  }, [revealActive, value, options.length]);

  // Place the pill under the active option and keep it aligned when the
  // control or its labels change size. The CSS transition slides it on change.
  useIsomorphicLayoutEffect(() => {
    const track = trackRef.current;
    const pill = pillRef.current;
    const active = checkedIndex >= 0 ? labelRefs.current[checkedIndex] : null;
    if (!track || !pill || !active) {
      if (pill) pill.style.opacity = "0";
      return;
    }

    let frame = 0;
    const place = () => {
      const trackRect = track.getBoundingClientRect();
      const activeRect = active.getBoundingClientRect();
      // A hidden control (like a desktop toolbar on a phone) has no width.
      // Wait until it is visible before placing the pill.
      if (activeRect.width <= 0) return;
      const wasPlaced = pill.dataset.ready === "true";
      pill.style.width = `${activeRect.width}px`;
      pill.style.transform = `translateX(${activeRect.left - trackRect.left}px)`;
      pill.style.opacity = "1";
      if (!wasPlaced) {
        // Turn on the slide transition after the first placement so the pill
        // does not fly in from the start of the control on mount.
        frame = window.requestAnimationFrame(() => {
          pill.dataset.ready = "true";
        });
      }
    };
    place();

    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(place);
    if (observer) {
      observer.observe(track);
      for (const label of labelRefs.current) {
        if (label) observer.observe(label);
      }
    }
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      observer?.disconnect();
    };
  }, [checkedIndex, options, size, value]);

  return (
    <div
      className={cn(
        "relative max-w-full align-middle",
        fill ? "block w-full" : "inline-block",
        disabled && "opacity-60",
        className,
      )}
    >
      <div
        ref={scrollerRef}
        role="radiogroup"
        aria-labelledby={labelledBy}
        aria-disabled={disabled || undefined}
        onScroll={onScroll}
        className={cn(
          "scrollbar-none flex max-w-full items-center overflow-x-auto rounded-full bg-surface-container p-[3px] text-muted",
          fill ? "w-full" : "inline-flex",
        )}
      >
        <div
          ref={trackRef}
          className={cn(
            "relative items-center gap-0.5",
            fill
              ? "grid w-full auto-cols-fr grid-flow-col"
              : "inline-flex w-fit",
          )}
        >
          <span
            ref={pillRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 z-0 rounded-full border border-transparent bg-[var(--seg-on)] opacity-0 shadow-sm data-[ready=true]:transition-[transform,width,opacity] data-[ready=true]:duration-200 data-[ready=true]:ease-out dark:border-input motion-reduce:transition-none"
          />
          {options.map((option, index) => {
            const checked = option.value === value;
            return (
              <label
                key={option.value}
                ref={(node) => {
                  labelRefs.current[index] = node;
                }}
                data-active={checked ? "true" : undefined}
                className={cn(
                  "relative z-10 shrink-0 cursor-pointer select-none",
                  disabled && "cursor-not-allowed",
                )}
              >
                <input
                  type="radio"
                  name={name}
                  value={option.value}
                  checked={checked}
                  onChange={() => onChange(option.value)}
                  disabled={disabled}
                  className="peer sr-only"
                />
                <span
                  className={cn(
                    "block whitespace-nowrap rounded-full border border-transparent px-3 text-center text-[0.8125rem] font-medium leading-none transition-colors duration-150 peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring/50",
                    size === "md"
                      ? "py-2.5 sm:py-2"
                      : "py-2 sm:py-1.5",
                    checked
                      ? "text-on-surface"
                      : "text-muted hover:text-on-surface",
                  )}
                >
                  {option.label}
                </span>
              </label>
            );
          })}
        </div>
      </div>
      <ScrollEdgeMask edges={edges} tone="container" radius="full" />
    </div>
  );
}
