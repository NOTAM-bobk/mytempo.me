"use client";

import { useId } from "react";
import { motion } from "motion/react";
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
  const instanceId = useId();

  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledBy}
      className={cn(
        "inline-flex w-fit max-w-full items-center gap-0.5 overflow-x-auto rounded-xl border border-outline bg-surface-muted p-1",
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
                "relative block whitespace-nowrap rounded-lg px-3 py-1.5 text-center text-[0.8125rem] font-medium leading-none transition-colors duration-150 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary",
                checked
                  ? "text-on-surface"
                  : "text-muted hover:text-on-surface",
              )}
            >
              {checked ? (
                <motion.span
                  aria-hidden="true"
                  layoutId={`segmented-pill-${instanceId}`}
                  className="absolute inset-0 rounded-lg border border-outline/70 bg-surface shadow-panel"
                  transition={{ type: "spring", stiffness: 480, damping: 36 }}
                />
              ) : null}
              <span className="relative z-10">{option.label}</span>
            </span>
          </label>
        );
      })}
    </div>
  );
}
