import type { ReactNode } from "react";

/**
 * Labelled field used by the planning forms: label, control, and either an
 * error or a short hint below it.
 */
export function PlanningField({
  label,
  htmlFor,
  error,
  errorId,
  hint,
  optional = false,
  className,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  errorId?: string;
  hint?: string;
  optional?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className}>
      <label
        htmlFor={htmlFor}
        className="flex items-baseline justify-between gap-2 text-xs font-semibold text-on-surface"
      >
        <span>{label}</span>
        {optional ? (
          <span className="text-[0.68rem] font-normal text-muted">
            Optional
          </span>
        ) : null}
      </label>
      <div className="mt-1.5">{children}</div>
      {error ? (
        <p id={errorId} className="mt-1.5 text-xs font-medium text-error">
          {error}
        </p>
      ) : hint ? (
        <p
          id={errorId}
          className="mt-1.5 text-[0.68rem] leading-relaxed text-muted"
        >
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Labelled group for segmented controls inside the planning forms. */
export function PlanningControlGroup({
  labelId,
  label,
  className,
  children,
}: {
  labelId: string;
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className}>
      <span id={labelId} className="block text-xs font-semibold text-on-surface">
        {label}
      </span>
      <div className="mt-1.5">{children}</div>
    </div>
  );
}
