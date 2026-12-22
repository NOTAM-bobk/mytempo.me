import type { Metadata } from "next";
import { LegalPage, LegalSection } from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Cookies",
  description: "How zone2.fyi uses cookies and local storage.",
  alternates: { canonical: "/cookies" },
};

export default function CookiesPage() {
  return (
    <LegalPage
      title="Cookies"
      currentPath="/cookies"
      intro={
        <>
          zone2.fyi keeps browser storage small. It sets only the necessary
          cookies described below, and there is no zone2.fyi database or
          analytics, advertising, or tracking cookies.
        </>
      }
    >
      <LegalSection title="The session cookie">
        <p>
          When you connect an account, zone2.fyi sets a necessary cookie named{" "}
          <code className="font-mono text-[0.9em]">splitline_session</code>. It
          is encrypted with AES-256-GCM and marked httpOnly, SameSite=Lax, and
          Secure in production. It expires after 30 days or when you sign out.
          It holds the credentials you enter: your intervals.icu API key and
          athlete ID, your Garmin Personal API key, your Garmin MCP server URL
          and access token, and your AI provider API key, base URL, and model
          name. The cookie is set and read by zone2.fyi&apos;s server; browser
          code cannot read it.
        </p>
      </LegalSection>

      <LegalSection title="The Garmin MCP sign-in cookie">
        <p>
          When you start a browser sign-in for a Garmin MCP server, zone2.fyi
          sets a second short-lived cookie named{" "}
          <code className="font-mono text-[0.9em]">splitline_mcp_oauth</code>.
          It is encrypted with AES-256-GCM, httpOnly, SameSite=Lax, and Secure
          in production. It is scoped to{" "}
          <code className="font-mono text-[0.9em]">/api/garmin-mcp/oauth</code>{" "}
          and expires after 10 minutes. It holds the pending OAuth request
          state, PKCE verifier, and client registration for that sign-in.
        </p>
      </LegalSection>

      <LegalSection title="Local storage preferences">
        <p>
          Display preferences stay in your browser&apos;s local storage, not in
          cookies. They include units, theme, accent color, week start, default
          calendar view, calendar display toggles, sidebar state, and the
          Offline snapshot switch. They contain no training data or API keys.
          Clearing site data removes them.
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
          returns, inside your encrypted session cookie. When an activity route
          map is shown, tile images load from OpenStreetMap&apos;s tile server.
          That request does not include your zone2.fyi cookie, but OpenStreetMap
          sees your IP address and the map area. Requests to intervals.icu,
          Garmin, your Garmin MCP server, and your AI provider are made by
          zone2.fyi&apos;s server, so they do not set cookies in your browser
          through zone2.fyi.
        </p>
      </LegalSection>

      <LegalSection title="Managing cookies">
        <p>
          Sign out to remove the session cookie and any saved offline
          snapshot, or clear zone2.fyi&apos;s cookies, local storage, and
          site data from your browser settings at any time. Clearing the
          session cookie signs you out, and you will need to enter your keys
          again.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
