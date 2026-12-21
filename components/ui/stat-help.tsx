"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

type PopoverPosition = { left: number; top: number; above: boolean };

const POPOVER_WIDTH = 256;
const VIEWPORT_MARGIN = 8;
const POPOVER_GAP = 8;
const POPOVER_ESTIMATED_HEIGHT = 140;

/**
 * Small question mark button that opens a short explanation of a stat.
 * The popover sits in a body portal so cards cannot clip it. It closes on a
 * click outside, Escape, scroll, or resize.
 */
export function StatHelp({
  label,
  children,
  className,
}: {
  /** Name of the stat, used for the button and dialog labels. */
  label: string;
  /** Plain-language explanation shown in the popover. */
  children: ReactNode;
  className?: string;
}) {
  const [position, setPosition] = useState<PopoverPosition | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const popoverId = useId();
  const open = position !== null;

  useEffect(() => {
    if (!open) return;
    popoverRef.current?.focus();

    const close = () => setPosition(null);
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (buttonRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      setPosition(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setPosition(null);
      buttonRef.current?.focus();
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [open]);

  function toggle() {
    if (position) {
      setPosition(null);
      return;
    }
    const button = buttonRef.current;
    if (!button) return;
    const rect = button.getBoundingClientRect();
    const placementWidth = Math.min(
      POPOVER_WIDTH,
      window.innerWidth - VIEWPORT_MARGIN * 2,
    );
    const centered = rect.left + rect.width / 2 - placementWidth / 2;
    const left = Math.max(
      VIEWPORT_MARGIN,
      Math.min(centered, window.innerWidth - placementWidth - VIEWPORT_MARGIN),
    );
    const above =
      rect.bottom + POPOVER_GAP + POPOVER_ESTIMATED_HEIGHT >
        window.innerHeight &&
      rect.top - POPOVER_GAP - POPOVER_ESTIMATED_HEIGHT > VIEWPORT_MARGIN;
    setPosition({
      left,
      top: above ? rect.top - POPOVER_GAP : rect.bottom + POPOVER_GAP,
      above,
    });
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={`About ${label}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        onClick={toggle}
        className={cn(
          "inline-grid size-[1.15rem] shrink-0 place-items-center rounded-full border border-outline bg-surface align-middle text-[0.68rem] font-bold leading-none text-muted transition-colors duration-150 hover:border-outline-strong hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
          open && "border-primary/50 bg-surface-muted text-primary",
          className,
        )}
      >
        <span aria-hidden="true">?</span>
      </button>
      {open && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={popoverRef}
              id={popoverId}
              role="dialog"
              aria-label={`About ${label}`}
              tabIndex={-1}
              className="menu-enter fixed z-[80] w-64 max-w-[calc(100vw-1rem)] rounded-xl border border-outline bg-surface p-3 text-xs leading-relaxed text-muted shadow-panel outline-none"
              style={{
                left: position.left,
                top: position.top,
                transform: position.above ? "translateY(-100%)" : undefined,
              }}
            >
              <p className="font-semibold text-on-surface">{label}</p>
              <p className="mt-1">{children}</p>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
