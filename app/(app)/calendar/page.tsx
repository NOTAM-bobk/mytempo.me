import type { Metadata } from "next";
import { ConnectRequired } from "@/components/app/connect-required";
import { CalendarView } from "@/components/calendar/calendar-view";
import { providersFromSession } from "@/lib/providers";
import { requireSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Calendar",
};

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ upload?: string | string[] }>;
}) {
  const [session, params] = await Promise.all([requireSession(), searchParams]);
  const providers = providersFromSession(session);
  const account = session.account ?? null;
  // A zone2 account without a wearable still gets a calendar: planned
  // activities from accepted coaches show there. Without intervals.icu,
  // Garmin, or an account there is nothing to show yet.
  if (!providers.intervals && !providers.garmin && !account) {
    return <ConnectRequired title="Calendar" provider="wearable" />;
  }
  const upload = params.upload;
  const initialUploadOpen =
    upload === "1" || (Array.isArray(upload) && upload.includes("1"));
  const coachEnabled = Boolean(account) && session.demo !== true;

  return (
    <CalendarView
      providers={providers}
      initialUploadOpen={initialUploadOpen}
      coachEnabled={coachEnabled}
    />
  );
}
