import { Award, Check, LockKeyhole } from "lucide-react";
import { formatDayShort } from "@/lib/calendar-format";
import type { Achievement } from "@/lib/progress/types";
import { cn } from "@/lib/utils";

const CATEGORY_LABEL: Record<Achievement["category"], string> = {
  discipline: "Discipline",
  recovery: "Recovery",
  execution: "Execution",
  taper: "Taper",
};

export function AchievementsPanel({
  achievements,
}: {
  achievements: readonly Achievement[];
}) {
  const earnedCount = achievements.filter((item) => item.unlockedAtIso).length;

  return (
    <div>
      <div>
        <h3 className="text-sm font-semibold text-on-surface">Badges</h3>
        <p className="mt-0.5 max-w-2xl text-sm leading-relaxed text-muted">
          Six habits that protect recovery and keep easy days easy.{" "}
          {earnedCount} of {achievements.length} earned. Badges unlock once and
          stay on this device.
        </p>
      </div>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2">
        {achievements.map((achievement) => {
          const earned = Boolean(achievement.unlockedAtIso);
          const percent = Math.round(
            Math.min(1, Math.max(0, achievement.progress)) * 100,
          );
          const unlockedDay = achievement.unlockedAtIso?.slice(0, 10) ?? null;
          return (
            <li
              key={achievement.id}
              className={cn(
                "relative overflow-hidden rounded-xl border p-4",
                earned
                  ? "border-outline bg-surface"
                  : "border-outline bg-surface-muted/30",
              )}
            >
              {earned ? (
                <span
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 w-[3px] bg-secondary"
                />
              ) : null}
              <div className="flex items-start gap-3">
                <span
                  className={cn(
                    "grid size-9 shrink-0 place-items-center rounded-lg",
                    earned
                      ? "bg-secondary-container text-on-secondary-container"
                      : "bg-surface-container text-muted",
                  )}
                >
                  {earned ? (
                    <Award aria-hidden="true" className="size-4" strokeWidth={1.9} />
                  ) : (
                    <LockKeyhole
                      aria-hidden="true"
                      className="size-4"
                      strokeWidth={1.8}
                    />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                    <h4 className="text-sm font-semibold text-on-surface">
                      {achievement.title}
                    </h4>
                    <span className="tnum text-[0.7rem] font-semibold text-muted">
                      {achievement.xpReward} XP base
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted">
                    {achievement.description}
                  </p>
                </div>
              </div>

              {earned ? (
                <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-secondary">
                  <Check
                    aria-hidden="true"
                    className="size-3.5"
                    strokeWidth={2.4}
                  />
                  Earned{" "}
                  {unlockedDay ? formatDayShort(unlockedDay, true) : "earlier"}
                </p>
              ) : (
                <div className="mt-3">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-medium text-on-surface">
                      {achievement.progressLabel}
                    </span>
                    <span className="tnum text-muted">{percent}%</span>
                  </div>
                  <div
                    aria-hidden="true"
                    className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-container"
                  >
                    <div
                      className="h-full rounded-full bg-outline-strong"
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                  <p className="mt-2 text-[0.7rem] leading-relaxed text-faint">
                    {achievement.criteriaText}
                  </p>
                </div>
              )}

              <p className="mt-2.5 text-xs text-muted">
                {CATEGORY_LABEL[achievement.category]}
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
