import type { Viewport } from "next";
import type { ReactNode } from "react";
import { Inter, Source_Serif_4 } from "next/font/google";
import "./auth.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-auth-sans",
  display: "swap",
});

const sourceSerif = Source_Serif_4({
  subsets: ["latin"],
  variable: "--font-auth-serif",
  display: "swap",
});

// The sign-in pages use the ivory paper surface, so browser chrome and
// native controls match them even when the app theme is dark.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#faf9f5",
  colorScheme: "light",
};

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className={`${inter.variable} ${sourceSerif.variable} auth-root`}>
      {children}
    </div>
  );
}
