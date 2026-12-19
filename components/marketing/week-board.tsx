import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

type SportKey = "run" | "ride" | "swim" | "strength";

type Session = {
  name: string;
  meta: string;
  sport: SportKey;
  planned?: boolean;
};

type SampleDay = {
  day: string;
  date: string;
  today?: boolean;
  sessions: Session[];
};

const SAMPLE_WEEK: SampleDay[] = [
  {
    day: "Mon",
    date: "8",
    sessions: [{ name: "Easy run", meta: "45m", sport: "run" }],
  },
  {
    day: "Tue",
    date: "9",
    sessions: [
      { name: "Intervals", meta: "52m", sport: "run", planned: true },
      { name: "Strength", meta: "30m", sport: "strength" },
    ],
  },
  { day: "Wed", date: "10", sessions: [] },
  {
    day: "Thu",
    date: "11",
    today: true,
    sessions: [{ name: "Tempo", meta: "1h 30m", sport: "ride" }],
  },
  {
    day: "Fri",
    date: "12",
    sessions: [{ name: "Swim", meta: "40m", sport: "swim" }],
  },
  {
    day: "Sat",
    date: "13",
    sessions: [{ name: "Long ride", meta: "3h 12m", sport: "ride" }],
  },
  {
    day: "Sun",
    date: "14",
    sessions: [{ name: "Recovery", meta: "35m", sport: "run" }],
  },
];

const WEEK_TOTALS = [
  { label: "Time", value: "8h 4m" },
  { label: "Distance", value: "165 km" },
  { label: "Load", value: "443" },
];

type SportStyle = CSSProperties & { "--sport": string };

function PreviewBlock({ session }: { session: Session }) {
  const style: SportStyle = { "--sport": `var(--sport-${session.sport})` };
  return (
    <span className="block min-w-0" style={style}>
      <span
        aria-hidden="true"
        className={cn(
          "block h-1.5 w-full rounded-full sm:hidden",
          session.planned
            ? "border border-dashed border-[color:var(--sport)] bg-transparent"
            : "bg-[color:color-mix(in_oklab,var(--sport)_80%,transparent)]",
        )}
      />
      <span
        className={cn(
          "hidden min-w-0 overflow-hidden rounded-[5px] border sm:flex",
          session.planned
            ? "border-dashed border-[color-mix(in_oklab,var(--sport)_45%,transparent)] bg-transparent"
            : "border-transparent bg-[color-mix(in_oklab,var(--sport)_10%,transparent)]",
        )}
      >
        <span
          className={cn(
            "w-[3px] shrink-0",
            session.planned
              ? "bg-[color:color-mix(in_oklab,var(--sport)_55%,transparent)]"
              : "bg-[color:var(--sport)]",
          )}
        />
        <span className="min-w-0 flex-1 px-1.5 py-1">
          <span className="block truncate text-[0.68rem] font-medium leading-tight text-on-surface">
            {session.name}
          </span>
          <span className="tnum mt-0.5 block truncate text-[0.6rem] leading-tight text-muted">
            {session.meta}
          </span>
        </span>
      </span>
    </span>
  );
}

export function WeekBoard() {
  return (
    <figure
      aria-label="Example training week in the Splitline calendar"
      className="w-full overflow-hidden rounded-xl border border-outline bg-surface shadow-panel"
    >
      <div className="flex items-center justify-between gap-3 border-b border-outline px-4 py-2.5">
        <span className="text-xs font-medium text-on-surface">
          A build week
        </span>
        <span className="text-[0.7rem] text-muted">Dec 8 – 14</span>
      </div>

      <div className="grid grid-cols-7 border-b border-outline bg-surface-muted/40">
        {SAMPLE_WEEK.map((day) => (
          <div
            key={day.day}
            className="flex min-w-0 flex-col items-center gap-0.5 border-r border-outline px-1 py-2 last:border-r-0 sm:flex-row sm:items-baseline sm:gap-1.5 sm:px-3"
          >
            <span className="text-[0.6rem] font-medium leading-none text-muted sm:text-[0.7rem]">
              {day.day}
            </span>
            <span
              className={cn(
                "tnum grid size-5 place-items-center rounded-full text-[0.7rem] font-semibold leading-none sm:size-6 sm:text-[0.8rem]",
                day.today ? "bg-primary text-on-primary" : "text-on-surface",
              )}
            >
              {day.date}
            </span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7">
        {SAMPLE_WEEK.map((day) => (
          <div
            key={day.day}
            className={cn(
              "flex min-h-[8.5rem] min-w-0 flex-col gap-1 border-r border-outline p-1 last:border-r-0 sm:min-h-[10rem] sm:gap-1.5 sm:p-1.5",
              day.today &&
                "bg-[color-mix(in_oklab,var(--primary)_4%,transparent)]",
            )}
          >
            {day.sessions.map((session) => (
              <PreviewBlock key={session.name} session={session} />
            ))}
          </div>
        ))}
      </div>

      <dl className="grid grid-cols-3 border-t border-outline">
        {WEEK_TOTALS.map((total, index) => (
          <div
            key={total.label}
            className={cn(
              "min-w-0 px-3 py-3 sm:px-4",
              index < WEEK_TOTALS.length - 1 && "border-r border-outline",
            )}
          >
            <dt className="text-[0.68rem] text-muted">{total.label}</dt>
            <dd className="figure mt-1 truncate text-[0.95rem] text-on-surface">
              {total.value}
            </dd>
          </div>
        ))}
      </dl>
    </figure>
  );
}
