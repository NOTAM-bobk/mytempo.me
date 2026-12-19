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
        "inline-flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-full border border-[color:var(--edge)] bg-surface p-1",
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
                "block whitespace-nowrap rounded-full px-2.5 py-1.5 text-center text-[0.8125rem] font-semibold leading-none transition-[background-color,color] duration-150 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary",
                checked
                  ? "bg-on-surface text-surface"
                  : "text-muted hover:bg-surface-muted hover:text-on-surface",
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
