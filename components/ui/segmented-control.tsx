"use client";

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
  className?: string;
};

export function SegmentedControl<T extends string>({
  name,
  value,
  options,
  onChange,
  labelledBy,
  disabled = false,
  className,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledBy}
      className={cn(
        "inline-flex w-fit max-w-full items-center rounded-full border border-outline bg-surface-container p-1",
        disabled && "opacity-60",
        className,
      )}
    >
      {options.map((option) => {
        const checked = option.value === value;
        return (
          <label
            key={option.value}
            className={cn(
              "relative cursor-pointer select-none",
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
                "block whitespace-nowrap rounded-full px-3.5 py-2 text-center text-[0.82rem] font-semibold leading-none transition-colors duration-150 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--primary)]",
                checked
                  ? "bg-primary text-on-primary shadow-sm"
                  : "text-muted hover:text-on-surface",
              )}
            >
              {option.label}
            </span>
          </label>
        );
      })}
    </div>
  );
}
