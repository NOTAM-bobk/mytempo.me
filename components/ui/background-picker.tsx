"use client";

import {
  BACKGROUND_OPTIONS,
  type BackgroundPreference,
} from "@/lib/prefs";
import { cn } from "@/lib/utils";

/** Swatch radio group for the app background colour preference. */
export function BackgroundPicker({
  name,
  value,
  onChange,
  labelledBy,
  ariaLabel,
  className,
}: {
  name: string;
  value: BackgroundPreference;
  onChange: (value: BackgroundPreference) => void;
  labelledBy?: string;
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledBy}
      aria-label={ariaLabel}
      className={cn("flex w-fit flex-wrap items-center gap-0.5", className)}
    >
      {BACKGROUND_OPTIONS.map((option) => {
        const checked = option.value === value;
        return (
          <label
            key={option.value}
            title={`${option.label} (light and dark)`}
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
                  "size-4 rounded-full border border-black/15",
                  checked &&
                    "ring-2 ring-on-surface ring-offset-2 ring-offset-surface",
                )}
                style={{
                  background: `linear-gradient(135deg, ${option.swatch} 48%, ${option.darkSwatch} 52%)`,
                }}
              />
            </span>
            <span className="sr-only">{option.label}</span>
          </label>
        );
      })}
    </div>
  );
}
