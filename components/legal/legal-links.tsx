import Link from "next/link";
import { cn } from "@/lib/utils";

const LEGAL_LINKS = [
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
  { href: "/cookies", label: "Cookies" },
  { href: "/security", label: "Security" },
] as const;

export function LegalLinks({
  className,
  currentPath,
}: {
  className?: string;
  currentPath?: string;
}) {
  return (
    <nav aria-label="Policies" className={cn("lp-legal-links", className)}>
      {LEGAL_LINKS.map((link) => {
        const isCurrent = link.href === currentPath;
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={isCurrent ? "page" : undefined}
            className="lp-legal-link"
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
