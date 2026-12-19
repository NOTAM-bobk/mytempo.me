"use client";

import { ACCENT_OPTIONS, type AccentPreference } from "@/lib/prefs";
import { cn } from "@/lib/utils";

/** Swatch radio group for the accent colour preference. */
export function AccentPicker({
  name,
  value,
  onChange,
  labelledBy,
  ariaLabel,
  className,
}: {
  name: string;
  value: AccentPreference;
  onChange: (value: AccentPreference) => void;
  labelledBy?: string;
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledBy}
      aria-label={ariaLabel}
      className={cn("flex w-fit items-center gap-0.5", className)}
    >
      {ACCENT_OPTIONS.map((option) => {
        const checked = option.value === value;
        return (
          <label
            key={option.value}
            title={option.label}
            className="relative shrink-0 cursor-pointer select-none"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={checked}
              onChange={() => onChange(option.value)}
              className="peer sr-only"
            />
            <span className="grid size-8 place-items-center rounded-full transition-colors duration-150 peer-checked:bg-surface-container peer-focus-visible:outline-2 peer-focus-visible:outline-offset-1 peer-focus-visible:outline-primary">
              <span
                aria-hidden="true"
                className={cn(
                  "size-4 rounded-full border border-black/10",
                  checked &&
                    "ring-2 ring-on-surface ring-offset-2 ring-offset-surface",
                )}
                style={{ backgroundColor: option.swatch }}
              />
            </span>
            <span className="sr-only">{option.label}</span>
          </label>
        );
      })}
    </div>
  );
}
