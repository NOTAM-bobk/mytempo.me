import { Mail, MapPin, Phone } from "lucide-react";
import { SITE_CONTACT } from "@/lib/content/site";

/**
 * Public owner contact: email, phone, and home base. Shared by the landing
 * footer, the content footer, and the legal pages so they never drift apart.
 */
export function OwnerDetails({ className }: { className?: string }) {
  return (
    <div className={className}>
      <p className="lp-owner-title">Contact the owner</p>
      <p className="lp-owner-note">
        zone2.fyi is made and run by its owner in {SITE_CONTACT.location}.
      </p>
      <ul className="lp-owner-links" role="list">
        <li>
          <Mail aria-hidden="true" strokeWidth={1.75} />
          <a href={`mailto:${SITE_CONTACT.email}`}>{SITE_CONTACT.email}</a>
        </li>
        <li>
          <Phone aria-hidden="true" strokeWidth={1.75} />
          <a href={SITE_CONTACT.phoneHref}>{SITE_CONTACT.phone}</a>
        </li>
        <li>
          <MapPin aria-hidden="true" strokeWidth={1.75} />
          <span>{SITE_CONTACT.location}</span>
        </li>
      </ul>
    </div>
  );
}
