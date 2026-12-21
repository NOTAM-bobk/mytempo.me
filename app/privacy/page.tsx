import type { Metadata } from "next";
import { LegalPage, LegalSection } from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Privacy",
  description: "How mytempo.me handles your accounts and training data.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy"
      currentPath="/privacy"
      intro={
        <>
          mytempo.me reads your training data directly from the accounts you
          connect. Only encrypted session cookies, local display preferences,
          and an optional on-device offline snapshot are stored. There is no
          mytempo.me database.
        </>
      }
    >
      <LegalSection title="What mytempo.me stores">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            An encrypted, httpOnly, SameSite=Lax cookie holds the credentials
            you enter: your intervals.icu API key and athlete ID, your Garmin
            Personal API key, your Garmin MCP server URL and access token, and
            your AI provider API key, base URL, and model name. If you connect
            Strava, the same cookie also holds your Strava access and refresh
            tokens, athlete ID, athlete name, granted permissions, and
            connection time. It expires after 30 days or when you sign out.
          </li>
          <li>
            Short-lived encrypted cookies named{" "}
            <code className="font-mono text-[0.9em]">
              splitline_mcp_oauth
            </code>{" "}
            and{" "}
            <code className="font-mono text-[0.9em]">
              splitline_strava_oauth
            </code>{" "}
            hold pending Garmin MCP and Strava browser sign-in state for up to
            10 minutes. They are scoped to the matching sign-in routes.
          </li>
          <li>
            Display preferences, such as units, theme, accent color, week
            start, default calendar view, calendar display toggles, and
            sidebar state, stay in your browser&apos;s local storage.
          </li>
          <li>
            Automation rules, the last Strava check times, processed activity
            IDs, last run results, and saved recaps stay in your
            browser&apos;s local storage. If the app operator has configured
            shared storage (Supabase), your rules, run state, Strava and
            intervals.icu athlete IDs, and an encrypted copy of your session
            token are also stored on the server so rules can run in the
            background when the site is closed. The token uses the same
            encryption as the session cookie and is removed when you
            disconnect Strava or intervals.icu. Delete all rules, or
            disconnect, to remove the stored row.
          </li>
          <li>
            If you turn on Offline snapshot in Settings, a read-only copy of
            your latest calendar events, recent activities, and fitness
            summary is saved in your browser&apos;s Cache Storage on this
            device. It is off by default. Turning the setting off or signing
            out removes it. It is never sent to mytempo.me or another provider.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="What mytempo.me does not do">
        <ul className="list-disc space-y-2 pl-5">
          <li>No analytics, trackers, ads, or third-party scripts.</li>
          <li>
            No database and no server-side copy of activities or wellness data.
          </li>
          <li>No logging of API keys, credentials, or health data.</li>
          <li>
            Keys are never placed in a URL, local storage, or browser-visible
            code.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="How data moves">
        <p>
          Your browser calls only mytempo.me&apos;s own API routes. The server
          decrypts your session cookie and sends the matching key to
          intervals.icu or Garmin Connect for the requested data, or sends
          your Strava access token to Strava to read gear and activities and
          to update the activities that match your rules. The raw keys and
          tokens stay on the server. For intervals.icu, fields such as the email
          address are removed before anything reaches the browser. Activity
          route maps load tiles from OpenStreetMap&apos;s tile server, which
          sees your IP address and the map area, but no key or account data.
          When you open an activity, its start coordinates and start time are
          sent to the US National Weather Service (api.weather.gov) to load the
          weather at that time.
        </p>
      </LegalSection>

      <LegalSection title="Garmin and other providers">
        <p>
          If you connect Garmin, the server exchanges your Garmin Personal API
          key for a short-lived access token and calls Garmin Connect directly.
          That token is kept in memory only and is not stored. Garmin and
          intervals.icu data are requested separately. Activity file upload
          (FIT, TCX, GPX, or ZIP) and manual activity entry are sent to
          intervals.icu.
        </p>
        <p>
          If you connect Strava, sign-in happens on strava.com and mytempo.me
          never sees your Strava password. mytempo.me asks Strava for
          permission to read your profile, gear, and activities and to update
          your activities. The server reads your Strava gear and recent
          activities, then updates the name, description, and gear of
          activities that match your rules. Strava refresh tokens are stored
          only in your encrypted session cookie. Rules run from your browser
          when you open the app or select Check now; mytempo.me does not keep
          a server-side copy of your Strava activities. COROS, WHOOP, and
          Apple Health are shown as coming soon. They are not connected yet,
          and this page will describe each one before it launches.
        </p>
      </LegalSection>

      <LegalSection title="Garmin MCP (optional)">
        <p>
          When you add a Garmin MCP server, mytempo.me sends that server URL and
          access token to the server you choose to list its tools and to create
          or schedule workouts you request. For servers with a browser sign-in,
          such as MissingMCP, the sign-in happens on that server&apos;s own page
          and mytempo.me stores only the access token it returns. The MCP server
          is a separate service with its own privacy practices. Read-only
          servers let the AI assistant read Garmin data. Only tools for the
          athlete&apos;s data, creating workouts, and scheduling workouts are
          offered to the AI assistant.
        </p>
      </LegalSection>

      <LegalSection title="AI assistant (optional)">
        <p>
          When you use the AI assistant, your chat messages and a training
          snapshot are sent to the AI provider you configure. mytempo.me
          supports OpenAI, Google AI Studio (Gemini), Groq, OpenRouter, xAI,
          Mistral, DeepSeek, Together, Cerebras, and other OpenAI-compatible
          APIs; OpenAI is the default. The snapshot includes up to 21 days of
          recent intervals.icu activities, planned events, and wellness
          entries, plus current fitness, fatigue, and form values,
          today&apos;s date, your week start, your units, and the names and
          schemas of available Garmin MCP tools. Actions that create or
          schedule workouts are held until you confirm them in the chat.
          If you connect your own AI key, requests go to the base URL you
          enter. If the app operator sets a server AI key, session settings
          still win and other requests use the operator&apos;s provider. AI
          automation previews, background automation runs, and recaps send the
          selected activity data to the same AI provider. If the server has a
          web search key, the assistant can send short search queries to the
          chosen search provider (Tavily, Brave Search, Exa, or Serper) and
          treats the returned results as data. Search requests never include
          your training data or provider keys. The AI provider&apos;s own
          privacy terms apply.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
