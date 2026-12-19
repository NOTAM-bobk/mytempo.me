/**
 * Shared URL policy for outbound fetches to user-configured providers.
 * It keeps stored URLs on public HTTPS hosts, so a session cannot make the
 * server call loopback, private-network, link-local, or IPv4-mapped addresses.
 */

export type OutboundUrlOptions = {
  /** Allow plain http and private/loopback hosts for local preview and tests. */
  allowLocal?: boolean;
  maxLength?: number;
  allowSearch?: boolean;
};

export type OutboundUrlResult =
  | { ok: true; url: URL }
  | { ok: false; reason: "invalid" | "blocked" };

function isPrivateIpv4(parts: readonly number[]): boolean {
  if (
    parts.length !== 4 ||
    parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)
  ) {
    return true;
  }
  const [a = 0, b = 0, c = 0] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 198 && b === 51 && c === 100) return true;
  if (a === 203 && b === 0 && c === 113) return true;
  // Multicast, reserved, and broadcast ranges.
  if (a >= 224) return true;
  return false;
}

function parseIpv4(host: string): number[] | null {
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return null;
  return host.split(".").map(Number);
}

function parseIpv6Groups(host: string): number[] | null {
  if (!/^[0-9a-f:.]+$/i.test(host) || !host.includes(":")) return null;

  const parsePart = (part: string): number[] | null => {
    if (!part) return [];
    const groups: number[] = [];
    for (const value of part.split(":")) {
      if (!/^[0-9a-f]{1,4}$/i.test(value)) return null;
      groups.push(parseInt(value, 16));
    }
    return groups;
  };

  const halves = host.split("::");
  if (halves.length > 2) return null;
  if (halves.length === 2) {
    const left = parsePart(halves[0] ?? "");
    const right = parsePart(halves[1] ?? "");
    if (!left || !right) return null;
    const missing = 8 - left.length - right.length;
    if (missing < 1) return null;
    return [...left, ...Array<number>(missing).fill(0), ...right];
  }
  const groups = parsePart(host);
  return groups && groups.length === 8 ? groups : null;
}

function ipv4FromGroups(high: number, low: number): number[] {
  return [high >> 8, high & 0xff, low >> 8, low & 0xff];
}

function isPrivateIpv6(groups: readonly number[]): boolean {
  const [g0 = 0, g1 = 0, g2 = 0, g3 = 0, g4 = 0, g5 = 0, g6 = 0, g7 = 0] =
    groups;
  if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0) {
    // ::, ::1, and deprecated IPv4-compatible ::a.b.c.d
    if (g5 === 0 && g6 === 0 && (g7 === 0 || g7 === 1)) return true;
    if (g5 === 0) return isPrivateIpv4(ipv4FromGroups(g6, g7));
    // IPv4-mapped ::ffff:a.b.c.d
    if (g5 === 0xffff) return isPrivateIpv4(ipv4FromGroups(g6, g7));
    return false;
  }
  // NAT64 64:ff9b::/96
  if (
    g0 === 0x0064 &&
    g1 === 0xff9b &&
    g2 === 0 &&
    g3 === 0 &&
    g4 === 0 &&
    g5 === 0
  ) {
    return isPrivateIpv4(ipv4FromGroups(g6, g7));
  }
  // Unique local fc00::/7
  if ((g0 & 0xfe00) === 0xfc00) return true;
  // Link-local fe80::/10 and site-local fec0::/10
  if ((g0 & 0xffc0) === 0xfe80) return true;
  if ((g0 & 0xffc0) === 0xfec0) return true;
  // Multicast ff00::/8
  if ((g0 & 0xff00) === 0xff00) return true;
  // Documentation 2001:db8::/32
  if (g0 === 0x2001 && g1 === 0x0db8) return true;
  return false;
}

export function isPrivateHostname(hostname: string): boolean {
  let host = hostname.toLowerCase();
  const bracketed = host.startsWith("[") && host.endsWith("]");
  if (bracketed) host = host.slice(1, -1);
  else host = host.replace(/\.+$/, "");
  if (!host) return true;

  if (bracketed || host.includes(":")) {
    if (host.includes("%")) return true;
    const groups = parseIpv6Groups(host);
    if (!groups) return true;
    return isPrivateIpv6(groups);
  }

  const ipv4 = parseIpv4(host);
  if (ipv4) return isPrivateIpv4(ipv4);

  return (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".localdomain")
  );
}

export function normalizeOutboundUrl(
  raw: string,
  options: OutboundUrlOptions = {},
): OutboundUrlResult {
  const { allowLocal = false, maxLength = 300, allowSearch = true } = options;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > maxLength) {
    return { ok: false, reason: "invalid" };
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return { ok: false, reason: "invalid" };
  }
  if (url.username || url.password || url.hash) {
    return { ok: false, reason: "invalid" };
  }
  if (!allowSearch && url.search) {
    return { ok: false, reason: "invalid" };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return { ok: false, reason: "invalid" };
  }
  if (url.protocol === "http:" && !allowLocal) {
    return { ok: false, reason: "invalid" };
  }
  if (isPrivateHostname(url.hostname) && !allowLocal) {
    return { ok: false, reason: "blocked" };
  }
  return { ok: true, url };
}
