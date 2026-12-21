"use client";

import type { ReactNode } from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { SPORT_COLORS } from "@/components/ui/sport-mark";
import type { DateKey } from "@/lib/date-keys";
import type { CalendarEventSummary } from "@/lib/intervals/types";
import { getEventCategoryLabel } from "@/lib/planning";
import { getSportGroup } from "@/lib/sports";
import { cn } from "@/lib/utils";

/** Wraps a planned event so it can be dragged to another day. */
export function DraggableEventItem({
  event,
  day,
  disabled = false,
  children,
  className,
}: {
  event: CalendarEventSummary;
  day: DateKey;
  disabled?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const { setNodeRef, listeners, isDragging } = useDraggable({
    id: `event:${event.id}:${day}`,
    data: { event, day },
    disabled,
  });

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      data-drag-item="true"
      className={cn(
        "pointer-events-auto relative z-10 min-w-0 rounded-md outline-none",
        disabled
          ? "cursor-default"
          : "cursor-grab active:cursor-grabbing",
        isDragging && "opacity-35",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Marks a day column or cell as a drop target for rescheduling. */
export function useDayDropTarget(day: DateKey) {
  const { setNodeRef, isOver } = useDroppable({
    id: `day:${day}`,
    data: { day },
  });
  return { setNodeRef, isOver };
}

/** Compact block that follows the pointer while dragging an event. */
export function EventDragPreview({
  event,
}: {
  event: CalendarEventSummary;
}) {
  const isNote = event.category === "NOTE";
  const group = getSportGroup(event.type);
  const color = isNote ? "var(--sport-other)" : SPORT_COLORS[group];

  return (
    <div
      style={{ "--sport": color } as React.CSSProperties}
      className="pointer-events-none flex max-w-[260px] items-stretch overflow-hidden rounded-md border border-outline-strong bg-surface text-on-surface shadow-lift"
    >
      <span
        aria-hidden="true"
        className="w-[3px] shrink-0 bg-[color:color-mix(in_oklab,var(--sport)_60%,transparent)]"
      />
      <span className="min-w-0 px-2.5 py-2">
        <span className="block truncate text-[0.8125rem] font-medium">
          {event.name}
        </span>
        <span className="block text-[0.68rem] text-muted">
          {isNote ? "Note" : getEventCategoryLabel(event.category)}. Drop on a
          day.
        </span>
      </span>
    </div>
  );
}
