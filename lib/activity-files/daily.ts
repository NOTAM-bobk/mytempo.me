import { dateKeyFromLocalDate } from "@/lib/date-keys";
import {
  listActivityLoads,
  replaceDailyFitnessRows,
} from "@/lib/activity-files/db";
import { computeDailyFitness } from "@/lib/activity-files/fitness";

/** Rebuild and store daily fitness scores from the stored per-file loads. */
export async function recomputeDailyFitness(accountId: string): Promise<void> {
  const loads = await listActivityLoads(accountId);
  const todayKey = dateKeyFromLocalDate(new Date());
  const rows = computeDailyFitness(loads, todayKey);
  await replaceDailyFitnessRows(accountId, rows);
}
