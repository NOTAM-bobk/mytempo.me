import Link from "next/link";
import { EmptyStage } from "@/components/app/empty-stage";
import { PageHeading } from "@/components/app/page-heading";
import { buttonClassName } from "@/components/ui/button";

const PROVIDER_COPY = {
  intervals: {
    name: "intervals.icu",
    body: "This page reads your calendar, activities, and fitness from intervals.icu. Connect it in Settings to fill this page.",
  },
  garmin: {
    name: "Garmin Connect",
    body: "This page reads sleep, HRV, steps, and activities from Garmin Connect. Connect it in Settings to fill this page.",
  },
  wearable: {
    name: "a wearable",
    body: "This page builds on your training data. Connect intervals.icu or Garmin Connect in Settings to fill this page.",
  },
} as const;

/**
 * Shown in place of a page whose data source is not connected yet, so every
 * sidebar page opens for every connection type instead of redirecting away.
 */
export function ConnectRequired({
  title,
  provider,
}: {
  title: string;
  provider: keyof typeof PROVIDER_COPY;
}) {
  const copy = PROVIDER_COPY[provider];
  return (
    <div className="space-y-5">
      <PageHeading title={title} />
      <EmptyStage
        label="Not connected yet"
        title={`Connect ${copy.name} to use ${title}`}
        body={copy.body}
      >
        <Link href="/settings#connections-heading" className={buttonClassName()}>
          Open Settings
        </Link>
      </EmptyStage>
    </div>
  );
}
