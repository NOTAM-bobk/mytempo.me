import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { z } from "zod";
import { hashPassword, verifyPassword } from "@/lib/account/password";
import { generatePublicId } from "@/lib/account/public-id";
import {
  cleanDisplayNameInput,
  DISPLAY_NAME_MAX,
  PASSWORD_MAX,
  PASSWORD_MIN,
} from "@/lib/account/rules";
import { getGoogleAuthConfig } from "@/lib/auth/google-config";
import { provisionAccountRecords } from "@/lib/auth/provision";
import { supabaseAuthAdapter } from "@/lib/auth/supabase-adapter";
import { SESSION_TTL_SECONDS } from "@/lib/session";

/**
 * Better Auth configuration for zone2.fyi accounts.
 *
 * - Email and password (scrypt hashes, same format as earlier zone2 accounts)
 * - Google (Gmail) OAuth when GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set
 * - Sessions and users live in Supabase (mytempo_auth_* tables) through the
 *   REST adapter, so the same install runs on Vercel and Cloudflare Workers
 * - Session cookie cache keeps most page views away from the database, which
 *   keeps Supabase usage low on the free tier
 */

/** Works on zone2.fyi, www.zone2.fyi, and local development out of the box. */
const DEFAULT_ALLOWED_HOSTS = [
  "zone2.fyi",
  "www.zone2.fyi",
  "localhost:*",
  "127.0.0.1:*",
];

const MIN_SECRET_LENGTH = 32;
const BUILT_IN_AUTH_SECRET =
  "zone2.fyi.better-auth.fallback-key.v1.6b0f1d8e4c2a9f7b3e5d1c8a6f4b2e9d";

/** Signed session data cookie lifetime. Keeps DB reads low on the free tier. */
export const AUTH_COOKIE_CACHE_SECONDS = 60 * 60 * 12;

let warnedAboutBuiltInSecret = false;

function resolveAuthSecret(): string {
  for (const raw of [
    process.env.BETTER_AUTH_SECRET,
    process.env.SESSION_SECRET,
  ]) {
    const value = raw?.trim();
    if (value && value.length >= MIN_SECRET_LENGTH) return value;
  }
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (supabaseKey && supabaseKey.length >= MIN_SECRET_LENGTH) {
    return `zone2.supabase-auth-fallback:${supabaseKey}`;
  }
  if (process.env.NODE_ENV === "production" && !warnedAboutBuiltInSecret) {
    warnedAboutBuiltInSecret = true;
    console.warn(
      "BETTER_AUTH_SECRET and SESSION_SECRET are not set to 32+ characters. Using the built-in sign-in key. Add a secret to this deployment.",
    );
  }
  return BUILT_IN_AUTH_SECRET;
}

function resolveBaseUrlConfig() {
  const hosts = new Set(DEFAULT_ALLOWED_HOSTS);
  let fallback = "https://zone2.fyi";

  const configured = process.env.BETTER_AUTH_URL?.trim();
  if (configured) {
    try {
      const url = new URL(configured);
      if (url.protocol === "https:" || url.protocol === "http:") {
        hosts.add(url.host);
        fallback = url.origin;
      }
    } catch {
      // Ignore a malformed BETTER_AUTH_URL and keep the zone2.fyi default.
    }
  }

  // Extra hosts such as preview deployments: "*.vercel.app,preview.zone2.fyi".
  for (const raw of (process.env.AUTH_ALLOWED_HOSTS ?? "").split(",")) {
    const value = raw.trim();
    if (!value) continue;
    try {
      const url = new URL(value.includes("://") ? value : `https://${value}`);
      hosts.add(url.host);
    } catch {
      // Ignore malformed host entries.
    }
  }

  return { allowedHosts: [...hosts], protocol: "auto" as const, fallback };
}

