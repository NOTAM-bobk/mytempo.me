"use client";

import { ToggleSwitch } from "@/components/ui/toggle-switch";
import type {
  ActivityCleanOptions,
  ActivityCleanReport,
} from "@/lib/activity-files/clean";
import { formatDuration, formatSpeed, type UnitSystem } from "@/lib/units";

function formatComparison(
  raw: number | null,
  corrected: number | null,
  format: (value: number) => string,
): string {
  const rawText = raw === null ? "—" : format(raw);
  const correctedText = corrected === null ? "—" : format(corrected);
  if (rawText === correctedText) return rawText;
  return `${rawText} → ${correctedText}`;
}

/**
 * Data spike and drop correction controls for one activity file. Toggles
 * apply to the charts and splits below; the averages on the right show what
 * the correction changed.
 */
export function ActivityCorrectionPanel({
  report,
  options,
  onChange,
  unitSystem,
}: {
  report: ActivityCleanReport;
  options: ActivityCleanOptions;
  onChange: (next: ActivityCleanOptions) => void;
  unitSystem: UnitSystem;
}) {
  const toggles: Array<{
    key: keyof ActivityCleanOptions;
    label: string;
    description: string;
  }> = [
    {
      key: "fixZeros",
      label: "Fix zero readings and dropouts",
      description:
        "Suspicious zero heart rate or power values and short sensor gaps are filled from the readings around them.",
    },
    {
      key: "smoothSpikes",
      label: "Smooth spikes",
      description:
        "A single wild sample in heart rate, power, speed, elevation, or temperature is replaced with the nearby median.",
    },
    {
      key: "excludeStoppedTime",
      label: "Leave out stopped time",
      description:
        "Slow stretches of 10 seconds or more (stoplights, coffee stops) are left out of average heart rate, power, and pace.",
    },
  ];

  const cells: Array<{ label: string; value: string; hint?: string }> = [
    {
      label: "Zero readings fixed",
      value: String(report.zeroReadingsFixed),
      hint: report.zeroReadingsFixed === 0 ? "None found" : "Filled from neighbors",
    },
    {
      label: "Dropouts filled",
      value: String(report.dropoutsFilled),
      hint: report.dropoutsFilled === 0 ? "None found" : "Short sensor gaps",
    },
    {
      label: "Spikes smoothed",
      value: String(report.spikesSmoothed),
      hint: report.spikesSmoothed === 0 ? "None found" : "Replaced with local median",
    },
    {
      label: "Stopped time",
      value: formatDuration(report.stoppedSeconds),
      hint: `Moving time ${formatDuration(report.movingSeconds)}`,
    },
  ];

  const comparisons: Array<{ label: string; value: string }> = [
    {
      label: "Avg heart rate",
      value: formatComparison(
        report.averageHeartRate.raw,
        report.averageHeartRate.corrected,
        (value) => `${Math.round(value)} bpm`,
      ),
    },
    {
      label: "Avg power",
      value: formatComparison(
        report.averagePowerWatts.raw,
        report.averagePowerWatts.corrected,
        (value) => `${Math.round(value)} W`,
      ),
    },
    {
      label: "Avg speed",
      value: formatComparison(
        report.averageSpeedMps.raw,
        report.averageSpeedMps.corrected,
        (value) => formatSpeed(value, unitSystem),
      ),
    },
  ];

  return (
    <section
      aria-labelledby="file-correction-heading"
      className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2
            id="file-correction-heading"
            className="display-title text-[1.35rem] text-on-surface"
          >
            Data correction
          </h2>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted">
            Turns on automatically for this activity. Changes apply to the
            charts, map, and splits below; the stored file stays untouched.
          </p>
        </div>
      </div>

      <ul className="mt-4 divide-y divide-outline rounded-2xl border border-outline">
        {toggles.map((toggle) => {
          const labelId = `correction-${toggle.key}-label`;
          return (
            <li
              key={toggle.key}
              className="flex items-start justify-between gap-4 px-4 py-3"
            >
              <div className="min-w-0">
                <p
                  id={labelId}
                  className="text-sm font-medium text-on-surface"
                >
                  {toggle.label}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted">
                  {toggle.description}
                </p>
              </div>
              <ToggleSwitch
                checked={options[toggle.key]}
                onChange={(next) =>
                  onChange({ ...options, [toggle.key]: next })
                }
                labelledBy={labelId}
              />
            </li>
          );
        })}
      </ul>

      <dl className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {cells.map((cell) => (
          <div
            key={cell.label}
            className="min-w-0 rounded-2xl bg-surface-container/45 px-3.5 py-3"
          >
            <dt className="truncate text-[0.68rem] font-medium text-muted">
              {cell.label}
            </dt>
            <dd className="tnum mt-1 text-[0.95rem] font-semibold text-on-surface">
              {cell.value}
            </dd>
            {cell.hint ? (
              <dd className="mt-0.5 truncate text-[0.68rem] text-muted">
                {cell.hint}
              </dd>
            ) : null}
          </div>
        ))}
      </dl>

      <dl className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {comparisons.map((item) => (
          <div
            key={item.label}
            className="flex min-w-0 items-baseline justify-between gap-3 rounded-2xl bg-surface-container/45 px-3.5 py-3"
          >
            <dt className="text-xs font-medium text-muted">{item.label}</dt>
            <dd className="tnum text-sm font-semibold text-on-surface">
              {item.value}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        Raw → corrected. Corrected averages leave out stopped time when that
        option is on.
      </p>
    </section>
  );
}
