import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import "@fontsource-variable/anybody/wdth.css";
import "@fontsource-variable/onest/index.css";
import "uplot/dist/uPlot.min.css";
import "leaflet/dist/leaflet.css";
import "./globals.css";
import { AppProviders } from "@/components/providers/app-providers";
import { getThemeInitScript } from "@/lib/prefs";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    default: "Splitline — Training dashboard",
    template: "%s · Splitline",
  },
  description:
    "A fast, phone-first training dashboard for intervals.icu. See your calendar, activities, fitness, and wellness in one place.",
  applicationName: "Splitline",
  robots: { index: false, follow: false },
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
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
    title: "Splitline",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eef4f1" },
    { media: "(prefers-color-scheme: dark)", color: "#051317" },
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
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
