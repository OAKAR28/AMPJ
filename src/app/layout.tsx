import { ThemeProvider } from "@/features/theme/ThemeProvider";
import {
  DEFAULT_THEME,
  THEME_IDS,
  THEME_STORAGE_KEY,
} from "@/features/theme/themeConfig";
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
  weight: ["400", "500", "600", "700"],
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
  themeColor: "#0C0C0C",
  width: "device-width",
  initialScale: 1,
};

const THEME_INIT_SCRIPT = `(function(){try{var k=${JSON.stringify(THEME_STORAGE_KEY)};var v=localStorage.getItem(k);var ok=${JSON.stringify(THEME_IDS)};var d=${JSON.stringify(DEFAULT_THEME)};if(v&&ok.indexOf(v)!==-1){document.documentElement.dataset.theme=v;}else{document.documentElement.dataset.theme=d;if(v){localStorage.setItem(k,d);}}}catch(e){document.documentElement.dataset.theme=${JSON.stringify(DEFAULT_THEME)};}})();`;

interface RootLayoutProps {
  children: ReactNode;
}

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html
      lang="en"
      data-theme={DEFAULT_THEME}
      suppressHydrationWarning
      className={`${outfit.variable} ${dmSans.variable} ${ibmPlexMono.variable} ${notoSerifSc.variable} ${shipporiMincho.variable} ${notoSansKr.variable}`}
    >
      <head>
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: Static zero-FOUC theme bootstrap using constant JSON-serialized keys */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-dvh bg-canvas text-ink font-sans antialiased selection:bg-ink selection:text-canvas">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
