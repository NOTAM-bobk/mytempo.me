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
      <header className="mx-auto flex w-full max-w-2xl items-center justify-between px-5 py-4 sm:px-6">
        <Brand href="/" size={30} />
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium text-muted transition-colors duration-150 hover:text-on-surface"
        >
          <ArrowLeft aria-hidden="true" className="size-4" strokeWidth={1.75} />
          Home
        </Link>
      </header>

      <main
        id="main"
        className="mx-auto w-full max-w-2xl flex-1 px-5 pb-16 pt-4 sm:px-6 sm:pt-8"
      >
        <p className="text-sm font-medium text-muted">Privacy</p>
        <h1 className="mt-2 text-[clamp(1.9rem,6vw,2.5rem)] font-semibold leading-tight tracking-[-0.025em] text-on-surface">
          Your data stays yours
        </h1>
        <p className="mt-3 max-w-xl text-base leading-relaxed text-muted">
          Splitline is a thin, private window onto your intervals.icu account.
          The short version: the only thing stored is an encrypted session
          cookie on your device. No health or training data is stored on a
          server.
        </p>

        <div className="mt-7 space-y-4">
          <section className="rounded-2xl border border-outline bg-surface p-5 sm:p-6">
            <h2 className="text-base font-semibold text-on-surface">
              What Splitline stores
            </h2>
            <ul className="mt-2.5 list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted">
              <li>
                An encrypted, httpOnly, SameSite=Lax cookie holds your
                intervals.icu API key and athlete ID so the server can make
                requests for you. It expires after 30 days or when you sign
                out.
              </li>
              <li>
                Display preferences, such as units, theme, and week start, stay
                in your browser&apos;s local storage on this device.
              </li>
            </ul>
          </section>

          <section className="rounded-2xl border border-outline bg-surface p-5 sm:p-6">
            <h2 className="text-base font-semibold text-on-surface">
              What Splitline does not do
            </h2>
            <ul className="mt-2.5 list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted">
              <li>No analytics, trackers, ads, or third-party scripts.</li>
              <li>
                No database and no server-side copy of activities or wellness
                data.
              </li>
              <li>No logging of API keys, credentials, or health data.</li>
              <li>
                Your API key is never placed in a URL, local storage, or
                browser-visible code.
              </li>
            </ul>
          </section>

          <section className="rounded-2xl border border-outline bg-surface p-5 sm:p-6">
            <h2 className="text-base font-semibold text-on-surface">
              How data moves
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-muted">
              Your browser calls only Splitline&apos;s own API routes. The
              server decrypts your session cookie, adds your key to an allowed
              request to intervals.icu, and returns a cleaned response. Fields
              such as the raw API key and email address are removed before
              anything reaches the browser.
            </p>
          </section>

          <section className="rounded-2xl border border-outline bg-surface p-5 sm:p-6">
            <h2 className="text-base font-semibold text-on-surface">
              Garmin and other providers
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-muted">
              Garmin data arrives only through intervals.icu after you link
              Garmin Connect there. Splitline does not connect to Garmin,
              Strava, Wahoo, or other providers directly. Activities that
              intervals.icu cannot share from Strava will be shown as limited
              entries.
            </p>
          </section>
        </div>

        <p className="mt-7 text-xs leading-relaxed text-muted">
          Splitline is an independent app. It is not affiliated with or
          endorsed by intervals.icu or Garmin. Last updated December 18, 2026.
        </p>

        <Link
          href="/"
          className={buttonClassName({
            variant: "outline",
            className: "mt-5",
          })}
        >
          Back to Splitline
        </Link>
      </main>
    </div>
  );
}
