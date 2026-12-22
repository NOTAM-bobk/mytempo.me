import type { Metadata } from "next";
import { ConnectRequired } from "@/components/app/connect-required";
import { CalendarView } from "@/components/calendar/calendar-view";
import { providersFromSession } from "@/lib/providers";
import { readTrainingDataSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Calendar",
};

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ upload?: string | string[] }>;
}) {
  const [session, params] = await Promise.all([
    readTrainingDataSession(),
    searchParams,
  ]);
  if (!session) return <ConnectRequired title="Calendar" provider="wearable" />;
  const upload = params.upload;
  const initialUploadOpen =
    upload === "1" || (Array.isArray(upload) && upload.includes("1"));

  return (
    <CalendarView
      providers={providersFromSession(session)}
      initialUploadOpen={initialUploadOpen}
    />
  );
}
