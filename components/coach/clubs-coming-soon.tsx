import Link from "next/link";
import { UsersRound } from "lucide-react";
import { PageHeading } from "@/components/app/page-heading";
import { buttonClassName } from "@/components/ui/button";
import { MascotBadge } from "@/components/ui/mascot";

const PREVIEW_CLUBS = [
  { name: "Riverside Run Club", meta: "24 athletes" },
  { name: "Alpine Endurance", meta: "12 athletes" },
  { name: "Open Water Squad", meta: "9 athletes" },
];

/**
 * Placeholder Clubs screen. Clubs are announced but not built yet, so the
 * preview stays greyed out and the page says so.
 */
export function ClubsComingSoon() {
  return (
    <div className="space-y-5">
      <PageHeading title="Clubs">
        <span className="inline-flex items-center rounded-full border border-outline bg-surface-muted px-2.5 py-1 text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-muted">
          Coming soon
        </span>
      </PageHeading>

      <section
        aria-label="Clubs preview, coming soon"
        className="relative overflow-hidden rounded-2xl border border-dashed border-outline bg-surface-muted/40"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none grid select-none gap-3 p-4 opacity-40 sm:grid-cols-3 sm:p-5"
        >
          {PREVIEW_CLUBS.map((club) => (
            <div
              key={club.name}
              className="rounded-2xl border border-outline bg-surface p-4"
            >
              <span className="grid size-10 place-items-center rounded-xl bg-surface-container text-muted">
                <UsersRound className="size-5" strokeWidth={1.75} />
              </span>
              <p className="mt-3 truncate text-sm font-semibold text-on-surface">
                {club.name}
              </p>
              <p className="mt-0.5 text-xs text-muted">{club.meta}</p>
              <span className="mt-3 block h-2 w-2/3 rounded-full bg-surface-strong" />
              <span className="mt-2 block h-2 w-1/2 rounded-full bg-surface-strong" />
            </div>
          ))}
        </div>

        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[color-mix(in_oklab,var(--surface)_74%,transparent)] px-5 py-8 text-center backdrop-blur-[2px]">
          <MascotBadge pose="rest" size={56} />
          <h2 className="display-title mt-3 text-xl text-on-surface sm:text-2xl">
            Clubs are coming soon
          </h2>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted">
            Coach groups, club rosters, and shared sessions will live here. For
            now, add athletes one by one in Athletes.
          </p>
          <Link
            href="/athletes"
            className={buttonClassName({
              variant: "outline",
              size: "md",
              className: "mt-4",
            })}
          >
            Back to Athletes
          </Link>
        </div>
      </section>
    </div>
  );
}
