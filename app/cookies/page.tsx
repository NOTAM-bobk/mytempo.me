import type { Metadata } from "next";
import { shareMetadata } from "@/lib/content/site";
import { LegalPage, LegalSection } from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Cookies",
  description:
    "Which cookies and local storage zone2.fyi uses for sign-in and settings, and how to manage or clear them in your browser.",
  alternates: { canonical: "/cookies" },
  ...shareMetadata({
    title: "Cookies · zone2.fyi",
    description:
      "Which cookies and local storage zone2.fyi uses for sign-in and settings, and how to manage or clear them in your browser.",
    path: "/cookies",
  }),
};

export default function CookiesPage() {
  return (
    <LegalPage
      title="Cookies"
      currentPath="/cookies"
      intro={
        <>
          zone2.fyi keeps browser storage small. Its own cookies are necessary
          and described below. When configured, Supabase stores zone2
          accounts and sign-in records, synced app data, activity notes,
          calendar event copies, Google Calendar sync history, Zone2 Group
          chat, coaching links and messages, and any activity files you upload
          in Activity files. For analytics, zone2.fyi loads Datasite and
          Google Tag Manager (with Google Analytics). Datasite counts page
          views without a visitor ID and respects Do Not Track. zone2.fyi does
          not use advertising cookies.
        </>
      }
    >
      <LegalSection title="The sign-in cookies">
        <p>
          When you create a zone2 account or sign in, Better Auth sets two
          necessary, signed cookies named{" "}
          <code className="font-mono text-[0.9em]">zone2.session_token</code>{" "}
          and{" "}
          <code className="font-mono text-[0.9em]">zone2.session_data</code>{" "}
          (prefixed with <code className="font-mono text-[0.9em]">__Secure-</code>{" "}
          in production). Both are httpOnly, SameSite=Lax, and Secure in
          production. The session cookie lasts up to 30 days or until you sign
          out. The data cookie holds a signed cache of your account profile
          (account ID, email, public ID, display name, and name-search setting)
          for up to 12 hours, so most page views do not need a database read.
          Starting Gmail sign-in also sets a short-lived cookie that holds the
          pending OAuth state. All of these cookies are set and read by
          zone2.fyi&apos;s server; browser code cannot read them.
        </p>
      </LegalSection>

      <LegalSection title="The encrypted session cookie">
        <p>
          When you connect a provider, zone2.fyi sets a necessary cookie named{" "}
          <code className="font-mono text-[0.9em]">splitline_session</code>. It
          is encrypted with AES-256-GCM and marked httpOnly, SameSite=Lax, and
          Secure in production. It expires after 30 days or when you sign out.
          If you connect wearables, AI, Google, Strava, or Todoist, it holds
          the credentials you enter: your intervals.icu API key and athlete
          ID, your Garmin Personal API key, your Garmin MCP server URL and
          access token, your AI provider API key, base URL, and model name,
          Strava tokens, separate Google Tasks and Google Calendar access and
          refresh tokens plus your chosen Google calendar ID, task list ID,
          and sync time zone when connected, and your Todoist API token. Demo
          mode uses this cookie too. The cookie is set and read by
          zone2.fyi&apos;s server; browser code cannot read it. Connection
          keys are saved to your zone2 account by default, encrypted with
          AES-256-GCM, in the Supabase table{" "}
          <code className="font-mono text-[0.9em]">
            mytempo_account_connections
          </code>
          ; choosing &ldquo;Only this device&rdquo; in Settings deletes that
          account copy. Only keys are saved there; provider activity and
          fitness history are not copied to the account. Activity files you
          upload yourself are stored separately, as described in the Privacy
          policy.
        </p>
      </LegalSection>

      <LegalSection title="The connection sign-in cookies">
        <p>
          Starting a Google Tasks or Google Calendar connection sets a
          short-lived cookie named{" "}
          <code className="font-mono text-[0.9em]">splitline_google_oauth</code>.
          It is encrypted with AES-256-GCM, httpOnly, SameSite=Lax, and Secure
          in production. It is scoped to{" "}
          <code className="font-mono text-[0.9em]">/api/google/oauth</code> and
          expires after 10 minutes. It holds the pending OAuth state and which
          connection (Tasks or Calendar) is being linked.
        </p>
        <p>
          Starting a Strava connection or a browser sign-in for a Garmin MCP
          server sets short-lived encrypted cookies named{" "}
          <code className="font-mono text-[0.9em]">splitline_strava_oauth</code>{" "}
          and{" "}
          <code className="font-mono text-[0.9em]">splitline_mcp_oauth</code>.
          They use the same encryption and flags, expire after 10 minutes, and
          are scoped to the matching sign-in routes. The Garmin MCP cookie
          holds the pending OAuth request state, PKCE verifier, and client
          registration; the Strava cookie holds the pending Strava sign-in
          state.
        </p>
      </LegalSection>

      <LegalSection title="Analytics cookies">
        <p>
          Datasite counts page views without creating a visitor ID or a
          Datasite cookie, and it respects Do Not Track. It sends the page
          address, page title, referrer, browser language, and screen size to
          app.datasite.sh. Google Tag Manager loads Google Analytics, which
          sets first-party{" "}
          <code className="font-mono text-[0.9em]">_ga</code> and{" "}
          <code className="font-mono text-[0.9em]">_ga_...</code> cookies for up
          to 400 days to measure site use. These cookies do not hold account or
          training data.
        </p>
      </LegalSection>

      <LegalSection title="Local storage">
        <p>
          Display preferences stay in your browser&apos;s local storage, not in
          cookies. They include units, theme, accent color, week start, default
          calendar view, calendar display toggles, sidebar state, account
          mode, and the Offline snapshot switch. The local storage copy also
          includes Progress, Athlete Brain notes, automation rules, AI chat
          history, saved activities, imported .ics calendar dates, custom
          metrics for activity files, the device workout library, and gear
          lists. When you are signed in to a zone2 account, settings, Progress,
          Athlete Brain, and automation rules also save to the backend so they
          follow your account. The local copy contains no API keys or session
          tokens. Signing out clears the synced local sections, and clearing
          site data removes the rest.
        </p>
      </LegalSection>

      <LegalSection title="Offline snapshot cache">
        <p>
          If you turn on Offline snapshot in Settings, zone2.fyi saves a
          read-only summary of your latest calendar and fitness data in your
          browser&apos;s Cache Storage on this device. It uses a separate cache
          named{" "}
          <code className="font-mono text-[0.9em]">
            zone2-offline-data-v1
          </code>
          . It holds event and activity names, dates, short details, and
          fitness, fatigue, and form values. It does not hold API keys or
          session cookies. The service worker reads it only when you navigate
          while offline. Turning the setting off or signing out removes it.
        </p>
      </LegalSection>

      <LegalSection title="Third-party connections">
        <p>
          Garmin MCP servers that use a browser sign-in handle that sign-in on
          their own page; zone2.fyi stores only the access token the server
          returns, inside your encrypted session cookie. Google Tasks and
          Google Calendar sign-in happens on Google&apos;s pages; zone2.fyi
          stores the tokens in the encrypted session cookie and account
          connection store and requests tasks and events live from Google.
          Google Calendar sync history (last result, error text, hashed plan
          keys, event IDs, fingerprints, and dates) is saved in the Supabase
          table{" "}
          <code className="font-mono text-[0.9em]">mytempo_google_sync</code>;
          event titles, notes, and training details are not stored there.
          Todoist uses an API token you paste in Settings; zone2.fyi sends it
          from the server to read tasks with due dates. When an activity route
          map is shown, tile images load from OpenStreetMap&apos;s tile server.
          That request does not include your zone2.fyi cookie, but OpenStreetMap
          sees your IP address and the map area. Requests to intervals.icu,
          Garmin, Strava, Google, Todoist, your Garmin MCP server, and your AI
          provider are made by zone2.fyi&apos;s server, so they do not set
          cookies in your browser through zone2.fyi.
        </p>
      </LegalSection>

      <LegalSection title="Managing cookies">
        <p>
          Sign out to remove the sign-in cookies, the encrypted session cookie,
          the synced local copy, and any saved offline snapshot from this
          device. Data saved to your zone2 account stays in the backend unless
          you delete it. You can also clear zone2.fyi&apos;s cookies, local
          storage, and site data from your browser settings. If connection keys
          are saved to your zone2 account, logging back in restores them. With
          &ldquo;Only this device&rdquo; selected, clearing the encrypted
          session cookie signs you out and you will need to connect each
          service again. Removing a connection in Settings, choosing &ldquo;Only
          this device&rdquo;, or deleting your account removes the saved keys
          from the backend. You can delete saved keys and delete your whole
          account in Settings.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
