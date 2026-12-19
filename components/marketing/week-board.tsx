import { cn } from "@/lib/utils";

type Tone = "easy" | "tempo" | "hard" | "rest";

type WeekBlock = {
  tone: Tone;
  heightClass: string;
};

type WeekDay = {
  day: string;
  summary: string;
  blocks: WeekBlock[];
};

const toneStyles: Record<Exclude<Tone, "rest">, string> = {
  easy: "bg-data/40",
  tempo: "bg-data/75",
  hard: "bg-primary",
};

const SAMPLE_WEEK: WeekDay[] = [
  {
    day: "Mon",
    summary: "45m",
    blocks: [{ tone: "easy", heightClass: "h-16" }],
  },
  {
    day: "Tue",
    summary: "58m",
    blocks: [
      { tone: "hard", heightClass: "h-6" },
      { tone: "easy", heightClass: "h-3" },
      { tone: "hard", heightClass: "h-6" },
      { tone: "easy", heightClass: "h-3" },
      { tone: "hard", heightClass: "h-6" },
      { tone: "easy", heightClass: "h-3" },
    ],
  },
  {
    day: "Wed",
    summary: "Rest",
    blocks: [{ tone: "rest", heightClass: "h-1" }],
  },
  {
    day: "Thu",
    summary: "50m",
    blocks: [{ tone: "tempo", heightClass: "h-24" }],
  },
  {
    day: "Fri",
    summary: "40m",
    blocks: [{ tone: "easy", heightClass: "h-14" }],
  },
  {
    day: "Sat",
    summary: "3h12",
    blocks: [
      { tone: "easy", heightClass: "h-4" },
      { tone: "hard", heightClass: "h-36" },
      { tone: "easy", heightClass: "h-3" },
    ],
  },
  {
    day: "Sun",
    summary: "35m",
    blocks: [{ tone: "easy", heightClass: "h-12" }],
  },
];

const legend = [
  { label: "Easy", dotClass: "bg-data/40" },
  { label: "Tempo", dotClass: "bg-data/75" },
  { label: "Hard", dotClass: "bg-primary" },
];

const WEEK_TOTALS = [
  { label: "Time", value: "7h 0m" },
  { label: "Distance", value: "181 km" },
  { label: "Load", value: "412" },
];

export function WeekBoard() {
  return (
    <figure
      aria-label="Example training week preview"
      className="w-full rounded-3xl border border-outline bg-surface p-5 shadow-lift sm:p-6"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-secondary">Example week</p>
          <h2 className="display-title mt-1 text-[1.45rem] text-on-surface">
            Build week
          </h2>
        </div>
        <span className="rounded-md border border-outline bg-surface-muted px-1.5 py-1 text-[0.68rem] font-medium leading-none text-muted">
          Sample data
        </span>
      </div>

      <div className="mt-4 rounded-2xl border border-outline bg-surface-muted/70 p-2.5 sm:p-3">
        <div aria-hidden="true" className="grid grid-cols-7 gap-1.5 sm:gap-2">
          {SAMPLE_WEEK.map((day, dayIndex) => (
            <div key={day.day} className="flex min-w-0 flex-col">
              <div className="flex h-44 flex-col justify-end gap-1 border-b border-outline pb-2">
                {day.blocks.map((block, index) =>
                  block.tone === "rest" ? (
                    <div
                      key={index}
                      className="h-1 w-full rounded-full border border-dashed border-outline-strong"
                    />
                  ) : (
                    <div
                      key={index}
                      style={{
                        animationDelay: `${dayIndex * 55 + index * 35}ms`,
                      }}
                      className={cn(
                        "bar-grow w-full rounded-[5px]",
                        toneStyles[block.tone],
                        block.heightClass,
                      )}
                    />
                  ),
                )}
              </div>
              <span className="tnum mt-2 text-center text-xs font-medium leading-tight text-on-surface">
                {day.summary}
              </span>
              <span className="mt-0.5 text-center text-[0.7rem] leading-tight text-muted">
                {day.day}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted">
        {legend.map((item) => (
          <span key={item.label} className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={cn("size-2 rounded-[3px]", item.dotClass)}
            />
            {item.label}
          </span>
        ))}
      </div>

      <dl className="mt-4 grid grid-cols-3 gap-4 border-t border-outline pt-4">
        {WEEK_TOTALS.map((total) => (
          <div key={total.label}>
            <dt className="text-xs text-muted">{total.label}</dt>
            <dd className="figure mt-1 whitespace-nowrap text-lg text-on-surface sm:text-xl">
              {total.value}
            </dd>
          </div>
        ))}
      </dl>

      <figcaption className="mt-3 text-xs leading-relaxed text-muted">
        Your own week appears after you connect intervals.icu.
      </figcaption>
    </figure>
  );
}
