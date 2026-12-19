import type { Metadata } from "next";
import { WorkoutPlanner } from "@/components/planning/workout-planner";
import { providersFromSession } from "@/lib/providers";
import { requireSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Planning",
};

export default async function PlanningPage() {
  const session = await requireSession();
  return <WorkoutPlanner providers={providersFromSession(session)} />;
}
