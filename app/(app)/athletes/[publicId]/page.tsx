import type { Metadata } from "next";
import { AthleteDetail } from "@/components/coach/athlete-detail";
import { CoachModeGate } from "@/components/coach/coach-mode-gate";
import { normalizePublicId } from "@/lib/account/rules";
import { requireSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Athlete",
};

export default async function AthleteDetailPage({
  params,
}: {
  params: Promise<{ publicId: string }>;
}) {
  const [session, { publicId }] = await Promise.all([
    requireSession(),
    params,
  ]);
  return (
    <CoachModeGate account={session.account ?? null}>
      <AthleteDetail athletePublicId={normalizePublicId(publicId)} />
    </CoachModeGate>
  );
}
