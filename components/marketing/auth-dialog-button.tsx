"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Eye,
  EyeOff,
  LoaderCircle,
  Mail,
  X,
} from "lucide-react";
import { ApiClientError, apiJson } from "@/lib/api-client";

type AuthMode = "signup" | "login";

type AuthResponse = {
  ok: true;
  home: string;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Button that opens the email/password sign-up or sign-in dialog.
 * Google (Gmail) sign-in is shown greyed out as coming soon.
 */
export function AuthDialogButton({
  mode: initialMode = "signup",
  className,
  children,
  onOpen,
  onNavigate,
}: {
  mode?: AuthMode;
  className?: string;
  children: ReactNode;
  onOpen?: () => void;
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const emailId = useId();
  const emailErrorId = useId();
  const passwordId = useId();
  const passwordErrorId = useId();
  const gmailNoteId = useId();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
  }>({});

  const isSignup = mode === "signup";

  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    const previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    const focusTimer = window.setTimeout(() => emailRef.current?.focus(), 30);
    return () => {
      window.clearTimeout(focusTimer);
      document.documentElement.style.overflow = previousOverflow;
      if (dialog.open) dialog.close();
    };
  }, [open]);

  function openDialog() {
    setMode(initialMode);
    setError(null);
    setFieldErrors({});
    setPassword("");
    setShowPassword(false);
    setPending(false);
    onOpen?.();
    setOpen(true);
  }

  function closeDialog() {
    if (pending) return;
    setOpen(false);
    onNavigate?.();
  }

  function switchMode(next: AuthMode) {
    if (pending) return;
    setMode(next);
    setError(null);
    setFieldErrors({});
    setPassword("");
    setShowPassword(false);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError(null);
    setFieldErrors({});

    const trimmedEmail = email.trim();
    const nextErrors: { email?: string; password?: string } = {};
    if (!trimmedEmail || !EMAIL_PATTERN.test(trimmedEmail)) {
      nextErrors.email = "Enter a valid email address.";
    }
    if (isSignup) {
      if (password.length < 8) {
        nextErrors.password = "Use at least 8 characters for your password.";
      } else if (password.length > 128) {
        nextErrors.password = "Keep your password to 128 characters or fewer.";
      }
    } else if (!password) {
      nextErrors.password = "Enter your password.";
    } else if (password.length > 128) {
      nextErrors.password = "Keep your password to 128 characters or fewer.";
    }
    if (nextErrors.email || nextErrors.password) {
      setFieldErrors(nextErrors);
      return;
    }

    setPending(true);
    try {
      const data = await apiJson<AuthResponse>(
        isSignup ? "/api/auth/signup" : "/api/auth/login",
        {
          method: "POST",
          body: JSON.stringify({ email: trimmedEmail, password }),
        },
      );
      onNavigate?.();
      router.replace(data.home);
      router.refresh();
    } catch (caught) {
      if (caught instanceof ApiClientError) {
        if (caught.field === "email" || caught.field === "password") {
          setFieldErrors({ [caught.field]: caught.message });
        } else {
          setError(caught.message);
        }
      } else {
        setError("Could not reach the server. Check your connection and try again.");
      }
      setPending(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className={className}
        onClick={openDialog}
        aria-haspopup="dialog"
      >
        {children}
      </button>

      {open ? (
        <dialog
          ref={dialogRef}
          className="lp-auth-dialog"
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
          onClose={() => {
            if (!pending) setOpen(false);
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget) closeDialog();
          }}
        >
          <div className="lp-auth-panel">
            <div className="lp-auth-top">
              <span className="lp-paper-kicker">zone2.fyi account</span>
              <button
                type="button"
                className="lp-auth-close"
                onClick={closeDialog}
                aria-label="Close dialog"
                disabled={pending}
              >
                <X aria-hidden="true" strokeWidth={1.8} />
              </button>
            </div>

            <h2 id={titleId} className="lp-auth-heading">
              {isSignup ? "Create your account" : "Sign in to zone2.fyi"}
            </h2>
            <p id={descriptionId} className="lp-auth-sub">
              {isSignup
                ? "Use email and password for now. Your account makes a public ID and saves Progress, Athlete Brain, Automation, settings, and added calendar events."
                : "Sign in to load your public ID, saved progress, and connected setup."}
            </p>

            <form className="lp-auth-form" onSubmit={handleSubmit} noValidate>
              <div className="lp-auth-field">
                <label htmlFor={emailId}>Email</label>
                <input
                  ref={emailRef}
                  id={emailId}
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
                  disabled={pending}
                  aria-invalid={fieldErrors.email ? true : undefined}
                  aria-describedby={fieldErrors.email ? emailErrorId : undefined}
                  className="lp-auth-input"
                />
                {fieldErrors.email ? (
                  <p id={emailErrorId} role="alert" className="lp-auth-field-error">
                    {fieldErrors.email}
                  </p>
                ) : null}
              </div>

              <div className="lp-auth-field">
                <label htmlFor={passwordId}>Password</label>
                <div className="lp-auth-password">
                  <input
                    id={passwordId}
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
                    placeholder={isSignup ? "At least 8 characters" : "Your password"}
                    disabled={pending}
                    aria-invalid={fieldErrors.password ? true : undefined}
                    aria-describedby={
                      fieldErrors.password ? passwordErrorId : undefined
                    }
                    className="lp-auth-input lp-auth-input-password"
                  />
                  <button
                    type="button"
                    className="lp-auth-eye"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    disabled={pending}
                  >
                    {showPassword ? (
                      <EyeOff aria-hidden="true" strokeWidth={1.75} />
                    ) : (
                      <Eye aria-hidden="true" strokeWidth={1.75} />
                    )}
                  </button>
                </div>
                {fieldErrors.password ? (
                  <p id={passwordErrorId} role="alert" className="lp-auth-field-error">
                    {fieldErrors.password}
                  </p>
                ) : isSignup ? (
                  <p className="lp-auth-hint">Use 8 or more characters.</p>
                ) : null}
              </div>

              {error ? (
                <p role="alert" className="lp-auth-error">
                  {error}
                </p>
              ) : null}

              <button
                type="submit"
                className="lp-auth-submit"
                disabled={pending}
              >
                {pending ? (
                  <LoaderCircle
                    aria-hidden="true"
                    className="lp-btn-icon lp-spin"
                  />
                ) : null}
                {pending
                  ? isSignup
                    ? "Creating account..."
                    : "Signing in..."
                  : isSignup
                    ? "Create account"
                    : "Sign in"}
                {pending ? null : (
                  <ArrowRight aria-hidden="true" className="lp-btn-icon" />
                )}
              </button>
            </form>

            <div className="lp-auth-divider" aria-hidden="true">
              <span>or</span>
            </div>

            <button
              type="button"
              className="lp-auth-oauth"
              disabled
              aria-describedby={gmailNoteId}
              title="Gmail sign-in is coming soon. Use email and password for now."
            >
              <Mail aria-hidden="true" className="lp-auth-oauth-icon" />
              <span>Continue with Gmail</span>
              <span className="lp-auth-soon">Coming soon</span>
            </button>
            <p id={gmailNoteId} className="lp-auth-hint lp-auth-gmail-note">
              Gmail sign-in is not available yet. Create an account with email
              and password for now.
            </p>

            <p className="lp-auth-switch">
              {isSignup ? "Already have an account?" : "New to zone2.fyi?"}{" "}
              <button
                type="button"
                onClick={() => switchMode(isSignup ? "login" : "signup")}
                disabled={pending}
              >
                {isSignup ? "Sign in" : "Create an account"}
              </button>
            </p>
          </div>
        </dialog>
      ) : null}
    </>
  );
}
