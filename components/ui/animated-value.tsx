"use client";

import { useMemo } from "react";
import { useReducedMotion } from "motion/react";
import CountUp from "@/components/reactbits/count-up";

export type ParsedAnimatedValue = {
  value: number;
  decimals: number;
  separator: string;
  prefix: string;
  suffix: string;
};

const NUMBER_PATTERN =
  /^(\D*?)([+\-−])?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?(.*)$/;

/**
 * Split a formatted value such as "+5.2", "1,234 steps", "42 ms", or
 * "−12.5" into pieces that the CountUp component can animate. Compound
 * values with more than one number or a clock or pace format, such as
 * "4h 20m", "1:45:30", or "4:32 /km", return null so they stay plain text.
 */
export function parseAnimatedValue(text: string): ParsedAnimatedValue | null {
  if (!text) return null;
  const match = NUMBER_PATTERN.exec(text);
  if (!match) return null;
  const [, prefix = "", sign, intPart = "0", fraction, suffix = ""] = match;
  // Keep compound values and paces as plain text.
  if (/\d/.test(suffix) || suffix.includes(":") || prefix.includes(":")) {
    return null;
  }
  const magnitude = Number(
    `${intPart.replace(/,/g, "")}${fraction ? `.${fraction}` : ""}`,
  );
  if (!Number.isFinite(magnitude)) return null;
  const negative = sign === "-" || sign === "−";
  return {
    value: negative ? -magnitude : magnitude,
    decimals: fraction?.length ?? 0,
    separator: intPart.includes(",") ? "," : "",
    prefix: `${prefix}${sign === "+" ? "+" : ""}`,
    suffix,
  };
}

/**
 * A formatted statistic that counts up from zero the first time it scrolls
 * into view. The final formatted text stays available to screen readers and
 * on the server, and non-numeric values render unchanged.
 */
export function AnimatedValue({
  text,
  className,
  duration = 1.1,
  delay = 0,
}: {
  text: string;
  className?: string;
  duration?: number;
  delay?: number;
}) {
  const reduceMotion = useReducedMotion();
  const parsed = useMemo(() => parseAnimatedValue(text), [text]);

  if (reduceMotion || !parsed) {
    return <span className={className}>{text}</span>;
  }

  return (
    <span className={className}>
      <span className="sr-only">{text}</span>
      <span
        aria-hidden="true"
        className="inline-flex items-baseline whitespace-pre tabular-nums"
      >
        <CountUp
          to={parsed.value}
          from={0}
          decimals={parsed.decimals}
          separator={parsed.separator}
          prefix={parsed.prefix}
          suffix={parsed.suffix}
          duration={duration}
          delay={delay}
          easing="easeOut"
          trigger="view"
        />
      </span>
    </span>
  );
}
