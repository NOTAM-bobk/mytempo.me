import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { NextConfig } from "next";

const isProduction = process.env.NODE_ENV === "production";

/** Commit SHA of this build, used by the Settings update check. */
function resolveBuildCommit(): string {
  const fromHost = [
    process.env.VERCEL_GIT_COMMIT_SHA,
    process.env.CF_PAGES_COMMIT_SHA,
    process.env.WORKERS_CI_COMMIT_SHA,
    process.env.GITHUB_SHA,
  ].find((value) => typeof value === "string" && value.trim());
  if (fromHost) return fromHost.trim();
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
}

function readBuildVersion(): string {
  try {
    const raw = readFileSync(join(process.cwd(), "package.json"), "utf8");
    const parsed = JSON.parse(raw) as { version?: unknown };
    return typeof parsed.version === "string" ? parsed.version : "0.1.0";
  } catch {
    return "0.1.0";
  }
}

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ...(isProduction
    ? [
        {
          key: "Strict-Transport-Security",
          value: "max-age=63072000; includeSubDomains",
        },
      ]
    : []),
];

const devOrigins = (process.env.ALLOWED_DEV_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const nextConfig: NextConfig = {
  poweredByHeader: false,
  env: {
    APP_BUILD_COMMIT: resolveBuildCommit(),
    APP_BUILD_VERSION: readBuildVersion(),
  },
  reactStrictMode: true,
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    // Keep visited pages in the client router cache for a short time so
    // switching between tabs is instant and does not refetch the shell.
    staleTimes: {
      dynamic: 30,
      static: 180,
    },
  },
  ...(process.env.NODE_ENV === "development" && devOrigins.length > 0
    ? { allowedDevOrigins: devOrigins }
    : {}),
  // zone2.fyi is the canonical host. Send www.zone2.fyi visitors there so
  // sign-in cookies, Google OAuth callbacks, and links stay on one origin.
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.zone2.fyi" }],
        destination: "https://zone2.fyi/:path*",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
      {
        source: "/sw.js",
        headers: [
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      {
        source: "/manifest.webmanifest",
        headers: [{ key: "Cache-Control", value: "public, max-age=3600" }],
      },
      {
        source: "/icons/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
