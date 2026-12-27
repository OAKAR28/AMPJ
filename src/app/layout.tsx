import type { Metadata, Viewport } from "next";
import {
  DM_Sans,
  IBM_Plex_Mono,
  Noto_Sans_KR,
  Noto_Serif_SC,
  Outfit,
  Shippori_Mincho,
} from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const outfit = Outfit({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-outfit",
  display: "swap",
});

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-dm-sans",
  display: "swap",
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-ibm-plex-mono",
  display: "swap",
});

const notoSerifSc = Noto_Serif_SC({
  weight: ["500", "700"],
  variable: "--font-noto-serif-sc",
  display: "swap",
  preload: false,
});

const shipporiMincho = Shippori_Mincho({
  weight: ["500", "600", "700"],
  variable: "--font-shippori-mincho",
  display: "swap",
  preload: false,
});

const notoSansKr = Noto_Sans_KR({
  weight: ["500", "600", "700"],
  variable: "--font-noto-sans-kr",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  title: {
    default: "milano asia — Asian restaurants & markets in Milan",
    template: "%s — milano asia",
  },
  description:
    "Strictly Asian restaurants, dumpling windows, noodle houses, and neighborhood Asian markets across Milan with verified hours and one-tap device directions.",
};

export const viewport: Viewport = {
  themeColor: "#FAF3E8",
  width: "device-width",
  initialScale: 1,
};

interface RootLayoutProps {
  children: ReactNode;
}

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html
      lang="en"
      className={`${outfit.variable} ${dmSans.variable} ${ibmPlexMono.variable} ${notoSerifSc.variable} ${shipporiMincho.variable} ${notoSansKr.variable}`}
    >
      <body className="min-h-dvh bg-canvas text-ink font-sans antialiased selection:bg-ink selection:text-canvas">
        {children}
      </body>
    </html>
  );
}
