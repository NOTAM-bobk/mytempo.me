import type { Metadata } from "next";
import { LegalPage, LegalSection } from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Security",
  description: "How mytempo.me protects your keys and training data.",
  alternates: { canonical: "/security" },
};

export default function SecurityPage() {
  return (
    <LegalPage
      title="Security"
      currentPath="/security"
      intro={
        <>
          mytempo.me is built to hold as little as possible. Keys stay on the
          server, and browser storage is limited to encrypted session cookies,
          display preferences, and an optional read-only offline snapshot.
        </>
      }
    >
      <LegalSection title="Keys stay on the server">
        <p>
          Your browser calls only mytempo.me&apos;s own same-origin API routes.
          API keys are kept in an encrypted, httpOnly session cookie; raw keys
          are never sent back to the browser, placed in URLs, or written to
          local storage. Inside those routes, the server decrypts the session
          only as needed to call intervals.icu, Garmin, your Garmin MCP server,
          or your AI provider.
        </p>
      </LegalSection>

      <LegalSection title="Encrypted session cookies">
        <p>
          The <code className="font-mono text-[0.9em]">splitline_session</code>{" "}
          cookie is encrypted with AES-256-GCM and marked httpOnly,
          SameSite=Lax, and Secure in production. It expires after 30 days or
          when you sign out. The short-lived{" "}
          <code className="font-mono text-[0.9em]">splitline_mcp_oauth</code>{" "}
          cookie uses the same encryption and flags, expires after 10 minutes,
          and is scoped to the Garmin MCP OAuth routes. In production,
          encryption uses a private session secret of at least 32 characters.
          Changing that secret invalidates existing sessions, so you will need
          to reconnect.
        </p>
      </LegalSection>

      <LegalSection title="Safe writes and limits">
        <p>
          Edits to planned events go through mytempo.me&apos;s same-origin proxy
          with strict request schemas, rate limits, and a 16 KB body limit.
          Responses are sanitized with the same allowlist used for reads. When
          you connect Garmin, the server exchanges your Garmin Personal API key
          for a short-lived access token and calls Garmin Connect directly;
          that token is kept in memory only and is not stored. When the AI
          assistant prepares a workout change, nothing is sent until you
          confirm the action in the chat. Confirmed actions go through a
          same-origin route with the same request limits.
        </p>
      </LegalSection>

      <LegalSection title="Offline snapshot">
        <p>
          Offline snapshot is off by default. When you turn it on, a
          read-only summary of your latest calendar and fitness data is kept
          in a separate Cache Storage bucket on your device. It never includes
          API keys or session cookies, and it is not sent anywhere. The
          service worker shows it only on a failed offline navigation, as
          plain HTML with no scripts and a strict content security policy.
          Turning the setting off or signing out clears the snapshot.
        </p>
      </LegalSection>

      <LegalSection title="No database, no tracking">
        <p>
          mytempo.me has no database and keeps no server-side copy of activities
          or wellness data. There are no analytics, trackers, ads, or
          third-party scripts. API keys, credentials, and health data are not
          logged, and display preferences stay in your browser&apos;s local
          storage.
        </p>
      </LegalSection>

      <LegalSection title="Third-party services">
        <p>
          intervals.icu and Garmin data are requested separately. Route maps
          load tile images directly from OpenStreetMap&apos;s tile server, which
          sees your IP address and the map area. If you use the optional AI
          assistant, your messages and a training snapshot go to the AI
          provider and base URL you configure. If you add a Garmin MCP server,
          requests go to that server. Each service has its own privacy and
          security practices.
        </p>
      </LegalSection>

      <LegalSection title="Scope">
        <p>
          This page describes how mytempo.me is built, not a guarantee against
          every risk. Your device, browser extensions, hosting provider, and
          the third-party services you connect also affect your security.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
