import type { Metadata } from "next";
import { ConnectRequired } from "@/components/app/connect-required";
import { ActivitiesView } from "@/components/activities/activities-view";
import { ActivityFilesTabs } from "@/components/activities/activity-files-tabs";
import {
  isValidDateKey,
  MAX_DATE_KEY,
  MIN_DATE_KEY,
} from "@/lib/date-keys";
import { requireSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Activities",
};

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function ActivitiesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [session, params] = await Promise.all([requireSession(), searchParams]);
  const hasTrainingData = Boolean(
    session.demo || (session.apiKey && session.athleteId) || session.garminApiKey,
  );
  const rawFrom = firstParam(params.from);
  const rawTo = firstParam(params.to);
  let initialCustomRange: { from: string; to: string } | null = null;

  if (
    rawFrom &&
    rawTo &&
    isValidDateKey(rawFrom) &&
    isValidDateKey(rawTo) &&
    rawFrom >= MIN_DATE_KEY &&
    rawFrom <= MAX_DATE_KEY &&
    rawTo >= MIN_DATE_KEY &&
    rawTo <= MAX_DATE_KEY
  ) {
    initialCustomRange =
      rawFrom <= rawTo
        ? { from: rawFrom, to: rawTo }
        : { from: rawTo, to: rawFrom };
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      {hasTrainingData ? (
        <ActivitiesView
          tabs={<ActivityFilesTabs inline />}
          initialCustomRange={initialCustomRange}
        />
      ) : (
        <>
          <ActivityFilesTabs />
          <ConnectRequired title="Activities" provider="wearable" />
        </>
      )}
    </div>
  );
}
