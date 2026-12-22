"use client";

import {
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CircleAlert,
  Eye,
  EyeOff,
  Info,
  LoaderCircle,
} from "lucide-react";
import { PASSWORD_MAX, PASSWORD_MIN } from "@/lib/account/rules";
import { authClient } from "@/lib/auth-client";

export type AuthMode = "login" | "signup";

type FieldErrors = { email?: string; password?: string };

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function GoogleIcon({ className }: { className: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={className}
      focusable="false"
    >
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3h3.86c2.26-2.09 3.56-5.17 3.56-8.87Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09A11.99 11.99 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29A7.2 7.2 0 0 1 4.89 12c0-.8.14-1.57.38-2.29V6.62H1.29A11.99 11.99 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.98-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.69 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75Z"
      />
    </svg>
  );
}

function mapOAuthError(code: string | null | undefined): string | null {
  if (!code) return null;
  switch (code.toLowerCase()) {
    case "access_denied":
    case "cancelled":
      return "Gmail sign-in was cancelled. Try again when you are ready.";
    case "account_not_linked":
      return "An account with this email already exists, but Gmail could not be linked to it. Sign in with your email and password, then try Gmail again.";
    case "state_mismatch":
    case "state_not_found":
    case "please_restart_the_process":
    case "invalid_callback_request":
      return "That Gmail sign-in expired or could not be verified. Try again.";
    case "email_not_found":
      return "Google did not share an email address for that account. Use email and password instead.";
    case "provider_not_found":
    case "invalid_oauth_config":
    case "google_client_id_missing":
      return "Gmail sign-in is not set up on this server yet.";
    default:
      return "Gmail sign-in could not be completed. Try again, or use email and password.";
  }
}

function mapEmailError(
  code: string | undefined,
  status: number | undefined,
  mode: AuthMode,
): { message: string; field?: "email" | "password" } {
  if (status === 429 || code === "TOO_MANY_REQUESTS") {
    return {
      message: "Too many attempts. Wait a few minutes, then try again.",
    };
  }
  switch (code) {
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
    case "USER_ALREADY_EXISTS":
      return {
        field: "email",
        message: "An account already uses this email. Sign in instead.",
      };
    case "INVALID_EMAIL_OR_PASSWORD":
      return {
        message: "That email and password do not match. Check them and try again.",
      };
    case "INVALID_EMAIL":
      return { field: "email", message: "Enter a valid email address." };
    case "PASSWORD_TOO_SHORT":
      return {
        field: "password",
        message: `Use at least ${PASSWORD_MIN} characters for your password.`,
      };
    case "PASSWORD_TOO_LONG":
      return {
        field: "password",
        message: `Keep your password to ${PASSWORD_MAX} characters or fewer.`,
      };
    default:
      return {
        message:
          mode === "signup"
            ? "Could not create your account. Try again."
            : "Could not sign in. Try again.",
      };
  }
}

function mapGoogleError(code: string | undefined, status: number | undefined) {
  if (status === 404) {
    return "Gmail sign-in is not set up on this server yet.";
  }
  switch (code) {
    case "PROVIDER_NOT_FOUND":
    case "INVALID_OAUTH_CONFIG":
    case "GOOGLE_CLIENT_ID_MISSING":
      return "Gmail sign-in is not set up on this server yet.";
    case "TOO_MANY_REQUESTS":
      return "Too many attempts. Wait a few minutes, then try again.";
    default:
      return "Gmail sign-in could not start. Try again, or use email and password.";
  }
}

/**
 * Full-page sign-in and sign-up screen. Better Auth handles email/password
 * and Google (Gmail) sign-in; success lands in onboarding (new account) or
 * Settings (returning account).
 */
