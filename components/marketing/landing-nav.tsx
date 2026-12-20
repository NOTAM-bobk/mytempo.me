"use client";

import { useRef, type KeyboardEvent } from "react";
import Link from "next/link";
import { ArrowRight, Menu } from "lucide-react";

const LINKS = [
  { href: "#inside", label: "Inside the app" },
  { href: "#privacy", label: "Privacy" },
] as const;

/**
 * Sticky header: brand, pill navigation, and a Garmin-first call to action on
 * desktop, with a disclosure menu and the same CTA on phones.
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
        <Link href="/" className="lp-brand" aria-label="mytempo.me home">
          {/* Fixed local icon, so the plain image element stays crisp. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/brand-mark.png"
            width={32}
            height={32}
            alt=""
            draggable={false}
          />
          <span>mytempo.me</span>
        </Link>

        <nav aria-label="Primary" className="lp-nav">
          {LINKS.map((link) => (
            <a key={link.href} href={link.href} className="lp-nav-link">
              {link.label}
            </a>
          ))}
        </nav>

        <div className="lp-header-cta">
          <a href="#connect" className="lp-nav-cta">
            Connect Garmin
            <span className="lp-nav-cta-icon" aria-hidden="true">
              <ArrowRight strokeWidth={1.9} />
            </span>
          </a>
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
            {LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={closeMenu}
                className="lp-mobile-link"
              >
                {link.label}
              </a>
            ))}
            <a
              href="#connect"
              onClick={closeMenu}
              className="lp-mobile-cta"
            >
              Connect Garmin
              <ArrowRight aria-hidden="true" strokeWidth={1.9} />
            </a>
          </nav>
        </details>
      </div>
    </header>
  );
}
