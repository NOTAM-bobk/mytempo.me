import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/lib/auth";

/**
 * Better Auth routes: /api/auth/sign-up/email, /api/auth/sign-in/email,
 * /api/auth/sign-in/social, /api/auth/callback/google, /api/auth/get-session,
 * /api/auth/sign-out, /api/auth/update-user, and the rest of the auth API.
 */
export const { GET, POST } = toNextJsHandler((request) =>
  getAuth().handler(request),
);
