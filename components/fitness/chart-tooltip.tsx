"use client";

export type ChartTooltipItem = {
  key: string;
  label: string;
  value: string;
  color?: string;
};

/** Shared tooltip card for fitness and wellness summary charts. */
export function ChartTooltipCard({
  title,
  subtitle,
  items,
  footer,
}: {
  title: string;
  subtitle?: string;
  items: readonly ChartTooltipItem[];
  footer?: string;
}) {
  return (
    <div className="min-w-[10.5rem] max-w-[16rem] rounded-xl border border-outline bg-surface px-3 py-2.5 text-xs shadow-panel">
      <p className="font-semibold leading-snug text-on-surface">{title}</p>
      {subtitle ? (
        <p className="mt-0.5 text-[0.65rem] leading-snug text-muted">
          {subtitle}
        </p>
      ) : null}
      <dl className="mt-2 space-y-1.5">
        {items.map((item) => (
          <div
            key={item.key}
            className="flex items-center justify-between gap-4"
          >
            <dt className="flex min-w-0 items-center gap-1.5 text-muted">
              {item.color ? (
                <span
                  aria-hidden="true"
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
              ) : null}
              <span className="truncate">{item.label}</span>
            </dt>
            <dd className="tnum shrink-0 font-semibold text-on-surface">
              {item.value}
            </dd>
          </div>
        ))}
      </dl>
      {footer ? (
        <p className="mt-2 border-t border-outline pt-1.5 text-[0.65rem] leading-snug text-muted">
          {footer}
        </p>
      ) : null}
    </div>
  );
}
