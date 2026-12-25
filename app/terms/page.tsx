import type { Metadata } from "next";
import Link from "next/link";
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
          own intervals.icu, Garmin Connect, Strava, Google, and Todoist
          accounts when you choose to connect them. By using the app or
          connecting an account, you agree to these terms. If you do not agree,
          do not use zone2.fyi.
        </>
      }
    >
      <LegalSection title="What zone2.fyi does">
        <p>
          zone2.fyi reads calendar events, activities, fitness, wellness, and
          training-zone data from intervals.icu and, when you connect it,
          Garmin Connect. It can also send changes you make back to
          intervals.icu, such as creating, editing, rescheduling, or deleting
          planned events, and upload activity files. Optional features let you
          connect Strava for automation rules, Google Tasks, Google Calendar,
          and Todoist for calendar and task items, a Garmin MCP server, and
          your own AI provider. They also let you add planned workouts to your
          intervals.icu calendar, send workouts to Garmin Connect, build
          workouts in a shared library, keep activity notes and saved
          activities, use Coach mode to plan activities for athletes and
          message them, and keep a read-only offline snapshot on your device.
          zone2.fyi is not affiliated with or endorsed by intervals.icu,
          Garmin, Strava, Google, Todoist, or any other provider.
        </p>
      </LegalSection>

      <LegalSection title="Your accounts and keys">
        <p>
          You create a zone2 account with email and password or by continuing
          with Gmail, then connect your own wearable, calendar, and AI provider
          accounts to load data. If you continue with Gmail or connect Google
          Tasks or Google Calendar, Google&apos;s own terms and privacy policy
          apply. Strava, Todoist, intervals.icu, and Garmin have their own terms
          too. You are responsible for keeping your zone2 sign-in details and
          any keys accurate and authorized. zone2.fyi does not manage your
          intervals.icu, Garmin, Strava, Google, or Todoist accounts. If a key
          is invalid, missing permissions, or revoked, requests will fail and
          you will need to reconnect. Connection keys are encrypted and saved
          to your account by default so they load when you sign in on another
          device; you can choose &ldquo;Only this device&rdquo; in Settings or
          delete saved keys there. Keep your zone2 password private; you are
          responsible for activity under your account. Signing out clears the
          zone2 sign-in cookies, the{" "}
          <code className="font-mono text-[0.9em]">splitline_session</code>{" "}
          cookie, and the synced local copy from your browser. Deleting your
          account in Settings removes the data saved with it. The{" "}
          <Link href="/privacy">Privacy policy</Link> describes what is stored.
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

      <LegalSection title="Coach mode and messages">
        <p>
          Coach mode lets a coach add athletes by public ID or public name and
          send a request. An athlete must accept the request before the coach
          can plan activities on the athlete&apos;s calendar. Planned
          activities from a coach show as coming from that coach, and the
          athlete cannot edit them there. An athlete can decline or remove a
          request, and a coach can remove an athlete; removing a link also
          removes the planned activities that coach added. Messages, including
          Zone2 Group chats and direct messages between accepted coaches and
          athletes, are stored so the people in the conversation can read them.
          Do not use Messages or Coach mode to harass, spam, or share content
          you do not have the right to share. You are responsible for the
          notes, messages, and planned activities you add.
        </p>
      </LegalSection>

      <LegalSection title="Third-party services">
        <p>
          Google (for Gmail sign-in, Google Tasks, and Google Calendar),
          intervals.icu, Garmin Connect, Strava, Todoist, OpenStreetMap,
          Open-Meteo, DiceBear, Supabase, any Garmin MCP server you add, and any
          AI provider or search provider you or the operator configure are
          separate services with their own terms and privacy practices.
          zone2.fyi sends requests to them only as needed to provide the
          features you use, as described on the{" "}
          <Link href="/privacy">Privacy page</Link>. Your use of those services is
          between you and them.
        </p>
      </LegalSection>

      <LegalSection title="No medical or coaching advice">
        <p>
          zone2.fyi shows training metrics, recovery trends, race predictions,
          and AI responses for information only. It is not a medical device and
          does not provide medical, health, or professional coaching advice.
          Values can be wrong, incomplete, or delayed. Coach mode is a planning
          and messaging tool between a coach and an athlete who choose to
          connect; zone2.fyi does not provide coaching services. Use your own
          judgment and talk to a qualified professional for medical or training
          decisions.
        </p>
      </LegalSection>

      <LegalSection title="Availability and changes">
        <p>
          zone2.fyi is provided as-is, without warranties of any kind.
          Features, supported providers, and these terms may change. When we
          make a change, we update the date at the top of this page. Data comes
          from third-party APIs that can change, rate-limit, or go offline, so
          the app may be unavailable or show incomplete data at times.
        </p>
      </LegalSection>

      <LegalSection title="Limitation of liability">
        <p>
          To the fullest extent permitted by law, zone2.fyi and its owner are
          not liable for indirect, incidental, or consequential damages, or for
          lost data, missed training, or decisions made from the app. Nothing
          in these terms limits rights that cannot be limited by law.
        </p>
      </LegalSection>

      <LegalSection title="Ending use">
        <p>
          You can stop using zone2.fyi at any time by signing out. Signing out
          removes the sign-in cookies, the encrypted connection cookie for this
          browser, the synced local copy, saved activities and other
          device-only lists, and any saved offline snapshot from this device.
          Your zone2 account and the data saved to the backend (settings,
          Progress, Athlete Brain, Automation, added calendar event copies,
          activity notes, saved connection keys, coaching links and plans,
          Zone2 Group messages, and uploaded activity files) stay in the
          database until you delete the related item, remove the connection, or
          delete your account. Deleting your account in Settings also removes
          its stored connection keys and uploaded activity files.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
