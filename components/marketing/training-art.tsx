import { ShotsScroller } from "@/components/marketing/shots-scroller";

/**
 * Real screenshots captured from the mytempo.me demo athlete. Desktop and
 * phone captures live in /public/screenshots; the hero band and feature tiles
 * use them in place of drawn artwork.
 */
type Shot = {
  id: string;
  desktop: string;
  mobile: string;
  width: number;
  height: number;
  alt: string;
  /** The lead capture fills the tall left cell and loads first. */
  lead?: boolean;
};

// The phone breakpoint mirrors the .lp-shots-grid rules in landing.css.
const PHONE_SHOT_MEDIA = "(max-width: 1023px)";

export const HERO_SHOTS: readonly Shot[] = [
  {
    id: "calendar",
    desktop: "/screenshots/app-calendar.webp",
    mobile: "/screenshots/app-calendar-m.webp",
    width: 1440,
    height: 900,
    lead: true,
    alt: "mytempo.me calendar in month view for the demo athlete. Planned and finished sessions sit beside daily resting heart rate, HRV, steps, and sleep.",
  },
  {
    id: "fitness",
    desktop: "/screenshots/app-fitness.webp",
    mobile: "/screenshots/app-fitness-m.webp",
    width: 960,
    height: 600,
    alt: "Fitness and wellness screen for the demo athlete: fitness 41.5, fatigue 40.0, form +1.5, adaptive tips, and the fitness and form chart.",
  },
  {
    id: "recovery",
    desktop: "/screenshots/app-recovery.webp",
    mobile: "/screenshots/app-recovery-m.webp",
    width: 960,
    height: 600,
    alt: "Recovery screen for the demo athlete: sleep 8h 4m, HRV 59 ms, resting heart rate 51 bpm, body battery 60, stress 21, and the sleep and HRV chart.",
  },
];

/**
 * Hero band showcase. On wide screens the calendar leads with fitness and
 * recovery stacked beside it; on tablets and phones the same three screens
 * become a sideways strip of real phone captures.
 */
export function HeroShots() {
  return (
    <figure className="lp-shots">
      <ShotsScroller>
        <ul className="lp-shots-grid" role="list">
          {HERO_SHOTS.map((shot) => (
            <li
              key={shot.id}
              className={`lp-shot lp-shot-${shot.id}${shot.lead ? " lp-shot-main" : ""}`}
            >
              <picture>
                <source
                  media={PHONE_SHOT_MEDIA}
                  srcSet={shot.mobile}
                  type="image/webp"
                />
                {/* Real app capture: a plain image keeps the page light and cacheable. */}
                <img
                  src={shot.desktop}
                  alt={shot.alt}
                  width={shot.width}
                  height={shot.height}
                  loading="eager"
                  fetchPriority={shot.lead ? "high" : undefined}
                  decoding="async"
                  draggable={false}
                />
              </picture>
            </li>
          ))}
        </ul>
      </ShotsScroller>
      <figcaption className="lp-shots-caption">
        <span>
          Real screenshots from the demo athlete. Sample data, not a live
          account.
        </span>
        <span className="lp-shots-hint" aria-hidden="true">
          Swipe for more
        </span>
      </figcaption>
    </figure>
  );
}

/** One real app screenshot inside a ruled feature tile. */
export function TileShot({ src, alt }: { src: string; alt: string }) {
  return (
    <figure className="lp-tile-shot">
      {/* Fixed local capture, so the plain image element stays sharp. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        width={1000}
        height={625}
        loading="lazy"
        decoding="async"
        draggable={false}
      />
    </figure>
  );
}
