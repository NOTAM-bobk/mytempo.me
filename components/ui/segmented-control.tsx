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
  /** "md" adds taller padding for touch toolbars. */
  size?: "sm" | "md";
  className?: string;
};

export function SegmentedControl<T extends string>({
  name,
  value,
  options,
  onChange,
  labelledBy,
  disabled = false,
  size = "sm",
  className,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledBy}
      className={cn(
        "inline-flex w-fit max-w-full items-center gap-0.5 overflow-x-auto rounded-full bg-surface-container p-[3px] text-muted",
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
              "relative shrink-0 cursor-pointer select-none",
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
                "block whitespace-nowrap rounded-full border border-transparent px-3 text-center text-[0.8125rem] font-medium leading-none transition-[background-color,color,box-shadow] duration-150 peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring/50",
                size === "md"
                  ? "py-2.5 sm:py-2"
                  : "py-2 sm:py-1.5",
                checked
                  ? "bg-[var(--seg-on)] text-on-surface shadow-sm dark:border-input"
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