export function AuthScreen({
  mode,
  googleEnabled,
  accountsReady,
  initialError,
}: {
  mode: AuthMode;
  googleEnabled: boolean;
  accountsReady: boolean;
  initialError?: string | null;
}) {
  const isSignup = mode === "signup";
  const otherHref = isSignup ? "/login" : "/signup";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState<"email" | "google" | null>(null);
  const [error, setError] = useState<string | null>(() =>
    mapOAuthError(initialError),
  );
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const busy = pending !== null;

  const homeAfterAuth = isSignup ? "/onboarding" : "/settings";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !accountsReady) return;
    setError(null);
    setFieldErrors({});

    const trimmedEmail = email.trim();
    const nextErrors: FieldErrors = {};
    if (!trimmedEmail || !EMAIL_PATTERN.test(trimmedEmail)) {
      nextErrors.email = "Enter a valid email address.";
    }
    if (isSignup) {
      if (password.length < PASSWORD_MIN) {
        nextErrors.password = `Use at least ${PASSWORD_MIN} characters for your password.`;
      } else if (password.length > PASSWORD_MAX) {
        nextErrors.password = `Keep your password to ${PASSWORD_MAX} characters or fewer.`;
      }
    } else if (!password) {
      nextErrors.password = "Enter your password.";
    } else if (password.length > PASSWORD_MAX) {
      nextErrors.password = `Keep your password to ${PASSWORD_MAX} characters or fewer.`;
    }
    if (nextErrors.email || nextErrors.password) {
      setFieldErrors(nextErrors);
      return;
    }

    setPending("email");
    try {
      const result = isSignup
        ? await authClient.signUp.email({
            email: trimmedEmail,
            password,
            name: trimmedEmail.split("@")[0] || "Zone2 athlete",
          })
        : await authClient.signIn.email({
            email: trimmedEmail,
            password,
          });

      if (result.error) {
        const mapped = mapEmailError(
          result.error.code,
          result.error.status,
          mode,
        );
        if (mapped.field) {
          setFieldErrors({ [mapped.field]: mapped.message });
        } else {
          setError(mapped.message);
        }
        setPending(null);
        return;
      }

      // Full navigation so server components read the new session cookies.
      window.location.assign(homeAfterAuth);
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
      setPending(null);
    }
  }

  async function handleGoogle() {
    if (busy || !googleEnabled || !accountsReady) return;
    setError(null);
    setFieldErrors({});
    setPending("google");
    try {
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL: homeAfterAuth,
        // New Google accounts start with the short onboarding flow, and
        // cancelled or failed Google sign-ins return to this page with a note.
        newUserCallbackURL: "/onboarding",
        errorCallbackURL: isSignup ? "/signup" : "/login",
      });
      if (result?.error) {
        setError(mapGoogleError(result.error.code, result.error.status));
        setPending(null);
      }
      // On success the browser leaves for Google's account picker.
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
      setPending(null);
    }
  }

  let googleNote: ReactNode = null;
  if (!googleEnabled) {
    googleNote = (
      <p className="auth-google-note">
        Gmail sign-in is not set up on this server yet.
      </p>
    );
  }

  return (
    <div className="auth-page">
      <header className="auth-header">
        <Link href="/" className="auth-brand" aria-label="zone2.fyi home">
          {/* Fixed local icon, so the plain image element stays crisp. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/brand-mark.png"
            width={30}
            height={30}
            alt=""
            draggable={false}
          />
          <span>zone2.fyi</span>
        </Link>
        <Link href="/" className="auth-back">
          <ArrowLeft aria-hidden="true" strokeWidth={1.9} />
          <span>Back to home</span>
        </Link>
      </header>

      <main className="auth-main">
        <section className="auth-card" aria-labelledby="auth-title">
          <p className="auth-kicker">zone2.fyi account</p>
          <h1 id="auth-title" className="auth-title">
            {isSignup ? "Create your account." : "Welcome back."}
          </h1>
          <p className="auth-sub">
            {isSignup
              ? "Start with Gmail, or use your email and password."
              : "Sign in with Gmail, or use your email and password."}
          </p>

          {!accountsReady ? (
            <p className="auth-notice" role="status">
              <Info aria-hidden="true" strokeWidth={1.9} />
              <span>
                Sign-in is not set up on this server yet. Add the Supabase
                settings, then try again.
              </span>
            </p>
          ) : null}

          <button
            type="button"
            className="auth-google"
            onClick={() => void handleGoogle()}
            disabled={busy || !googleEnabled || !accountsReady}
            aria-busy={pending === "google" || undefined}
            aria-describedby={!googleEnabled ? "auth-google-note" : undefined}
          >
            {pending === "google" ? (
              <LoaderCircle
                aria-hidden="true"
                className="auth-google-spinner auth-spin"
                strokeWidth={2}
              />
            ) : (
              <GoogleIcon className="auth-google-icon" />
            )}
            <span>
              {pending === "google" ? "Opening Gmail…" : "Continue with Gmail"}
            </span>
          </button>
          {googleNote ? (
            <div id="auth-google-note">{googleNote}</div>
          ) : null}

          <div className="auth-divider" aria-hidden="true">
            <span>or use email</span>
          </div>

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            <div className="auth-field">
              <label htmlFor="auth-email">Email</label>
              <input
                id="auth-email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setFieldErrors((current) => ({
                    ...current,
                    email: undefined,
                  }));
                  setError(null);
                }}
                placeholder="you@example.com"
                disabled={busy}
                aria-invalid={fieldErrors.email ? true : undefined}
                aria-describedby={fieldErrors.email ? "auth-email-error" : undefined}
                className="auth-input"
              />
              {fieldErrors.email ? (
                <p id="auth-email-error" role="alert" className="auth-field-error">
                  {fieldErrors.email}
                </p>
              ) : null}
            </div>

            <div className="auth-field">
              <label htmlFor="auth-password">Password</label>
              <div className="auth-password">
                <input
                  id="auth-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={isSignup ? "new-password" : "current-password"}
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    setFieldErrors((current) => ({
                      ...current,
                      password: undefined,
                    }));
                    setError(null);
                  }}
                  placeholder={
                    isSignup ? `At least ${PASSWORD_MIN} characters` : "Your password"
                  }
                  disabled={busy}
                  aria-invalid={fieldErrors.password ? true : undefined}
                  aria-describedby={
                    fieldErrors.password
                      ? "auth-password-error"
                      : isSignup
                        ? "auth-password-hint"
                        : undefined
                  }
                  className="auth-input auth-input-password"
                />
                <button
                  type="button"
                  className="auth-eye"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  disabled={busy}
                >
                  {showPassword ? (
                    <EyeOff aria-hidden="true" strokeWidth={1.75} />
                  ) : (
                    <Eye aria-hidden="true" strokeWidth={1.75} />
                  )}
                </button>
              </div>
              {fieldErrors.password ? (
                <p
                  id="auth-password-error"
                  role="alert"
                  className="auth-field-error"
                >
                  {fieldErrors.password}
                </p>
              ) : isSignup ? (
                <p id="auth-password-hint" className="auth-hint">
                  Use {PASSWORD_MIN} or more characters.
                </p>
              ) : null}
            </div>

            {error ? (
              <p role="alert" className="auth-alert">
                <CircleAlert aria-hidden="true" strokeWidth={1.9} />
                <span>{error}</span>
              </p>
            ) : null}

            <button
              type="submit"
              className="auth-submit"
              disabled={busy || !accountsReady}
              aria-busy={pending === "email" || undefined}
            >
              {pending === "email" ? (
                <LoaderCircle
                  aria-hidden="true"
                  className="auth-spin"
                  strokeWidth={2}
                />
              ) : null}
              <span>
                {pending === "email"
                  ? isSignup
                    ? "Creating account…"
                    : "Signing in…"
                  : isSignup
                    ? "Create account"
                    : "Sign in"}
              </span>
              {pending === "email" ? null : (
                <ArrowRight aria-hidden="true" strokeWidth={1.9} />
              )}
            </button>
          </form>

          <p className="auth-switch">
            {isSignup ? "Already have an account?" : "New to zone2.fyi?"}{" "}
            <Link href={otherHref}>
              {isSignup ? "Sign in" : "Create an account"}
            </Link>
          </p>
        </section>
      </main>

      <footer className="auth-footer">
        <ul className="auth-footer-links">
          <li>
            <Link href="/privacy">Privacy</Link>
          </li>
          <li>
            <Link href="/terms">Terms</Link>
          </li>
          <li>
            <Link href="/cookies">Cookies</Link>
          </li>
        </ul>
        <p>© 2026 zone2.fyi</p>
      </footer>
    </div>
  );
}
