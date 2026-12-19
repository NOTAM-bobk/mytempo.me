import type { Metadata } from "next";
import {
  SessionDetailsView,
  SessionPicker,
} from "@/components/dashboard/session-details-view";
import { isValidActivityId } from "@/lib/activity-id";
import { requireIntervalsSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Session details",
};

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function SessionDetailsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireIntervalsSession();
  const params = await searchParams;
  const id = firstParam(params.id);

  if (id && isValidActivityId(id)) {
    return <SessionDetailsView key={id} activityId={id} />;
  }
  return <SessionPicker />;
}
