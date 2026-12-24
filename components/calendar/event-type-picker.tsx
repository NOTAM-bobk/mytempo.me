"use client";

import {
  useEffect,
  useId,
  useRef,
  type CSSProperties,
  type MouseEvent,
} from "react";
import {
  CalendarRange,
  Dumbbell,
  Flag,
  HeartPulse,
  Medal,
  Palmtree,
  StickyNote,
  Target,
  Thermometer,
  Trophy,
  X,
  type LucideIcon,
} from "lucide-react";
import { formatDayLong } from "@/lib/calendar-format";
import type { DateKey } from "@/lib/date-keys";
import {
  EVENT_CATEGORY_OPTIONS,
  type PlannedEventCategory,
} from "@/lib/planning";

type EventTypeMeta = {
  description: string;
  icon: LucideIcon;
  tone: string;
};

const EVENT_TYPE_META: Record<PlannedEventCategory, EventTypeMeta> = {
  WORKOUT: {
    description: "A session with time, distance, or load targets.",
    icon: Dumbbell,
    tone: "var(--sport-run)",
  },
  RACE_A: {
    description: "Your main race. The day the plan builds toward.",
    icon: Trophy,
    tone: "var(--zone-4)",
  },
  RACE_B: {
    description: "A tune-up race before your main goal.",
    icon: Medal,
    tone: "var(--zone-3)",
  },
  RACE_C: {
    description: "A practice race or a fun event.",
    icon: Flag,
    tone: "var(--sport-other)",
  },
  TARGET: {
    description: "A goal such as a time or a distance.",
    icon: Target,
    tone: "var(--secondary)",
  },
  PLAN: {
    description: "A training phase, such as base or build.",
    icon: CalendarRange,
    tone: "var(--chart-hr)",
  },
  HOLIDAY: {
    description: "Time off. Training pauses for these days.",
    icon: Palmtree,
    tone: "var(--data)",
  },
  SICK: {
    description: "Illness. Keep the calendar clear and rest.",
    icon: Thermometer,
    tone: "var(--chart-pace)",
  },
  INJURED: {
    description: "Injury. Note what hurts and for how long.",
    icon: HeartPulse,
    tone: "var(--error)",
  },
  NOTE: {
    description: "A reminder or note for a single day.",
    icon: StickyNote,
    tone: "var(--sport-other)",
  },
};

/**
 * First step of adding an event: pick the type. The chosen type opens the
 * event editor with that type already selected.
 */
export function EventTypePicker({
  date,
  onPick,
  onClose,
}: {
  date: DateKey;
  onPick: (category: PlannedEventCategory) => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const firstOptionRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    const previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    (firstOptionRef.current ?? dialog).focus();
    return () => {
      if (dialog.open) dialog.close();
      document.documentElement.style.overflow = previousOverflow;
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="sheet-dialog"
      aria-labelledby={titleId}
      tabIndex={-1}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event: MouseEvent<HTMLDialogElement>) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="pointer-events-none flex h-full w-full items-end justify-center sm:items-center sm:p-6">
        <div className="sheet-panel pointer-events-auto flex max-h-[92dvh] w-full max-w-[35rem] flex-col overflow-hidden rounded-t-2xl border border-outline bg-surface text-on-surface shadow-panel sm:max-h-[88dvh] sm:rounded-2xl">
          <div className="flex items-start justify-between gap-4 border-b border-outline px-5 pb-4 pt-5 sm:px-6">
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted">
                {formatDayLong(date)}
              </p>
              <h2
                id={titleId}
                className="display-title mt-0.5 text-[1.35rem] text-on-surface"
              >
                What do you want to add?
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                Pick a type first. The details form opens next.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close event type picker"
              className="grid size-9 shrink-0 place-items-center rounded-xl border border-outline-strong bg-surface text-muted transition-colors hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <X aria-hidden="true" className="size-4" strokeWidth={1.9} />
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
            <ul className="grid gap-2 sm:grid-cols-2">
              {EVENT_CATEGORY_OPTIONS.map((option, index) => {
                const meta = EVENT_TYPE_META[option.value];
                const Icon = meta.icon;
                return (
                  <li key={option.value}>
                    <button
                      ref={index === 0 ? firstOptionRef : undefined}
                      type="button"
                      onClick={() => onPick(option.value)}
                      style={{ "--type-tone": meta.tone } as CSSProperties}
                      className="group flex h-full w-full items-start gap-3 rounded-2xl border border-outline bg-surface p-3 text-left transition-colors duration-150 hover:border-[color-mix(in_oklab,var(--type-tone)_45%,var(--outline))] hover:bg-surface-muted/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      <span
                        aria-hidden="true"
                        className="grid size-9 shrink-0 place-items-center rounded-xl bg-[color-mix(in_oklab,var(--type-tone)_16%,var(--surface))] text-[var(--type-tone)] transition-colors duration-150 group-hover:bg-[color-mix(in_oklab,var(--type-tone)_24%,var(--surface))]"
                      >
                        <Icon className="size-[1.1rem]" strokeWidth={1.9} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold leading-tight text-on-surface">
                          {option.label}
                        </span>
                        <span className="mt-0.5 block text-xs leading-snug text-muted">
                          {meta.description}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
    </dialog>
  );
}
