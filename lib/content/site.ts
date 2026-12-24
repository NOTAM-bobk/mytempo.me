export const SITE_URL = "https://zone2.fyi";
export const SITE_NAME = "zone2.fyi";
export const CONTENT_UPDATED = "2026-12-23";

/** Public contact details for the owner of zone2.fyi, used in footers and legal pages. */
export const SITE_CONTACT = {
  email: "train@zone2.fyi",
  phone: "(763) 250-5401",
  phoneHref: "tel:+17632505401",
  city: "Minneapolis",
  region: "MN",
  location: "Minneapolis, MN",
} as const;

/** The shared link preview image (1200 x 630) used by every public page. */
export const SHARE_IMAGE = {
  url: "/og/zone2-share.png",
  width: 1200,
  height: 630,
  alt: "zone2.fyi: your training week, at your own tempo. A private training dashboard for intervals.icu and Garmin Connect.",
} as const;

/** Open Graph and Twitter fields for a public page, with the share image. */
export function shareMetadata({
  title,
  description,
  path,
  type = "website",
  publishedTime,
  modifiedTime,
}: {
  title: string;
  description: string;
  path: string;
  type?: "website" | "article";
  publishedTime?: string;
  modifiedTime?: string;
}) {
  return {
    openGraph: {
      type,
      siteName: SITE_NAME,
      locale: "en_US",
      title,
      description,
      url: path,
      images: [SHARE_IMAGE],
      ...(type === "article" ? { publishedTime, modifiedTime } : {}),
    },
    twitter: {
      card: "summary_large_image" as const,
      title,
      description,
      images: [SHARE_IMAGE.url],
    },
  };
}

export function formatContentDate(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function readingTimeLabel(minutes: number): string {
  return `${minutes} min read`;
}
