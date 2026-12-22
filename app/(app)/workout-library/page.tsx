import type { Metadata } from "next";
import { CoachModeGate } from "@/components/coach/coach-mode-gate";
import { CoachWorkoutLibrary } from "@/components/coach/coach-workout-library";
import { providersFromSession } from "@/lib/providers";
import { requireSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Workout library",
};

export default async function WorkoutLibraryPage() {
  const session = await requireSession();
  return (
    <CoachModeGate account={session.account ?? null}>
      <CoachWorkoutLibrary providers={providersFromSession(session)} />
    </CoachModeGate>
  );
}
