import { NextResponse, type NextRequest } from "next/server";
import { jsonError } from "@/lib/http";
import { avatarUpstreamUrl, isValidAvatarKey } from "@/lib/profile-avatar";
import { TtlCache } from "@/lib/server-cache";

type RouteContext = { params: Promise<{ seed: string }> };

const AVATAR_TTL_MS = 24 * 60 * 60 * 1000;
const AVATAR_MAX_BYTES = 512 * 1024;
const AVATAR_TIMEOUT_MS = 8_000;
const AVATAR_HEADERS = {
  "Content-Type": "image/svg+xml; charset=utf-8",
  "Cache-Control":
    "public, max-age=86400, s-maxage=604800, stale-while-revalidate=604800",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
};

// Each server instance keeps recent SVGs in memory so repeat views do not
// fetch DiceBear again. Browsers and CDNs cache the response as well.
const avatarCache = new TtlCache<string>({ maxEntries: 500 });

async function loadAvatarSvg(key: string): Promise<string> {
  const response = await fetch(avatarUpstreamUrl(key), {
    headers: { accept: "image/svg+xml" },
    signal: AbortSignal.timeout(AVATAR_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`avatar_upstream_status_${response.status}`);
  }
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("image/svg+xml")) {
    throw new Error("avatar_upstream_type");
  }
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength === 0 || bytes.byteLength > AVATAR_MAX_BYTES) {
    throw new Error("avatar_upstream_size");
  }
  const svg = new TextDecoder().decode(bytes);
  if (!/<svg[\s>]/i.test(svg)) {
    throw new Error("avatar_upstream_body");
  }
  return svg;
}

/**
 * GET /api/avatar/:seed — same-origin proxy for the default profile icon.
 * The seed is a short hash, so the raw name never leaves the browser. Serving
 * the image from this site lets profile icons load on restricted networks
 * that block api.dicebear.com.
 */
export async function GET(_request: NextRequest, context: RouteContext) {
  const { seed } = await context.params;
  if (!isValidAvatarKey(seed)) {
    return jsonError(404, "not_found", "Avatar not found.");
  }

  try {
    const svg = await avatarCache.getOrLoad(seed, AVATAR_TTL_MS, () =>
      loadAvatarSvg(seed),
    );
    return new NextResponse(svg, { status: 200, headers: AVATAR_HEADERS });
  } catch {
    // The avatar component falls back to initials when the image fails.
    return new NextResponse("Avatar unavailable.", {
      status: 502,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
