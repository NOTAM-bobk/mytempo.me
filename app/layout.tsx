import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import "allo-font/friendly";
import "./globals.css";
import { ServiceWorkerRegister } from "@/components/app/service-worker-register";
import { getThemeInitScript } from "@/lib/prefs";

export const dynamic = "force-dynamic";

const SITE_NAME = "mytempo.me";
const SITE_URL = "https://mytempo.me";
const SITE_TITLE = "mytempo.me — Training dashboard";
const SITE_DESCRIPTION =
  "mytempo.me is a calm training dashboard for intervals.icu and Garmin Connect. See your calendar, activities, fitness, and recovery in one place.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE,
    template: `%s · ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: [
    "mytempo",
    "mytempo.me",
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
  },
  twitter: {
    card: "summary",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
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
    title: "mytempo.me",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eff0ec" },
    { media: "(prefers-color-scheme: dark)", color: "#081316" },
  ],
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: getThemeInitScript() }}
        />
      </head>
      <body className="min-h-dvh bg-background font-sans text-on-surface antialiased">
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
