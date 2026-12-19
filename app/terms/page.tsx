import type { Metadata } from "next";
import { LegalPage, LegalSection } from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Terms",
  description:
    "Terms for using Splitline, an independent training dashboard for intervals.icu and Garmin.",
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms"
      currentPath="/terms"
      intro={
        <>
          Splitline is an independent training dashboard that connects to your
          own intervals.icu and Garmin accounts. By using the app or connecting
          an account, you agree to these terms. If you do not agree, do not use
          Splitline.
        </>
      }
    >
      <LegalSection title="What Splitline does">
        <p>
          Splitline reads calendar events, activities, fitness, wellness, and
          training-zone data from intervals.icu and, when you connect it,
          Garmin. It can also send changes you make back to intervals.icu, such
          as creating, editing, rescheduling, or deleting planned events.
          Optional features let you connect a Garmin MCP server and your own AI
          provider. Splitline is not affiliated with or endorsed by
          intervals.icu, Garmin, or any other provider.
        </p>
      </LegalSection>

      <LegalSection title="Your accounts and keys">
        <p>
          You need your own accounts and API keys to use Splitline, and you are
          responsible for keeping those keys accurate and authorized. Splitline
          does not manage your intervals.icu or Garmin accounts. If a key is
          invalid, missing permissions, or revoked, requests will fail and you
          will need to reconnect. Signing out clears the{" "}
          <code className="font-mono text-[0.9em]">splitline_session</code>{" "}
          cookie from your browser.
        </p>
      </LegalSection>

      <LegalSection title="Acceptable use">
        <p>
          Use Splitline only with your own accounts or accounts you are allowed
          to access. Do not try to reach other people&apos;s data, bypass rate
          limits or security controls, disrupt the service, or use Splitline in
          a way that breaks the terms of the providers you connect.
        </p>
      </LegalSection>

      <LegalSection title="Third-party services">
        <p>
          intervals.icu, Garmin Connect, OpenStreetMap, any Garmin MCP server
          you add, and any AI provider you configure are separate services with
          their own terms and privacy practices. Splitline sends requests to
          them only as needed to provide the features you use, as described on
          the Privacy page. Your use of those services is between you and them.
        </p>
      </LegalSection>

      <LegalSection title="No medical or coaching advice">
        <p>
          Splitline shows training metrics, recovery trends, race predictions,
          and AI responses for information only. It is not a medical device and
          does not provide medical, health, or professional coaching advice.
          Values can be wrong, incomplete, or delayed. Use your own judgment
          and talk to a qualified professional for medical or training
          decisions.
        </p>
      </LegalSection>

      <LegalSection title="Availability and changes">
        <p>
          Splitline is provided as-is, without warranties of any kind.
          Features, supported providers, and these terms may change. Data comes
          from third-party APIs that can change, rate-limit, or go offline, so
          the app may be unavailable or show incomplete data at times.
        </p>
      </LegalSection>

      <LegalSection title="Limitation of liability">
        <p>
          To the fullest extent permitted by law, Splitline and its maintainers
          are not liable for indirect, incidental, or consequential damages, or
          for lost data, missed training, or decisions made from the app.
          Nothing in these terms limits rights that cannot be limited by law.
        </p>
      </LegalSection>

      <LegalSection title="Ending use">
        <p>
          You can stop using Splitline at any time by signing out. There is no
          Splitline database and no server-side account to delete; display
          preferences stay in your browser&apos;s local storage until you clear
          the site data.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
