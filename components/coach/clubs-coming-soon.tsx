import Link from "next/link";
import { Check, Lock, UsersRound } from "lucide-react";
import { PageHeading } from "@/components/app/page-heading";
import { buttonClassName } from "@/components/ui/button";
import { MascotBadge } from "@/components/ui/mascot";

const PREVIEW_CLUBS = [
  { name: "Riverside Run Club", meta: "24 athletes" },
  { name: "Alpine Endurance", meta: "12 athletes" },
  { name: "Open Water Squad", meta: "9 athletes" },
];

const CLUB_FEATURES = [
  "Club rosters and groups in one place",
  "Shared sessions and training plans",
  "Club chat for rides, runs, and races",
  "Coach tools for the whole squad",
];

/**
 * Clubs preview. Clubs are a paid feature at $4 a month and are not built
 * yet, so the preview stays greyed out and the Pay button is disabled.
 */
export function ClubsComingSoon() {
  return (
    <div className="space-y-5">
      <PageHeading title="Clubs">
        <span className="inline-flex items-center rounded-full border border-outline bg-surface-muted px-2.5 py-1 text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-muted">
          Paid feature
        </span>
      </PageHeading>

      <section
        aria-labelledby="clubs-pricing-heading"
        className="rounded-2xl surface-3d p-5 shadow-panel sm:p-7"
      >
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,19rem)] lg:items-center">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary-container text-on-primary-container">
                <UsersRound aria-hidden="true" className="size-5" strokeWidth={1.8} />
              </span>
              <span className="rounded-full border border-outline bg-surface-muted px-2.5 py-1 text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-muted">
                Coming soon
              </span>
            </div>
            <h2
              id="clubs-pricing-heading"
              className="display-title mt-4 text-2xl text-on-surface sm:text-[1.75rem]"
            >
              Train together with your club
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
              Clubs bring your whole squad into zone2.fyi: one roster, shared
              sessions, and one place to plan the week together. Clubs will be
              a paid feature at $4 a month.
            </p>
            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
              {CLUB_FEATURES.map((feature) => (
                <li
                  key={feature}
                  className="flex items-start gap-2 text-sm leading-snug text-on-surface"
                >
                  <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-surface-container text-on-surface">
                    <Check aria-hidden="true" className="size-2.5" strokeWidth={2.4} />
                  </span>
                  {feature}
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-outline bg-surface-muted/40 p-5">
            <p className="text-xs font-medium text-muted">Club plan</p>
            <p className="mt-1.5 flex items-baseline gap-1.5">
              <span className="tnum text-[2.5rem] font-semibold leading-none text-on-surface">
                $4
              </span>
              <span className="text-sm text-muted">a month</span>
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              One price for the whole club. Billed monthly.
            </p>
            <button
              type="button"
              disabled
              title="Payments are not open yet"
              className="mt-4 inline-flex h-11 w-full cursor-not-allowed items-center justify-center gap-2 rounded-full border border-outline bg-surface-container px-5 text-sm font-semibold text-muted opacity-70"
            >
              <Lock aria-hidden="true" className="size-4" strokeWidth={1.9} />
              Pay $4 a month
            </button>
            <p className="mt-2 text-xs leading-relaxed text-muted">
              Payments are not open yet. You will not be charged now. The Pay
              button turns on when Clubs launch.
            </p>
          </div>
        </div>
      </section>

      <section
        aria-label="Clubs preview, coming soon"
        className="relative overflow-hidden rounded-2xl border border-dashed border-outline bg-surface-muted/40"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none grid select-none gap-3 p-4 opacity-40 sm:grid-cols-3 sm:p-5"
        >
          {PREVIEW_CLUBS.map((club) => (
            <div key={club.name} className="rounded-2xl surface-3d p-4">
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
