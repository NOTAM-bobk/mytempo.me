import { useId, type ReactNode } from "react";

/**
 * One titled group inside a settings page: a small heading and description
 * above a rounded card. The settings popup shows one page at a time, so
 * groups stay open. `defaultOpen` is kept for older callers and ignored.
 */
export function CollapsibleSection({
  title,
  description,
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

  return (
    <section aria-labelledby={id} className="scroll-mt-6">
      <div className="mb-3 px-1">
        <h3 id={id} className="text-[0.95rem] font-semibold text-on-surface">
          {title}
        </h3>
        {description ? (
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
            {description}
          </p>
        ) : null}
      </div>
      <div className="overflow-hidden rounded-2xl surface-3d">{children}</div>
    </section>
  );
}

/** Same group as CollapsibleSection, under a name that says what it is. */
export const SettingsGroup = CollapsibleSection;
