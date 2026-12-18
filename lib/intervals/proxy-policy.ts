export type ProxyTarget = {
  upstreamPath: string;
};

/**
 * The browser may only call the routes listed here. M0 exposes the connected
 * athlete's profile; later milestones add calendar, activity, wellness and
 * curve routes behind the same function.
 */
export function resolveProxyTarget(
  method: string,
  segments: readonly string[],
  session: { athleteId: string },
): ProxyTarget | null {
  if (method.toUpperCase() !== "GET") return null;

  if (
    segments.length === 2 &&
    segments[0] === "athlete" &&
    segments[1] === "0"
  ) {
    return { upstreamPath: `/athlete/${session.athleteId}` };
  }

  return null;
}
