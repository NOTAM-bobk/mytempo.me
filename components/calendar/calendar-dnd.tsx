"use client";

import type { ReactNode } from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { StickyNote } from "lucide-react";
import {
  SPORT_TONES,
  SportGlyph,
} from "@/components/ui/sport-mark";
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
}: {
  event: CalendarEventSummary;
  day: DateKey;
  disabled?: boolean;
  children: ReactNode;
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
        "min-w-0 rounded-2xl outline-none",
        disabled
          ? "cursor-default"
          : "cursor-grab active:cursor-grabbing",
        isDragging && "opacity-35",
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

/** Compact card that follows the pointer while dragging an event. */
export function EventDragPreview({
  event,
}: {
  event: CalendarEventSummary;
}) {
  const isNote = event.category === "NOTE";
  const group = getSportGroup(event.type);

  return (
    <div className="pointer-events-none flex max-w-[300px] items-center gap-2.5 rounded-2xl border border-secondary bg-surface px-3 py-2.5 text-on-surface shadow-lift ring-2 ring-secondary/25">
      {isNote ? (
        <span
          aria-hidden="true"
          className="grid size-8 shrink-0 place-items-center rounded-xl bg-surface-container text-muted"
        >
          <StickyNote className="size-4" />
        </span>
      ) : (
        <span
          aria-hidden="true"
          className={cn(
            "grid size-8 shrink-0 place-items-center rounded-xl border border-dashed border-outline-strong",
            SPORT_TONES[group].text,
          )}
        >
          <SportGlyph group={group} className="size-4" />
        </span>
      )}
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold">
          {event.name}
        </span>
        <span className="block text-[0.68rem] text-muted">
          {isNote ? "Note" : getEventCategoryLabel(event.category)} · drop on a day
        </span>
      </span>
    </div>
  );
}
