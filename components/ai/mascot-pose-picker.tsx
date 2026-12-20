"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { Check, ChevronDown } from "lucide-react";
import { Mascot } from "@/components/ui/mascot";
import { MASCOT_POSES, mascotPoseMeta, type MascotPose } from "@/lib/mascot";
import { cn } from "@/lib/utils";

/**
 * Lets the athlete pick which pose the hare uses in the AI chat. The choice
 * is stored in preferences, so it stays after a reload.
 */
export function MascotPosePicker({
  value,
  onChange,
}: {
  value: MascotPose;
  onChange: (pose: MascotPose) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const panelId = useId();
  const meta = mascotPoseMeta(value);

  // Move focus to the checked pose when the picker opens.
  useEffect(() => {
    if (!open) return;
    const index = MASCOT_POSES.indexOf(value);
    optionRefs.current[index]?.focus({ preventScroll: true });
  }, [open, value]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: PointerEvent) => {
      if (
        rootRef.current &&
        !rootRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus({ preventScroll: true });
      }
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function choose(pose: MascotPose) {
    onChange(pose);
    setOpen(false);
    buttonRef.current?.focus({ preventScroll: true });
  }

  // Arrow keys move through the poses and select as they go, like a radio group.
  function moveSelection(index: number) {
    const count = MASCOT_POSES.length;
    const next = ((index % count) + count) % count;
    onChange(MASCOT_POSES[next]!);
    optionRefs.current[next]?.focus({ preventScroll: true });
  }

  function handleOptionKeyDown(
    event: ReactKeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      moveSelection(index + 1);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      moveSelection(index - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      moveSelection(0);
    } else if (event.key === "End") {
      event.preventDefault();
      moveSelection(MASCOT_POSES.length - 1);
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`Chat hare pose: ${meta.label}. Change pose`}
        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-outline bg-surface pl-1.5 pr-2.5 text-xs font-medium text-on-surface transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <Mascot pose={value} size={24} className="rounded-lg" />
        <span className="hidden sm:inline">{meta.label}</span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "size-3.5 text-muted transition-transform duration-150",
            open && "rotate-180",
          )}
          strokeWidth={2}
        />
      </button>

      {open ? (
        <div
          id={panelId}
          aria-label="Hare pose"
          role="group"
          className="absolute right-0 z-50 mt-2 w-[18.5rem] rounded-2xl border border-outline bg-surface p-3 shadow-lift"
        >
          <div className="flex items-baseline justify-between gap-2 px-0.5 pb-2">
            <p className="text-xs font-semibold text-on-surface">Hare pose</p>
            <p className="text-[0.68rem] text-muted">Saved for this chat</p>
          </div>
          <div
            role="radiogroup"
            aria-label="Hare pose"
            className="grid grid-cols-5 gap-1.5"
          >
            {MASCOT_POSES.map((pose, index) => {
              const item = mascotPoseMeta(pose);
              const selected = pose === value;
              return (
                <button
                  key={pose}
                  ref={(node) => {
                    optionRefs.current[index] = node;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  tabIndex={selected ? 0 : -1}
                  aria-label={`${item.label}: ${item.action}`}
                  title={item.action}
                  onClick={() => choose(pose)}
                  onKeyDown={(event) => handleOptionKeyDown(event, index)}
                  className={cn(
                    "flex flex-col items-center gap-1 rounded-xl p-1.5 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                    selected
                      ? "bg-primary-container/50"
                      : "hover:bg-surface-muted",
                  )}
                >
                  <span
                    className={cn(
                      "relative block overflow-hidden rounded-xl",
                      selected ? "ring-2 ring-primary" : "ring-1 ring-outline",
                    )}
                  >
                    <Mascot pose={pose} size={44} />
                    {selected ? (
                      <span
                        aria-hidden="true"
                        className="absolute right-0.5 top-0.5 grid size-4 place-items-center rounded-full bg-primary text-on-primary"
                      >
                        <Check className="size-2.5" strokeWidth={3} />
                      </span>
                    ) : null}
                  </span>
                  <span
                    className={cn(
                      "text-[0.65rem] font-medium leading-none",
                      selected ? "text-on-surface" : "text-muted",
                    )}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
