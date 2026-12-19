import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Brand } from "@/components/ui/brand";
import { buttonClassName } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Privacy",
  description: "How Splitline handles your account and training data.",
};

export default function PrivacyPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-4 py-5 sm:px-6">
        <Brand href="/" size={34} />
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium text-muted transition-colors hover:bg-surface-muted hover:text-on-surface"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Home
        </Link>
      </header>

      <main
        id="main"
        className="page-enter mx-auto w-full max-w-3xl flex-1 px-4 pb-16 pt-4 sm:px-6 sm:pt-8"
      >
        <p className="text-sm font-semibold text-secondary">Privacy</p>
        <h1 className="display-title mt-3 text-[clamp(2.4rem,8vw,3.6rem)] text-on-surface">
          Your data stays yours.
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted sm:text-lg">
          Splitline is a thin, private window onto your intervals.icu account.
          The short version: the only thing stored is an encrypted session
          cookie on your device. No health or training data is stored on a
          server.
        </p>

        <div className="mt-8 space-y-4">
          <section className="rounded-3xl border border-outline bg-surface p-6 shadow-panel">
            <h2 className="display-title text-xl text-on-surface">
              What Splitline stores
            </h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-[0.95rem] leading-relaxed text-muted">
              <li>
                An encrypted, httpOnly, SameSite=Lax cookie holds your
                intervals.icu API key and athlete ID so the server can make
                requests for you. It expires after 30 days or when you sign
                out.
              </li>
              <li>
                Display preferences, such as units, theme, and week start,
                stay in your browser&apos;s local storage on this device.
              </li>
            </ul>
          </section>

          <section className="rounded-3xl border border-outline bg-surface p-6 shadow-panel">
            <h2 className="display-title text-xl text-on-surface">
              What Splitline does not do
            </h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-[0.95rem] leading-relaxed text-muted">
              <li>No analytics, trackers, ads, or third-party scripts.</li>
              <li>No database and no server-side copy of activities or wellness data.</li>
              <li>No logging of API keys, credentials, or health data.</li>
              <li>
                Your API key is never placed in a URL, local storage, or
                browser-visible code.
              </li>
            </ul>
          </section>

          <section className="rounded-3xl border border-outline bg-surface p-6 shadow-panel">
            <h2 className="display-title text-xl text-on-surface">
              How data moves
            </h2>
            <p className="mt-3 text-[0.95rem] leading-relaxed text-muted">
              Your browser calls only Splitline&apos;s own API routes for
              training data. The server decrypts your session cookie, adds your
              key to an allowed request to intervals.icu, and returns a cleaned
              response. Fields such as the raw API key and email address are
              removed before anything reaches the browser. When you open an
              activity route map, the map loads tile images from
              OpenStreetMap&apos;s tile server; those requests include your IP
              address and the map area being viewed, but no API key or account
              data.
            </p>
          </section>

          <section className="rounded-3xl border border-outline bg-surface p-6 shadow-panel">
            <h2 className="display-title text-xl text-on-surface">
              Garmin and other providers
            </h2>
            <p className="mt-3 text-[0.95rem] leading-relaxed text-muted">
              Garmin data arrives only through intervals.icu after you link
              Garmin Connect there. Splitline does not connect to Garmin,
              Strava, Wahoo, or other providers directly. Activities that
              intervals.icu cannot share from Strava will be shown as limited
              entries.
            </p>
          </section>
        </div>

        <p className="mt-8 text-xs leading-relaxed text-muted">
          Splitline is an independent app. It is not affiliated with or
          endorsed by intervals.icu or Garmin. Last updated December 18, 2026.
        </p>

        <Link
          href="/"
          className={buttonClassName({
            variant: "outline",
            className: "mt-6",
          })}
        >
          Back to Splitline
        </Link>
      </main>
    </div>
  );
}
