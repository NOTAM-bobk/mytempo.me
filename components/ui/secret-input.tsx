"use client";

import { useState, type Ref } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";

export function inputClassName(invalid?: boolean, extra?: string): string {
  return cn(
    "h-11 w-full rounded-lg border bg-surface px-3.5 text-base text-on-surface placeholder:text-faint transition-[border-color,box-shadow] duration-150 focus:outline-none focus:ring-2 disabled:opacity-60 sm:text-sm",
    invalid
      ? "border-error focus:border-error focus:ring-error/20"
      : "border-outline-strong focus:border-primary focus:ring-primary/25",
    extra,
  );
}

export function SecretInput({
  ref,
  id,
  name,
  value,
  onChange,
  placeholder,
  disabled,
  invalid,
  describedBy,
  className,
}: {
  ref?: Ref<HTMLInputElement>;
  id: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  className?: string;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className={cn("relative", className)}>
      <input
        ref={ref}
        id={id}
        name={name}
        type={visible ? "text" : "password"}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        placeholder={placeholder}
        disabled={disabled}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={describedBy}
        className={inputClassName(invalid, "pr-11")}
      />
      <button
        type="button"
        onClick={() => setVisible((current) => !current)}
        aria-label={visible ? "Hide API key" : "Show API key"}
        aria-pressed={visible}
        disabled={disabled}
        className="absolute right-1.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-md text-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface disabled:opacity-50"
      >
        {visible ? (
          <EyeOff aria-hidden="true" className="size-4" strokeWidth={1.75} />
        ) : (
          <Eye aria-hidden="true" className="size-4" strokeWidth={1.75} />
        )}
      </button>
    </div>
  );
}
