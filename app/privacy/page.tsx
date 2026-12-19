import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Brand } from "@/components/ui/brand";
import { buttonClassName } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Privacy",
  description: "How Splitline handles your accounts and training data.",
};

export default function PrivacyPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-4 py-5 sm:px-6">
        <Brand href="/" size={30} />
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Home
        </Link>
      </header>

      <main
        id="main"
        className="page-enter mx-auto w-full max-w-3xl flex-1 px-4 pb-16 pt-4 sm:px-6 sm:pt-8"
      >
        <h1 className="display-title text-[clamp(2.2rem,7vw,3.2rem)] text-on-surface">
          Privacy
        </h1>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted">
          Splitline reads your training data directly from the accounts you
          connect. Only an encrypted session cookie and local display
          preferences are stored. There is no Splitline database.
        </p>

        <div className="mt-8 space-y-4">
          <section className="rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6">
            <h2 className="display-title text-xl text-on-surface">
              What Splitline stores
            </h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-[0.95rem] leading-relaxed text-muted">
              <li>
                An encrypted, httpOnly, SameSite=Lax cookie holds the
                credentials you enter: your intervals.icu API key and athlete
                ID, your Garmin Personal API key, your Garmin MCP server URL
                and access token, and your AI provider API key, base URL, and
                model name. It expires after 30 days or when you sign out.
              </li>
              <li>
                Display preferences, such as units, theme, accent color, week
                start, default calendar view, calendar display toggles, and
                sidebar state, stay in your browser&apos;s local storage.
              </li>
            </ul>
          </section>

          <section className="rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6">
            <h2 className="display-title text-xl text-on-surface">
              What Splitline does not do
            </h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-[0.95rem] leading-relaxed text-muted">
              <li>No analytics, trackers, ads, or third-party scripts.</li>
              <li>
                No database and no server-side copy of activities or wellness
                data.
              </li>
              <li>No logging of API keys, credentials, or health data.</li>
              <li>
                Keys are never placed in a URL, local storage, or
                browser-visible code.
              </li>
            </ul>
          </section>

          <section className="rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6">
            <h2 className="display-title text-xl text-on-surface">
              How data moves
            </h2>
            <p className="mt-3 text-[0.95rem] leading-relaxed text-muted">
              Your browser calls only Splitline&apos;s own API routes. The
              server decrypts your session cookie and sends the matching key to
              intervals.icu or Garmin Connect for the requested data. The raw
              keys stay on the server. For intervals.icu, fields such as the
              email address are removed before anything reaches the browser.
              Activity route maps load tiles from OpenStreetMap&apos;s tile
              server, which sees your IP address and the map area, but no key
              or account data.
            </p>
          </section>

          <section className="rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6">
            <h2 className="display-title text-xl text-on-surface">
              Garmin and other providers
            </h2>
            <p className="mt-3 text-[0.95rem] leading-relaxed text-muted">
              If you connect Garmin, the server exchanges your Garmin Personal
              API key for a short-lived access token and calls Garmin Connect
              directly. That token is kept in memory only and is not stored.
              Garmin and intervals.icu data are requested separately. Strava,
              Garmin automatic sync, COROS, WHOOP, Apple Health, and Upload CSV
              are shown as coming soon. They are not connected yet, and this
              page will describe each one before it launches.
            </p>
          </section>

          <section className="rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6">
            <h2 className="display-title text-xl text-on-surface">
              Garmin MCP (optional)
            </h2>
            <p className="mt-3 text-[0.95rem] leading-relaxed text-muted">
              When you add a Garmin MCP server, Splitline sends that server URL
              and access token to the server you choose to list its tools and
              to create or schedule workouts you request. For servers with a
              browser sign-in, such as MissingMCP, the sign-in happens on that
              server&apos;s own page and Splitline stores only the access token
              it returns. The MCP server is a separate service with its own
              privacy practices. Read-only servers let the AI assistant read
              Garmin data. Only tools for the athlete&apos;s data, creating
              workouts, and scheduling workouts are offered to the AI
              assistant.
            </p>
          </section>

          <section className="rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6">
            <h2 className="display-title text-xl text-on-surface">
              AI assistant (optional)
            </h2>
            <p className="mt-3 text-[0.95rem] leading-relaxed text-muted">
              When you use the AI assistant, your chat messages and a training
              snapshot are sent to the AI provider you configure. Splitline
              supports OpenAI, Google AI Studio (Gemini), Groq, OpenRouter,
              xAI, Mistral, DeepSeek, Together, Cerebras, and other
              OpenAI-compatible APIs; OpenAI is the default. The snapshot
              includes up to 14 days of recent
              intervals.icu activities, up to 7 days of wellness entries, up
              to 14 days of planned events, today&apos;s date, your week start,
              your units, and the names and schemas of available Garmin MCP
              tools. If you connect your own AI key, requests go to the base
              URL you enter. If the app operator sets a server AI key, session
              settings still win and other requests use the operator&apos;s
              provider. The AI provider&apos;s own privacy terms apply.
            </p>
          </section>
        </div>

        <p className="mt-8 text-xs leading-relaxed text-muted">
          Splitline is an independent app. It is not affiliated with or
          endorsed by intervals.icu, Garmin, Strava, COROS, WHOOP, Apple,
          OpenAI, or any other provider. All product names and marks are the
          property of their respective owners. Last updated December 19, 2026.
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