function createAuth() {
  const google = getGoogleAuthConfig();

  return betterAuth({
    appName: "zone2.fyi",
    baseURL: resolveBaseUrlConfig(),
    basePath: "/api/auth",
    secret: resolveAuthSecret(),
    database: supabaseAuthAdapter,
    emailAndPassword: {
      enabled: true,
      minPasswordLength: PASSWORD_MIN,
      maxPasswordLength: PASSWORD_MAX,
      autoSignIn: true,
      password: {
        hash: hashPassword,
        verify: ({ password, hash }) => verifyPassword(password, hash),
      },
    },
    socialProviders: google
      ? {
          google: {
            clientId: google.clientId,
            clientSecret: google.clientSecret,
            prompt: "select_account",
          },
        }
      : {},
    user: {
      modelName: "mytempo_auth_users",
      // Account deletion runs from Settings after an explicit confirmation
      // step. freshAge 0 lets a signed-in session (including a Google-only
      // account with no password) delete itself without a password prompt.
      deleteUser: { enabled: true },
      additionalFields: {
        publicId: { type: "string", required: false, input: false },
        displayName: {
          type: "string",
          required: false,
          input: true,
          defaultValue: "",
          validator: { input: z.string().max(DISPLAY_NAME_MAX) },
        },
        namePublic: {
          type: "boolean",
          required: false,
          input: true,
          defaultValue: false,
        },
      },
    },
    session: {
      modelName: "mytempo_auth_sessions",
      expiresIn: SESSION_TTL_SECONDS,
      // No database writes just to extend a session on each visit.
      disableSessionRefresh: true,
      freshAge: 0,
      cookieCache: {
        enabled: true,
        maxAge: AUTH_COOKIE_CACHE_SECONDS,
        strategy: "compact",
      },
    },
    account: {
      modelName: "mytempo_auth_accounts",
      // Keep OAuth state in a short-lived signed cookie instead of a table row.
      storeStateStrategy: "cookie",
      accountLinking: {
        enabled: true,
        trustedProviders: ["google"],
        // Google verifies email addresses, and zone2 accounts never mark
        // email as verified (there is no verification mail). Allow a Gmail
        // sign-in with the same address to link to an existing account.
        requireLocalEmailVerified: false,
      },
    },
    verification: { modelName: "mytempo_auth_verifications" },
    advanced: {
      cookiePrefix: "zone2",
      trustedProxyHeaders: true,
      database: { generateId: "uuid" },
      ipAddress: {
        ipAddressHeaders: [
          "cf-connecting-ip",
          "x-vercel-forwarded-for",
          "x-real-ip",
          "x-forwarded-for",
        ],
      },
    },
    rateLimit: {
      enabled: true,
      window: 60,
      max: 120,
      customRules: {
        "/sign-in/email": { window: 60, max: 10 },
        "/sign-up/email": { window: 600, max: 10 },
        "/sign-in/social": { window: 60, max: 20 },
      },
    },
    telemetry: { enabled: false },
    // Fallback for OAuth or auth errors that lose their callback URL:
    // send people back to the sign-in page with a readable message.
    onAPIError: { errorURL: "/login" },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => ({
            data: {
              ...user,
              publicId: generatePublicId(),
              displayName: "",
              namePublic: false,
            },
          }),
          after: async (user) => {
            await provisionAccountRecords(user);
          },
        },
        update: {
          before: async (user) => {
            if (typeof user.displayName === "string") {
              return {
                data: {
                  ...user,
                  displayName: cleanDisplayNameInput(user.displayName).slice(
                    0,
                    DISPLAY_NAME_MAX,
                  ),
                },
              };
            }
            return { data: user };
          },
        },
      },
    },
    plugins: [nextCookies()],
  });
}

type Zone2Auth = ReturnType<typeof createAuth>;

let authInstance: Zone2Auth | null = null;

/** Lazily build the Better Auth instance so builds need no secrets. */
export function getAuth(): Zone2Auth {
  // Tests can change environment variables between cases.
  if (process.env.NODE_ENV === "test") return createAuth();
  authInstance ??= createAuth();
  return authInstance;
}
