import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, Jersey_25 } from "next/font/google";
import CopyCode from "@/components/CopyCode";
import ScrollProgress from "@/components/ScrollProgress";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { site } from "@/lib/site";
import "./tokens.css";
import "./brand.css";
import "./app.css";

const plexSans = IBM_Plex_Sans({ variable: "--font-plex-sans", subsets: ["latin"], weight: ["400", "500", "600", "700"], display: "swap" });
const plexMono = IBM_Plex_Mono({ variable: "--font-plex-mono", subsets: ["latin"], weight: ["400", "600", "700"], display: "swap" });
const jersey = Jersey_25({ variable: "--font-jersey", subsets: ["latin"], weight: "400", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: `Roadmaps · ${site.name}`, template: `%s · ${site.name}` },
  authors: [{ name: site.name, url: site.url }],
  robots: { googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 } },
  // Served by the main site, at the same root paths the other apps use.
  icons: {
    icon: [{ url: `${site.url}/favicon.ico`, sizes: "any" }, { url: `${site.url}/avatar.svg`, type: "image/svg+xml" }],
    apple: `${site.url}/icon.png`,
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f0e8" },
    { media: "(prefers-color-scheme: dark)", color: "#0e1012" },
  ],
};

// Before paint: dark by default, using the "theme" key shared with the main site and the Salesforce roadmap.
const bootScript = `(function(){var d=document.documentElement,t='dark';try{t=localStorage.getItem('theme')==='light'?'light':'dark'}catch(e){}d.setAttribute('data-theme',t)})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${plexSans.variable} ${plexMono.variable} ${jersey.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
        {/* Google Analytics and the cookie choice. One file for all the sites, kept in prashantsinha-dev/public. */}
        <script async src="https://www.prashantsinha.dev/analytics.js" />
      </head>
      <body suppressHydrationWarning>
        <a className="skip-link" href="#main">Skip to content</a>
        <ScrollProgress />
        <SiteHeader />
        {children}
        <SiteFooter />
        <CopyCode />
      </body>
    </html>
  );
}
