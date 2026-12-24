import type { Metadata } from "next";
import { shareMetadata } from "@/lib/content/site";
import { LegalPage, LegalSection } from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Terms",
  description:
    "Terms for using zone2.fyi, an independent training dashboard for intervals.icu, Garmin Connect, and Strava. Not medical or coaching advice.",
  alternates: { canonical: "/terms" },
  ...shareMetadata({
    title: "Terms · zone2.fyi",
    description:
      "Terms for using zone2.fyi, an independent training dashboard for intervals.icu, Garmin Connect, and Strava. Not medical or coaching advice.",
    path: "/terms",
  }),
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms"
      currentPath="/terms"
      intro={
        <>
          zone2.fyi is an independent training dashboard that connects to your
          own intervals.icu and Garmin accounts. By using the app or connecting
          an account, you agree to these terms. If you do not agree, do not use
          zone2.fyi.
        </>
      }
    >
      <LegalSection title="What zone2.fyi does">
        <p>
          zone2.fyi reads calendar events, activities, fitness, wellness, and
          training-zone data from intervals.icu and, when you connect it,
          Garmin. It can also send changes you make back to intervals.icu, such
          as creating, editing, rescheduling, or deleting planned events, and
          upload activity files. Optional features let you connect a Garmin MCP
          server and your own AI provider, add planned workouts to your
          intervals.icu calendar, send workouts to Garmin Connect, and keep a
          read-only offline snapshot on your device. zone2.fyi is not
          affiliated with or endorsed by intervals.icu, Garmin, or any other
          provider.
        </p>
      </LegalSection>

      <LegalSection title="Your accounts and keys">
        <p>
          You create a zone2 account with email and password or by continuing
          with Gmail, then connect your own wearable and AI provider accounts
          to load data. If you continue with Gmail, Google&apos;s own terms and
          privacy policy apply to your Google account. You are responsible for
          keeping your zone2 sign-in details and any keys accurate and
          authorized. zone2.fyi does not manage your intervals.icu, Garmin, or
          Strava accounts. If a key is invalid, missing permissions, or
          revoked, requests will fail and you will need to reconnect. Keep your
          zone2 password private; you are responsible for activity under your
          account. Signing out clears the zone2 sign-in cookies and the{" "}
          <code className="font-mono text-[0.9em]">splitline_session</code>{" "}
          cookie from your browser.
        </p>
      </LegalSection>

      <LegalSection title="Acceptable use">
        <p>
          Use zone2.fyi only with your own accounts or accounts you are allowed
          to access. Do not try to reach other people&apos;s data, bypass rate
          limits or security controls, disrupt the service, or use zone2.fyi in
          a way that breaks the terms of the providers you connect.
        </p>
      </LegalSection>

      <LegalSection title="Third-party services">
        <p>
          Google (for Gmail sign-in), intervals.icu, Garmin Connect, Strava,
          OpenStreetMap, Supabase, any Garmin MCP server you add, and any AI
          provider you configure are separate services with their own terms
          and privacy practices. zone2.fyi
          sends requests to them only as needed to provide the features you
          use, as described on the Privacy page. Your use of those services is
          between you and them.
        </p>
      </LegalSection>

      <LegalSection title="No medical or coaching advice">
        <p>
          zone2.fyi shows training metrics, recovery trends, race predictions,
          and AI responses for information only. It is not a medical device and
          does not provide medical, health, or professional coaching advice.
          Values can be wrong, incomplete, or delayed. Use your own judgment
          and talk to a qualified professional for medical or training
          decisions.
        </p>
      </LegalSection>

      <LegalSection title="Availability and changes">
        <p>
          zone2.fyi is provided as-is, without warranties of any kind.
          Features, supported providers, and these terms may change. Data comes
          from third-party APIs that can change, rate-limit, or go offline, so
          the app may be unavailable or show incomplete data at times.
        </p>
      </LegalSection>

      <LegalSection title="Limitation of liability">
        <p>
          To the fullest extent permitted by law, zone2.fyi and its maintainers
          are not liable for indirect, incidental, or consequential damages, or
          for lost data, missed training, or decisions made from the app.
          Nothing in these terms limits rights that cannot be limited by law.
        </p>
      </LegalSection>

      <LegalSection title="Ending use">
        <p>
          You can stop using zone2.fyi at any time by signing out. Signing out
          removes the sign-in cookies, wearable connections for this browser,
          the synced local copy, and any saved offline snapshot from this
          device. Your zone2 account and the data saved to the backend
          (settings, Progress, Athlete Brain, Automation, added calendar
          event copies, and Zone2 Group messages) stay in the database until
          the account is removed.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
