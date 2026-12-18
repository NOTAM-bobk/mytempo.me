import { cn } from "@/lib/utils";

type Tone = "aqua" | "papaya" | "citron" | "rest";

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
  aqua: "bg-lane-aqua",
  papaya: "bg-lane-papaya",
  citron: "bg-lane-citron",
};

const SAMPLE_WEEK: WeekDay[] = [
  {
    day: "Mon",
    summary: "45m",
    blocks: [{ tone: "aqua", heightClass: "h-[76px]" }],
  },
  {
    day: "Tue",
    summary: "58m",
    blocks: [
      { tone: "papaya", heightClass: "h-[28px]" },
      { tone: "aqua", heightClass: "h-[14px]" },
      { tone: "papaya", heightClass: "h-[28px]" },
      { tone: "aqua", heightClass: "h-[14px]" },
      { tone: "papaya", heightClass: "h-[28px]" },
      { tone: "aqua", heightClass: "h-[14px]" },
    ],
  },
  {
    day: "Wed",
    summary: "Rest",
    blocks: [{ tone: "rest", heightClass: "h-[6px]" }],
  },
  {
    day: "Thu",
    summary: "50m",
    blocks: [{ tone: "citron", heightClass: "h-[98px]" }],
  },
  {
    day: "Fri",
    summary: "40m",
    blocks: [{ tone: "aqua", heightClass: "h-[64px]" }],
  },
  {
    day: "Sat",
    summary: "3h12",
    blocks: [
      { tone: "aqua", heightClass: "h-[16px]" },
      { tone: "papaya", heightClass: "h-[126px]" },
      { tone: "aqua", heightClass: "h-[12px]" },
    ],
  },
  {
    day: "Sun",
    summary: "35m",
    blocks: [{ tone: "aqua", heightClass: "h-[52px]" }],
  },
];

const legend = [
  { label: "Easy", dotClass: "bg-lane-aqua" },
  { label: "Hard", dotClass: "bg-lane-papaya" },
  { label: "Tempo", dotClass: "bg-lane-citron" },
];

export function WeekBoard() {
  return (
    <figure
      aria-label="Example training week preview"
      className="rounded-[2rem] border border-outline bg-surface p-5 shadow-lift sm:p-6"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-muted">Example week</p>
          <p className="display-title mt-1 text-[1.65rem] text-on-surface">
            A balanced build
          </p>
        </div>
        <span className="rounded-full bg-secondary-container px-3 py-1.5 text-xs font-semibold text-on-secondary-container">
          Preview
        </span>
      </div>

      <div
        aria-hidden="true"
        className="mt-5 grid grid-cols-7 gap-1.5 rounded-3xl bg-surface-container p-2.5 sm:gap-2 sm:p-3"
      >
        {SAMPLE_WEEK.map((day) => (
          <div key={day.day} className="flex min-w-0 flex-col">
            <div className="flex h-[196px] flex-col justify-end gap-1 pb-1 pt-12 sm:h-[220px]">
              {day.blocks.map((block, index) =>
                block.tone === "rest" ? (
                  <div
                    key={index}
                    className="h-[6px] w-full rounded-full border border-dashed border-outline-strong/70"
                  />
                ) : (
                  <div
                    key={index}
                    className={cn(
                      "w-full rounded-lg",
                      toneStyles[block.tone],
                      block.heightClass,
                    )}
                  />
                ),
              )}
            </div>
            <span className="tnum mt-1 text-center text-[0.68rem] font-semibold leading-tight text-on-surface">
              {day.summary}
            </span>
            <span className="text-center text-[0.64rem] font-medium leading-tight text-muted">
              {day.day}
            </span>
          </div>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted">
        {legend.map((item) => (
          <span key={item.label} className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={cn("size-2 rounded-full", item.dotClass)}
            />
            {item.label}
          </span>
        ))}
      </div>

      <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-outline pt-5">
        <div>
          <dt className="text-xs text-muted">Time</dt>
          <dd className="display-number mt-1 whitespace-nowrap text-[1.05rem] text-on-surface sm:text-[1.35rem]">
            8h 20m
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Distance</dt>
          <dd className="display-number mt-1 whitespace-nowrap text-[1.05rem] text-on-surface sm:text-[1.35rem]">
            181 km
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Load</dt>
          <dd className="display-number mt-1 whitespace-nowrap text-[1.05rem] text-on-surface sm:text-[1.35rem]">
            412
          </dd>
        </div>
      </dl>

      <figcaption className="mt-4 text-xs leading-relaxed text-muted">
        Example training data for preview. Your own week appears after you
        connect.
      </figcaption>
    </figure>
  );
}
