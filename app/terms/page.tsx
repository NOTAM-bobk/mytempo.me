import type { Metadata } from "next";
import { LegalPage, LegalSection } from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Terms",
  description:
    "Terms for using mytempo.me, an independent training dashboard for intervals.icu and Garmin.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms"
      currentPath="/terms"
      intro={
        <>
          mytempo.me is an independent training dashboard that connects to your
          own intervals.icu and Garmin accounts. By using the app or connecting
          an account, you agree to these terms. If you do not agree, do not use
          mytempo.me.
        </>
      }
    >
      <LegalSection title="What mytempo.me does">
        <p>
          mytempo.me reads calendar events, activities, fitness, wellness, and
          training-zone data from intervals.icu and, when you connect it,
          Garmin. It can also send changes you make back to intervals.icu, such
          as creating, editing, rescheduling, or deleting planned events, and
          upload activity files. Optional features let you connect a Garmin MCP
          server and your own AI provider, add planned workouts to your
          intervals.icu calendar, send workouts to Garmin Connect, and keep a
          read-only offline snapshot on your device. mytempo.me is not
          affiliated with or endorsed by intervals.icu, Garmin, or any other
          provider.
        </p>
      </LegalSection>

      <LegalSection title="Your accounts and keys">
        <p>
          You need your own accounts and API keys to use mytempo.me, and you are
          responsible for keeping those keys accurate and authorized. mytempo.me
          does not manage your intervals.icu or Garmin accounts. If a key is
          invalid, missing permissions, or revoked, requests will fail and you
          will need to reconnect. Signing out clears the{" "}
          <code className="font-mono text-[0.9em]">splitline_session</code>{" "}
          cookie from your browser.
        </p>
      </LegalSection>

      <LegalSection title="Acceptable use">
        <p>
          Use mytempo.me only with your own accounts or accounts you are allowed
          to access. Do not try to reach other people&apos;s data, bypass rate
          limits or security controls, disrupt the service, or use mytempo.me in
          a way that breaks the terms of the providers you connect.
        </p>
      </LegalSection>

      <LegalSection title="Third-party services">
        <p>
          intervals.icu, Garmin Connect, OpenStreetMap, any Garmin MCP server
          you add, and any AI provider you configure are separate services with
          their own terms and privacy practices. mytempo.me sends requests to
          them only as needed to provide the features you use, as described on
          the Privacy page. Your use of those services is between you and them.
        </p>
      </LegalSection>

      <LegalSection title="No medical or coaching advice">
        <p>
          mytempo.me shows training metrics, recovery trends, race predictions,
          and AI responses for information only. It is not a medical device and
          does not provide medical, health, or professional coaching advice.
          Values can be wrong, incomplete, or delayed. Use your own judgment
          and talk to a qualified professional for medical or training
          decisions.
        </p>
      </LegalSection>

      <LegalSection title="Availability and changes">
        <p>
          mytempo.me is provided as-is, without warranties of any kind.
          Features, supported providers, and these terms may change. Data comes
          from third-party APIs that can change, rate-limit, or go offline, so
          the app may be unavailable or show incomplete data at times.
        </p>
      </LegalSection>

      <LegalSection title="Limitation of liability">
        <p>
          To the fullest extent permitted by law, mytempo.me and its maintainers
          are not liable for indirect, incidental, or consequential damages, or
          for lost data, missed training, or decisions made from the app.
          Nothing in these terms limits rights that cannot be limited by law.
        </p>
      </LegalSection>

      <LegalSection title="Ending use">
        <p>
          You can stop using mytempo.me at any time by signing out. There is no
          mytempo.me database and no server-side account to delete; display
          preferences stay in your browser&apos;s local storage until you clear
          the site data. Signing out clears any saved offline snapshot.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
