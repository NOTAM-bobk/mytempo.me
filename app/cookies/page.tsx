import type { Metadata } from "next";
import { LegalPage, LegalSection } from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Cookies",
  description: "How mytempo.me uses cookies and local storage.",
  alternates: { canonical: "/cookies" },
};

export default function CookiesPage() {
  return (
    <LegalPage
      title="Cookies"
      currentPath="/cookies"
      intro={
        <>
          mytempo.me keeps browser storage small. It sets only the necessary
          cookies described below, and there is no mytempo.me database or
          analytics, advertising, or tracking cookies.
        </>
      }
    >
      <LegalSection title="The session cookie">
        <p>
          When you connect an account, mytempo.me sets a necessary cookie named{" "}
          <code className="font-mono text-[0.9em]">splitline_session</code>. It
          is encrypted with AES-256-GCM and marked httpOnly, SameSite=Lax, and
          Secure in production. It expires after 30 days or when you sign out.
          It holds the credentials you enter: your intervals.icu API key and
          athlete ID, your Garmin Personal API key, your Garmin MCP server URL
          and access token, and your AI provider API key, base URL, and model
          name. The cookie is set and read by mytempo.me&apos;s server; browser
          code cannot read it.
        </p>
      </LegalSection>

      <LegalSection title="The Garmin MCP sign-in cookie">
        <p>
          When you start a browser sign-in for a Garmin MCP server, mytempo.me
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
          calendar view, calendar display toggles, and sidebar state. They
          contain no training data or API keys. Clearing site data removes
          them.
        </p>
      </LegalSection>

      <LegalSection title="Third-party connections">
        <p>
          Garmin MCP servers that use a browser sign-in handle that sign-in on
          their own page; mytempo.me stores only the access token the server
          returns, inside your encrypted session cookie. When an activity route
          map is shown, tile images load from OpenStreetMap&apos;s tile server.
          That request does not include your mytempo.me cookie, but OpenStreetMap
          sees your IP address and the map area. Requests to intervals.icu,
          Garmin, your Garmin MCP server, and your AI provider are made by
          mytempo.me&apos;s server, so they do not set cookies in your browser
          through mytempo.me.
        </p>
      </LegalSection>

      <LegalSection title="Managing cookies">
        <p>
          Sign out to remove the session cookie, or clear mytempo.me&apos;s
          cookies and local storage from your browser settings at any time.
          Clearing the session cookie signs you out, and you will need to enter
          your keys again.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
