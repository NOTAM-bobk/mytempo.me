import Link from "next/link";
import { ArrowRight, Menu } from "lucide-react";
import { AuthDialogButton } from "@/components/marketing/auth-dialog-button";

const NAV_LINKS = [
  { href: "/blog", label: "Blog" },
  { href: "/compare", label: "Compare" },
  { href: "/#inside", label: "Inside the app" },
  { href: "/privacy", label: "Privacy" },
] as const;

export function ContentHeader() {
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
          {NAV_LINKS.map((link) => (
            <Link key={link.href} href={link.href} className="lp-nav-link">
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="lp-header-cta">
          <AuthDialogButton mode="signup" className="lp-nav-cta">
            Sign up
            <span className="lp-nav-cta-icon" aria-hidden="true">
              <ArrowRight strokeWidth={1.9} />
            </span>
          </AuthDialogButton>
        </div>

        <details className="lp-mobile-menu">
          <summary className="lp-menu-toggle" aria-label="Menu">
            <Menu aria-hidden="true" strokeWidth={1.75} />
          </summary>
          <nav aria-label="Menu" className="lp-mobile-panel">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="lp-mobile-link"
              >
                {link.label}
              </Link>
            ))}
            <AuthDialogButton mode="signup" className="lp-mobile-cta">
              Sign up
              <ArrowRight aria-hidden="true" strokeWidth={1.9} />
            </AuthDialogButton>
          </nav>
        </details>
      </div>
    </header>
  );
}
