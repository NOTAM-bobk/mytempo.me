"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown, ExternalLink, Menu } from "lucide-react";
import { AuthDialogButton } from "@/components/marketing/auth-dialog-button";
import {
  INSIDE_LINKS,
  LEGAL_LINKS,
  type LandingLink,
} from "@/components/marketing/landing-links";

function NavItemLink({
  link,
  className,
  onNavigate,
}: {
  link: LandingLink;
  className: string;
  onNavigate?: () => void;
}) {
  if (link.external) {
    return (
      <a
        href={link.href}
        className={className}
        target="_blank"
        rel="noopener noreferrer"
        onClick={onNavigate}
      >
        <span>{link.label}</span>
        <ExternalLink
          aria-hidden="true"
          className="lp-dropdown-ext"
          strokeWidth={1.75}
        />
        <span className="lp-sr"> (opens in a new tab)</span>
      </a>
    );
  }
  if (link.href.startsWith("#")) {
    return (
      <a href={link.href} className={className} onClick={onNavigate}>
        {link.label}
      </a>
    );
  }
  return (
    <Link href={link.href} className={className} onClick={onNavigate}>
      {link.label}
    </Link>
  );
}

/**
 * Text trigger with an animated dropdown panel. Opens on hover for mouse
 * users and on click or keyboard for everyone; Escape and outside clicks
 * close it.
 */
function NavDropdown({
  label,
  links,
  wide,
}: {
  label: string;
  links: readonly LandingLink[];
  wide?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  useEffect(
    () => () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
    },
    [],
  );

  function cancelClose() {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  }

  function scheduleClose() {
    cancelClose();
    closeTimer.current = setTimeout(() => setOpen(false), 140);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape" && open) {
      setOpen(false);
      buttonRef.current?.focus();
    }
  }

  return (
    <div
      ref={rootRef}
      className="lp-dropdown"
      data-open={open ? "" : undefined}
      onPointerEnter={(event) => {
        if (event.pointerType !== "mouse") return;
        cancelClose();
        setOpen(true);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") scheduleClose();
      }}
      onKeyDown={handleKeyDown}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        className="lp-nav-link lp-nav-trigger"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        {label}
        <ChevronDown
          aria-hidden="true"
          className="lp-nav-chevron"
          strokeWidth={1.9}
        />
      </button>
      <div
        id={panelId}
        className={wide ? "lp-dropdown-panel lp-dropdown-wide" : "lp-dropdown-panel"}
      >
        <ul role="list">
          {links.map((link, index) => (
            <li
              key={link.href}
              style={{ "--lp-i": index } as CSSProperties}
            >
              <NavItemLink
                link={link}
                className="lp-dropdown-link"
                onNavigate={() => setOpen(false)}
              />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function MobileGroup({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <details className="lp-mobile-group">
      <summary className="lp-mobile-link">
        <span>{label}</span>
        <ChevronDown aria-hidden="true" strokeWidth={1.75} />
      </summary>
      <div className="lp-mobile-sub">{children}</div>
    </details>
  );
}

/**
 * Sticky header: brand, text navigation with animated dropdowns, and a
 * sign-up call to action on desktop, with a disclosure menu and the same CTA
 * on phones.
 */
export function LandingNav() {
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const summaryRef = useRef<HTMLElement>(null);

  function closeMenu() {
    if (detailsRef.current) detailsRef.current.open = false;
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDetailsElement>) {
    if (event.key !== "Escape" || !detailsRef.current?.open) return;
    closeMenu();
    summaryRef.current?.focus();
  }

  return (
    <header className="lp-header">
      <div className="lp-container lp-header-inner">
        <Link href="/" className="lp-brand" aria-label="zone2.fyi home">
          {/* Fixed local icon, so the plain image element stays crisp. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/brand-mark.png"
            width={32}
            height={32}
            alt=""
            draggable={false}
          />
          <span>zone2.fyi</span>
        </Link>

        <nav aria-label="Primary" className="lp-nav">
          <NavDropdown label="Inside the app" links={INSIDE_LINKS} />
          <Link href="/blog" className="lp-nav-link">
            Blog
          </Link>
          <Link href="/compare" className="lp-nav-link">
            Compare
          </Link>
          <a href="#privacy" className="lp-nav-link">
            Privacy
          </a>
          <NavDropdown label="Legal" links={LEGAL_LINKS} wide />
        </nav>

        <div className="lp-header-cta">
          <AuthDialogButton mode="signup" className="lp-nav-cta">
            Sign up
            <span className="lp-nav-cta-icon" aria-hidden="true">
              <ArrowRight strokeWidth={1.9} />
            </span>
          </AuthDialogButton>
        </div>

        <details
          ref={detailsRef}
          className="lp-mobile-menu"
          onKeyDown={handleKeyDown}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) closeMenu();
          }}
        >
          <summary
            ref={summaryRef}
            className="lp-menu-toggle"
            aria-label="Menu"
          >
            <Menu aria-hidden="true" strokeWidth={1.75} />
          </summary>
          <nav aria-label="Menu" className="lp-mobile-panel">
            <MobileGroup label="Inside the app">
              {INSIDE_LINKS.map((link) => (
                <NavItemLink
                  key={link.href}
                  link={link}
                  className="lp-mobile-sublink"
                  onNavigate={closeMenu}
                />
              ))}
            </MobileGroup>
            <Link href="/blog" onClick={closeMenu} className="lp-mobile-link">
              Blog
            </Link>
            <Link href="/compare" onClick={closeMenu} className="lp-mobile-link">
              Compare
            </Link>
            <a href="#privacy" onClick={closeMenu} className="lp-mobile-link">
              Privacy
            </a>
            <MobileGroup label="Legal">
              {LEGAL_LINKS.map((link) => (
                <NavItemLink
                  key={link.href}
                  link={link}
                  className="lp-mobile-sublink"
                  onNavigate={closeMenu}
                />
              ))}
            </MobileGroup>
            <AuthDialogButton
              mode="signup"
              onNavigate={closeMenu}
              className="lp-mobile-cta"
            >
              Sign up
              <ArrowRight aria-hidden="true" strokeWidth={1.9} />
            </AuthDialogButton>
          </nav>
        </details>
      </div>
    </header>
  );
}
