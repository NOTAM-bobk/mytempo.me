import type { Metadata } from "next";
import { shareMetadata } from "@/lib/content/site";
import { LegalPage, LegalSection } from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Privacy",
  description:
    "How zone2.fyi handles your account and training data: what is stored, what is never stored, how connection keys are encrypted, and how to delete it all.",
  alternates: { canonical: "/privacy" },
  ...shareMetadata({
    title: "Privacy · zone2.fyi",
    description:
      "How zone2.fyi handles your account and training data: what is stored, what is never stored, how connection keys are encrypted, and how to delete it all.",
    path: "/privacy",
  }),
};

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy"
      currentPath="/privacy"
      intro={
        <>
          zone2.fyi uses a zone2 account that you create with email and
          password or with Gmail (Google sign-in). Your account saves settings,
          Progress, Athlete Brain, Automation, activity notes, profile icon,
          copies of calendar events you add or edit, coaching links and
          plans, saved connection keys, and Zone2 Group messages. Connection
          keys are encrypted and saved to your account by default so they load
          when you log in on another device; you can keep them on this device
          only or delete them in Settings. Only keys are saved from your
          connected providers, never their activity or fitness history; files
          you upload yourself in Activity files are kept only when you choose
          to upload them. Full provider activity and wellness history is
          requested as needed. You can delete your account and its saved data
          in Settings.
        </>
      }
    >
      <LegalSection title="Your zone2 account">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            To create an account, continue with Gmail or enter an email
            address and password. Sign-in is handled by Better Auth. With
            Gmail, the sign-in happens on Google&apos;s pages and zone2.fyi
            never sees your Google password.
          </li>
          <li>
            Your email, public ID, optional display name, name-search setting,
            and linked sign-in methods are stored in the Supabase tables{" "}
            <code className="font-mono text-[0.9em]">mytempo_auth_users</code>{" "}
            and{" "}
            <code className="font-mono text-[0.9em]">
              mytempo_auth_accounts
            </code>
            . For email and password accounts, only a scrypt password hash is
            stored, never the password itself. For Gmail accounts, the Google
            account ID, email address, and the tokens needed to keep you signed
            in are stored there. Active sign-ins are kept in{" "}
            <code className="font-mono text-[0.9em]">
              mytempo_auth_sessions
            </code>{" "}
            with the browser&apos;s user agent and IP address so sessions can be
            kept secure for up to 30 days.
          </li>
          <li>
            Your app profile (email, public ID, optional display name, and
            name-search setting) is also kept in the Supabase table{" "}
            <code className="font-mono text-[0.9em]">mytempo_accounts</code> so
            synced data, added events, and messages stay linked to your
            account. Email and password accounts also keep a placeholder in
            that table&apos;s old password column instead of the password hash.
            Each account has a unique public ID such as{" "}
            <code className="font-mono text-[0.9em]">Z2-7K3M9Q2P</code>.
          </li>
          <li>
            Your public ID appears in the account menu and Settings. People can
            find you in Messages by public ID. They can find you by display name
            only when you turn on name search. Your email address is never
            shown in Messages or in the public account search.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Data saved to your account">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong>Settings, progress, Athlete Brain, and automation.</strong>{" "}
            When backend sync is on, these four sections save to the Supabase
            table{" "}
            <code className="font-mono text-[0.9em]">mytempo_account_data</code>{" "}
            as JSON. The app keeps a working copy in your browser&apos;s local
            storage. Signing out clears the synced local copy from this device
            and leaves the account copy in the backend.
          </li>
          <li>
            <strong>Profile icon.</strong> When you add a profile icon while
            signed in to a zone2 account, a resized square copy is saved with
            your account in{" "}
            <code className="font-mono text-[0.9em]">mytempo_account_data</code>{" "}
            as an image data URL, so it appears in every browser you sign in
            to. Choosing Remove in Settings deletes the stored copy. Signed-out
            use keeps the icon in this browser only.
          </li>
          <li>
            <strong>Added calendar events.</strong> When you add or edit a
            calendar event through zone2.fyi while signed in to a zone2
            account, a copy of that event is saved in{" "}
            <code className="font-mono text-[0.9em]">
              mytempo_account_events
            </code>
            . Deleting the event through zone2.fyi removes that copy. Full
            activity and wellness history is not copied into the account.
          </li>
          <li>
            <strong>Google Tasks and Google Calendar connections.</strong>{" "}
            When you connect Google Tasks or Google Calendar, the Google access
            and refresh tokens, your chosen Google calendar and task list IDs,
            and your sync time zone are stored encrypted in your session cookie
            and, when you keep keys on your account, in{" "}
            <code className="font-mono text-[0.9em]">
              mytempo_account_connections
            </code>
            . Tasks and Google Calendar events are requested live from Google
            when you open the calendar and are not copied to Supabase. Planned
            training that you sync is created in your Google Calendar with
            private markers so later syncs can update or remove it. Google
            Calendar sync history is stored per account in{" "}
            <code className="font-mono text-[0.9em]">
              mytempo_google_sync
            </code>
            : the last sync result and error text, hashed plan keys, Google
            event IDs, content fingerprints, and dates. Event titles, notes,
            and training details are not stored there. Removing the connection
            deletes the stored tokens and sync history, revokes the Google
            grant, and, for Google Calendar, optionally removes the planned
            training copies zone2.fyi added.
          </li>
          <li>
            <strong>Zone2 Group.</strong> Group names, member public IDs and
            display names, and messages are stored in the Supabase chat tables
            so every group member sees the same conversation. Legacy
            intervals.icu chat members appear by their intervals.icu athlete
            ID and display name.
          </li>
          <li>
            <strong>Coach mode and contacts.</strong> If you use Coach mode or
            accept a coach request, the link between coach and athlete (with
            its pending or accepted status) is stored in{" "}
            <code className="font-mono text-[0.9em]">
              mytempo_coach_athletes
            </code>
            . Planned activities a coach adds to an athlete&apos;s calendar are
            stored in{" "}
            <code className="font-mono text-[0.9em]">
              mytempo_coach_events
            </code>
            , a coach&apos;s workout library in{" "}
            <code className="font-mono text-[0.9em]">
              mytempo_coach_workouts
            </code>
            , and direct messages between an accepted coach and athlete in{" "}
            <code className="font-mono text-[0.9em]">
              mytempo_direct_messages
            </code>
            . An athlete can decline or remove a request, and a coach can
            remove an athlete; removing a link also removes the planned
            activities that coach added. Deleting your account removes these
            rows.
          </li>
          <li>
            <strong>Background automation.</strong> If the app operator has
            configured shared storage (Supabase), automation rules, run state,
            Strava and intervals.icu athlete IDs, and an encrypted copy of your
            session token are stored in{" "}
            <code className="font-mono text-[0.9em]">
              mytempo_automation_accounts
            </code>{" "}
            so rules can run in the background when the site is closed. The
            token uses the same encryption as the session cookie and is
            refreshed by the hourly check. It is removed when you disconnect
            Strava or intervals.icu. Delete all rules, or disconnect, to remove
            the stored row.
          </li>
          <li>
            <strong>Activity files.</strong> When you upload a FIT, GPX, or TCX
            file in Activities → Activity files, the original file and a
            compressed stream blob are stored in the private Supabase Storage
            bucket{" "}
            <code className="font-mono text-[0.9em]">
              mytempo-activity-files
            </code>
            . The workout summary is stored in{" "}
            <code className="font-mono text-[0.9em]">
              mytempo_activity_files
            </code>{" "}
            and daily training-load, fitness, fatigue, and form scores are
            stored in{" "}
            <code className="font-mono text-[0.9em]">
              mytempo_activity_daily
            </code>
            . Only your account can read them. Deleting a file removes its
            stored objects and rows; deleting your account removes all of them.
          </li>
          <li>
            <strong>Activity notes.</strong> A note you add on an activity page
            and its visibility setting are stored in{" "}
            <code className="font-mono text-[0.9em]">
              mytempo_activity_notes
            </code>
            . Notes set to &quot;Only me&quot; are readable by your account
            only. Notes set to &quot;My coach&quot; are also readable by coaches
            whose request you accepted. Name and description edits for Garmin
            activities are stored in the same row. Deleting your account
            removes these rows.
          </li>
          <li>
            All of these account tables have row-level security enabled with no
            public policies. Only the server&apos;s service role key can read
            or write them, and that key never reaches the browser.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Session cookies and browser storage">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            Better Auth signs you in with httpOnly, SameSite=Lax cookies named{" "}
            <code className="font-mono text-[0.9em]">zone2.session_token</code>{" "}
            and{" "}
            <code className="font-mono text-[0.9em]">zone2.session_data</code>{" "}
            (prefixed with <code className="font-mono text-[0.9em]">__Secure-</code>{" "}
            in production). The session cookie lasts up to 30 days. The data
            cookie is a signed cache of your account profile (account ID,
            email, public ID, display name, and name-search setting) that lasts
            up to 12 hours, so most page views do not need a database read.
            Signing out removes both cookies and deletes the session record.
          </li>
          <li>
            An encrypted, httpOnly, SameSite=Lax cookie named{" "}
            <code className="font-mono text-[0.9em]">splitline_session</code>{" "}
            holds the wearable, calendar, and AI credentials you enter: your
            intervals.icu API key and athlete ID, your Garmin Personal API key,
            your Garmin MCP server URL and access token, your AI provider API
            key, base URL, and model name, for Strava the access and refresh
            tokens, athlete ID and name, granted permissions, and connection
            time, for Google Tasks and Google Calendar each connection&apos;s
            separate access and refresh tokens and connection time plus the
            chosen Google calendar ID, task list ID, and sync time zone, and
            your Todoist API token. It also marks a read-only demo session. It
            expires after 30 days or when you sign out.
          </li>
          <li>
            Connection keys (intervals.icu, Garmin, Strava, Google Tasks and
            Google Calendar, Garmin MCP, Todoist, and AI settings) are saved to
            your zone2 account by default, encrypted with AES-256-GCM, in{" "}
            <code className="font-mono text-[0.9em]">
              mytempo_account_connections
            </code>
            . Choosing &ldquo;Only this device&rdquo; in Settings deletes that
            account copy. Only keys are saved there, never provider activities,
            wellness entries, or streams. Removing your last wearable
            connection keeps your zone2 account signed in on this browser.
          </li>
          <li>
            Short-lived encrypted cookies named{" "}
            <code className="font-mono text-[0.9em]">
              splitline_mcp_oauth
            </code>
            ,{" "}
            <code className="font-mono text-[0.9em]">
              splitline_strava_oauth
            </code>
            , and{" "}
            <code className="font-mono text-[0.9em]">
              splitline_google_oauth
            </code>{" "}
            hold pending Garmin MCP, Strava, and Google Tasks or Google Calendar
            browser sign-in state for up to 10 minutes. They are scoped to the
            matching sign-in routes. Gmail sign-in keeps its pending OAuth
            state in a short-lived Better Auth cookie in the same way.
          </li>
          <li>
            Display preferences, Progress history, Athlete Brain notes,
            automation rules, AI chat history, saved activities, imported
            .ics calendar dates, custom metrics for activity files, the device
            workout library, and gear lists are kept in your browser&apos;s
            local storage. Signing out removes the local copy of synced account
            sections, Progress, Athlete Brain, and automation rules from this
            device.
          </li>
          <li>
            If you turn on Offline snapshot in Settings, a read-only copy of
            your latest calendar events, recent activities, and fitness
            summary is saved in your browser&apos;s Cache Storage on this
            device. It is off by default. Turning the setting off or signing
            out removes it. It is never sent to zone2.fyi or another provider.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="What zone2.fyi does not do">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            No server-side copy of your provider activity or wellness history.
            Provider data is requested as needed, while your account keeps only
            app state, synced sections, copies of events you add or edit,
            activity notes you write, coaching plans and messages, and
            activity files you choose to upload yourself in Activity files.
          </li>
          <li>
            No selling of personal data, no ads, and no data brokers. Datasite
            counts page views and respects Do Not Track without creating a
            visitor ID. It receives the page address, page title, referrer,
            browser language, and screen size. Google Analytics runs through
            Google Tag Manager and sets{" "}
            <code className="font-mono text-[0.9em]">_ga</code> cookies.
          </li>
          <li>
            No logging of passwords, API keys, credentials, or health data.
          </li>
          <li>
            Wearable keys and passwords are never placed in a URL, local
            storage, or browser-visible code. Your email is never shown in
            Messages.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="How data moves">
        <p>
          Your browser calls zone2.fyi&apos;s own API routes for account and
          training data, plus the analytics described above and map tiles from
          OpenStreetMap. The server decrypts your session cookie and sends the
          matching key to
          intervals.icu or Garmin Connect for the requested data, or sends
          your Strava access token to Strava to read gear and activities and
          to update the activities that match your rules. It also sends your
          Google tokens to Google to read tasks and calendar events and to
          sync planned training, and your Todoist API token to Todoist to read
          tasks with due dates. The raw keys and tokens stay on the server.
          Account pages and sync routes read and write the Supabase tables
          through the server only. For intervals.icu, fields such as the email
          address are removed before anything reaches the browser. Activity
          route maps load tiles from OpenStreetMap&apos;s tile server, which
          sees your IP address and the map area, but no key or account data.
          When you open an activity, its start coordinates and start time are
          sent to Open-Meteo (open-meteo.com) to load the weather at that time.
          Default avatars load through a same-origin zone2.fyi proxy. Our
          server asks the DiceBear API for the image with a hashed seed, never
          your name or email, so DiceBear does not receive your browser&apos;s
          IP address. A custom profile icon you add stays on this device or
          your zone2 account.
        </p>
      </LegalSection>

      <LegalSection title="Garmin and other providers">
        <p>
          If you connect Garmin, the server exchanges your Garmin Personal API
          key for a short-lived access token and calls Garmin Connect directly.
          That token is kept in memory only and is not stored. Garmin and
          intervals.icu data are requested separately. Activity upload (FIT,
          TCX, GPX, or ZIP) and manual activity entry sent to intervals.icu
          from an activity dialog go only to intervals.icu. Files you upload
          yourself in Activities → Activity files are stored in
          zone2.fyi&apos;s private Supabase Storage bucket and summary tables,
          and are not sent to intervals.icu.
        </p>
        <p>
          If you connect Strava, sign-in happens on strava.com and zone2.fyi
          never sees your Strava password. zone2.fyi asks Strava for
          permission to read your profile, gear, and activities and to update
          your activities. The server reads your Strava gear and recent
          activities, then updates the name, description, and gear of
          activities that match your rules. Every Strava edit adds a short
          &ldquo;edited by zone2.fyi&rdquo; line to the description. Strava
          tokens are stored in your encrypted session cookie and, by default,
          your account connection store. A rule never changes an activity that
          started before the rule was saved. Rules run from your browser, right
          after in-app uploads, and, when shared storage is configured, in the
          background through the Strava webhook and an hourly check (Vercel
          Cron or a Cloudflare Cron Trigger), even when the site is closed.
          zone2.fyi does not keep a server-side copy of your Strava
          activities.
        </p>
        <p>
          If you connect Todoist, zone2.fyi sends your Todoist API token to
          Todoist to read the tasks that have a due date and show them on the
          calendar. Todoist tasks are read-only in zone2.fyi. Your token is
          stored in your encrypted session cookie and, by default, your
          account connection store; removing the connection deletes the
          stored token. COROS, WHOOP, and Apple Health are shown as coming
          soon. They are not connected yet, and this page will describe each
          one before it launches.
        </p>
      </LegalSection>

      <LegalSection title="Google Tasks and Google Calendar (optional)">
        <p>
          When you connect Google Tasks, sign-in happens on Google&apos;s
          pages and zone2.fyi never sees your Google password. zone2.fyi asks
          for permission to read and edit your tasks. When you connect Google
          Calendar, it asks for permission to read your calendar list and to
          read and edit events on your calendars. The server reads tasks with
          due dates and events from your chosen Google Calendar (the primary
          calendar until you choose another) to show them on the calendar. It
          creates, updates, and removes planned training events in your chosen
          Google Calendar that carry private zone2.fyi markers (visible only to
          the app), so your other calendar apps are not changed. Edits and
          deletions you make to those copies in Google Calendar are kept. With
          keys saved to your account, a daily background job syncs planned
          training using the stored time zone. Google refresh tokens are stored
          only in your encrypted session cookie and account connection store,
          and Google&apos;s own privacy terms apply.
        </p>
      </LegalSection>

      <LegalSection title="Garmin MCP (optional)">
        <p>
          When you add a Garmin MCP server, zone2.fyi sends that server URL and
          access token to the server you choose to list its tools and to create
          or schedule workouts you request. For servers with a browser sign-in,
          such as MissingMCP, the sign-in happens on that server&apos;s own page
          and zone2.fyi stores only the access token it returns. The MCP server
          is a separate service with its own privacy practices. Read-only
          servers let the AI Coach read Garmin data. Only tools for the
          athlete&apos;s data, creating workouts, and scheduling workouts are
          offered to the AI Coach.
        </p>
      </LegalSection>

      <LegalSection title="AI Coach (optional)">
        <p>
          When you use the AI Coach, your chat messages and a training
          snapshot are sent to the AI provider you configure. zone2.fyi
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
