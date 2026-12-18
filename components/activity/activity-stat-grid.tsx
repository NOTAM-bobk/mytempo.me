import type { StatGroup } from "@/lib/activity-analysis";

export function ActivityStatGrid({ groups }: { groups: StatGroup[] }) {
  if (groups.length === 0) return null;

  return (
    <section
      aria-label="Activity statistics"
      className="grid gap-4 md:grid-cols-2"
    >
      {groups.map((group) => (
        <article
          key={group.id}
          className="rounded-[2rem] border border-outline bg-surface p-4 shadow-lift sm:p-5"
        >
          <h2 className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-secondary">
            {group.title}
          </h2>
          <dl className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {group.items.map((item) => (
              <div
                key={item.label}
                className="min-w-0 rounded-2xl bg-surface-container/55 px-3.5 py-3"
              >
                <dt className="truncate text-[0.62rem] font-semibold uppercase tracking-[0.1em] text-muted">
                  {item.label}
                </dt>
                <dd className="tnum mt-1 truncate text-[0.98rem] font-semibold text-on-surface">
                  {item.value}
                  {item.hint ? (
                    <span className="ml-1.5 text-[0.62rem] font-medium tracking-normal text-muted">
                      {item.hint}
                    </span>
                  ) : null}
                </dd>
              </div>
            ))}
          </dl>
        </article>
      ))}
    </section>
  );
}
