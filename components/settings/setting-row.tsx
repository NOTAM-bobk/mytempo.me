import type { ReactNode } from "react";

/** One label, description, and control row inside a settings card. */
export function SettingRow({
  labelId,
  title,
  description,
  control,
}: {
  labelId: string;
  title: string;
  description: string;
  control: ReactNode;
}) {
  return (
    <div className="grid gap-3 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-8 sm:px-6">
      <div>
        <p id={labelId} className="text-sm font-medium text-on-surface">
          {title}
        </p>
        <p className="mt-0.5 max-w-md text-sm leading-relaxed text-muted">
          {description}
        </p>
      </div>
      <div className="min-w-0 sm:justify-self-end">{control}</div>
    </div>
  );
}
