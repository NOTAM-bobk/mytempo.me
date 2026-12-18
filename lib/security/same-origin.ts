function firstHeaderValue(value: string | null): string | null {
  if (!value) return null;
  const first = value.split(",")[0]?.trim();
  return first || null;
}

/**
 * CSRF guard for state-changing requests. Browsers always send an Origin
 * header on cross-site POST requests. When it is absent (older browsers),
 * only allow requests the browser marks as same-origin.
 */
export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get("origin");
  const fetchSite = request.headers.get("sec-fetch-site");

  if (!origin) {
    return fetchSite === "same-origin";
  }

  let originUrl: URL;
  try {
    originUrl = new URL(origin);
  } catch {
    return false;
  }

  if (originUrl.protocol !== "http:" && originUrl.protocol !== "https:") {
    return false;
  }

  if (originUrl.username || originUrl.password) {
    return false;
  }

  const host =
    firstHeaderValue(request.headers.get("x-forwarded-host")) ??
    firstHeaderValue(request.headers.get("host"));

  if (!host) return false;
  if (originUrl.host.toLowerCase() !== host.toLowerCase()) return false;

  const forwardedProto = firstHeaderValue(
    request.headers.get("x-forwarded-proto"),
  );
  if (
    forwardedProto &&
    originUrl.protocol.toLowerCase() !== `${forwardedProto.toLowerCase()}:`
  ) {
    return false;
  }

  return true;
}
