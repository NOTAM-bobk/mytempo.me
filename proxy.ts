import { NextResponse, type NextRequest } from "next/server";
import { buildCsp, createNonce } from "@/lib/security/csp";

/** Public hosts that must only be served over HTTPS. */
const HTTPS_ONLY_HOSTS = new Set(["zone2.fyi", "www.zone2.fyi"]);

export function proxy(request: NextRequest) {
  const nonce = createNonce();
  const isDev = process.env.NODE_ENV === "development";
  const forwardedProto = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();
  const isHttps =
    request.nextUrl.protocol === "https:" || forwardedProto === "https";

  // Plain HTTP on the public host gets one permanent hop to the HTTPS
  // canonical URL, so search engines index a single version of each page.
  const host = (request.headers.get("host") ?? request.nextUrl.host)
    .split(":")[0]
    ?.toLowerCase();
  if (!isDev && !isHttps && host && HTTPS_ONLY_HOSTS.has(host)) {
    const target = new URL(request.nextUrl.pathname + request.nextUrl.search, "https://zone2.fyi");
    return NextResponse.redirect(target, 308);
  }
  const csp = buildCsp(nonce, { isDev, isHttps });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });
  response.headers.set("Content-Security-Policy", csp);

  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!api|_next/static|_next/image|favicon.ico).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
