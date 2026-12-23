import type { Metadata } from "next";
import { shareMetadata } from "@/lib/content/site";
import { LegalPage, LegalSection } from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Security",
  description:
    "How zone2.fyi protects your training data: connection keys encrypted with AES-256-GCM, kept on the server, and stored in httpOnly session cookies.",
  alternates: { canonical: "/security" },
  ...shareMetadata({
    title: "Security · zone2.fyi",
    description:
      "How zone2.fyi protects your training data: connection keys encrypted with AES-256-GCM, kept on the server, and stored in httpOnly session cookies.",
    path: "/security",
  }),
};

export default function SecurityPage() {
  return (
    <LegalPage
      title="Security"
      currentPath="/security"
      intro={
        <>
          zone2.fyi is built to hold as little as possible. Keys stay on the
          server, and browser storage is limited to encrypted session cookies,
          display preferences, and an optional read-only offline snapshot.
        </>
      }
    >
      <LegalSection title="Keys stay on the server">
        <p>
          Your browser calls only zone2.fyi&apos;s own same-origin API routes.
          API keys are kept in an encrypted, httpOnly cookie and, by default,
          also in your account encrypted with AES-256-GCM; raw keys are never
          sent back to the browser, placed in URLs, or written to local
          storage. Only keys are saved, never provider activities or fitness
          data. Activity files you upload yourself in Activity files are kept
          privately and removed with the file or your account. You can choose
          this-device-only storage, delete saved keys, or delete your account
          in Settings. Inside the API routes, the server decrypts
          keys only as needed to call intervals.icu, Garmin, your Garmin MCP
          server, or your AI provider.
        </p>
      </LegalSection>

      <LegalSection title="Signed-in sessions and cookies">
        <p>
          Account sign-in uses Better Auth. Its session and profile-cache
          cookies, <code className="font-mono text-[0.9em]">zone2.session_token</code>{" "}
          and{" "}
          <code className="font-mono text-[0.9em]">zone2.session_data</code>{" "}
          (prefixed with <code className="font-mono text-[0.9em]">__Secure-</code>{" "}
          in production), are signed, httpOnly, SameSite=Lax, and Secure in
          production. Passwords are hashed with scrypt before storage, and
          Google sign-in tokens stay server-side in Supabase. Signing out
          deletes your session record and clears these cookies in that browser
          right away; another browser that still holds a cached session can
          stay signed in for up to 12 hours until the cache expires. The{" "}
          <code className="font-mono text-[0.9em]">splitline_session</code>{" "}
          cookie that holds wearable credentials is encrypted with AES-256-GCM
          and marked httpOnly, SameSite=Lax, and Secure in production. It
          expires after 30 days or when you sign out. The short-lived{" "}
          <code className="font-mono text-[0.9em]">splitline_mcp_oauth</code>{" "}
          cookie uses the same encryption and flags, expires after 10 minutes,
          and is scoped to the Garmin MCP OAuth routes. In production,
          encryption and signing use secrets of at least 32 characters.
          Changing a secret invalidates existing sessions, so you will need to
          sign in or reconnect again.
        </p>
      </LegalSection>

      <LegalSection title="Safe writes and limits">
        <p>
          Edits to planned events go through zone2.fyi&apos;s same-origin proxy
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

      <LegalSection title="Backend storage and no tracking">
        <p>
          When configured, Supabase stores zone2 accounts and sign-in records
          (Better Auth users, active sessions, and linked email/password or
          Google sign-in methods; email accounts keep only a scrypt password
          hash), the app profile table{" "}
          <code className="font-mono text-[0.9em]">mytempo_accounts</code> (email,
          public ID, optional display name and name-search setting), synced
          settings, Progress, Athlete Brain, Automation, copies of calendar
          events you add or edit, Zone2 Group chat, and any activity files you
          upload in Activity files (original file and stream blob in the
          private Supabase Storage bucket{" "}
          <code className="font-mono text-[0.9em]">mytempo-activity-files</code>,
          summary and daily fitness rows in Postgres). Those tables have
          row-level security with no public policies and are reached only by
          the server using a service role key that never reaches the browser.
          Connection keys are encrypted separately in{" "}
          <code className="font-mono text-[0.9em]">
            mytempo_account_connections
          </code>{" "}
          (or stay only in the encrypted cookie when this-device-only storage
          is chosen), and provider activity and wellness history is not copied
          to the account. If you turn on background automation, an encrypted
          session copy is stored with your automation rules. There are no
          analytics, trackers, ads, or third-party scripts. Passwords, API
          keys, credentials, and health data are not logged.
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
          This page describes how zone2.fyi is built, not a guarantee against
          every risk. Your device, browser extensions, hosting provider, and
          the third-party services you connect also affect your security.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
