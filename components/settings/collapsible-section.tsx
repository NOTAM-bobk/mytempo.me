"use client";

import { useId, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Settings card that opens and closes. The header is a button with
 * aria-expanded, so the panel works with a keyboard and screen readers.
 */
export function CollapsibleSection({
  title,
  description,
  defaultOpen = false,
  children,
  headingId,
}: {
  title: string;
  description?: string;
  defaultOpen?: boolean;
  children: ReactNode;
  headingId?: string;
}) {
  const generatedId = useId();
  const id = headingId ?? generatedId;
  const panelId = `${id}-panel`;
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section
      aria-labelledby={id}
      className="overflow-hidden rounded-xl border border-outline bg-surface shadow-panel"
    >
      <h2 id={id} className="text-base font-semibold text-on-surface">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((value) => !value)}
          className="flex w-full items-start justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-surface-muted/40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:px-6 sm:py-5"
        >
          <span className="min-w-0">
            <span className="block text-base font-semibold text-on-surface">
              {title}
            </span>
            {description ? (
              <span className="mt-1 block max-w-2xl text-sm font-normal leading-relaxed text-muted">
                {description}
              </span>
            ) : null}
          </span>
          <ChevronDown
            aria-hidden="true"
            className={cn(
              "mt-0.5 size-4 shrink-0 text-muted transition-transform duration-200",
              open && "rotate-180 text-on-surface",
            )}
            strokeWidth={1.85}
          />
        </button>
      </h2>
      {open ? (
        <div id={panelId} className="border-t border-outline">
          {children}
        </div>
      ) : null}
    </section>
  );
}
