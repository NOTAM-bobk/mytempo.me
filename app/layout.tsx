import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Geist, Geist_Mono } from "next/font/google";
import "allo-font/friendly";
import "./globals.css";
import { ServiceWorkerRegister } from "@/components/app/service-worker-register";
import { SHARE_IMAGE } from "@/lib/content/site";
import { getThemeInitScript } from "@/lib/prefs";

export const dynamic = "force-dynamic";

// shadcn/ui's typefaces. Self-hosted by next/font, so the CSP font-src 'self'
// still holds. Allo stays loaded as the fallback stack.
const geistSans = Geist({ subsets: ["latin"], variable: "--font-geist-sans" });
const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
});

const SITE_NAME = "zone2.fyi";
const SITE_URL = "https://zone2.fyi";
const SITE_TITLE = "zone2.fyi — Training dashboard";
const SITE_DESCRIPTION =
  "zone2.fyi is a clean, data-heavy training dashboard for intervals.icu and Garmin Connect. See your calendar, activities, fitness, and recovery in one place, with Coach mode for adding athletes and planning their training.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE,
    template: `%s · ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: [
    "zone2",
    "zone2.fyi",
    "training dashboard",
    "intervals.icu",
    "Garmin Connect",
    "running",
    "cycling",
    "triathlon",
  ],
  authors: [{ name: "Sawyer Schulz" }],
  creator: "Sawyer Schulz",
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true },
  },
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    locale: "en_US",
    images: [SHARE_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [SHARE_IMAGE.url],
  },
  icons: {
    icon: [
      { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      {
        url: "/icons/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
  appleWebApp: {
    capable: true,
    title: "zone2.fyi",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable}`}
    >
      <head>
        <script
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: getThemeInitScript() }}
        />
        <script
          async
          nonce={nonce}
          src="https://www.googletagmanager.com/gtm.js?id=GTM-53SZFHXL"
        />
        <script
          nonce={nonce}
          dangerouslySetInnerHTML={{
            __html: `
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
`,
          }}
        />
        <script
          defer
          nonce={nonce}
          src="https://app.datasite.sh/script.js"
          data-website-id="043ea88b-e820-4438-94ae-b3d14fb3be4b"
          data-do-not-track="true"
          data-no-visitor-id="true"
        />
      </head>
      <body className="min-h-dvh bg-background font-sans text-on-surface antialiased">
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
