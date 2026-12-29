import type { Metadata } from "next";

/** Identity and links. Copied from the main site's src/lib/site.ts; keep the two in step. */
export const site = {
  /** The public origin. Canonicals, sitemaps and share images use it, never the Vercel URL. */
  url: (process.env.NEXT_PUBLIC_SITE_URL || "https://www.prashantsinha.dev").replace(/\/$/, ""),
  base: "/roadmaps",
  name: "Prashant Sinha",
  portfolioUrl: "https://portfolio.prashantsinha.dev",
  location: "Raipur, Chhattisgarh, India",
  social: {
    github: "https://github.com/prashantsinha3698",
    linkedin: "https://www.linkedin.com/in/prashant-sinha3",
    codewars: "https://www.codewars.com/users/prashant.sinha",
  },
} as const;

/** The main site's navigation. Plain links: they leave this app. */
export const mainNav = [
  { href: "/", label: "Home" },
  { href: "/writing", label: "Writing" },
  { href: "/roadmaps", label: "Roadmaps" },
  { href: "/now", label: "Now" },
] as const;

/** Absolute public URL for a path inside this app ("/python-developer/..."). */
export const publicUrl = (path: string) => `${site.url}${site.base}${path}`;

export function pageMeta({ path, title, description, share, article, index = true }: { path: string; title: string; description: string; share: string; article?: string; index?: boolean }): Metadata {
  const url = publicUrl(path);
  const images = [{ url: publicUrl(`/${share}/share.png`), width: 1200, height: 630, alt: title }];
  const shared = { url, siteName: site.name, locale: "en_IN", title, description, images };
  return {
    title, description,
    alternates: { canonical: url },
    ...(index ? {} : { robots: { index: false, follow: true } }),
    openGraph: article ? { type: "article", modifiedTime: article, authors: [site.url], ...shared } : { type: "website", ...shared },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

export const ldJson = (data: object) => ({ __html: JSON.stringify(data).replace(/</g, "\\u003c") });
export const PERSON_ID = `${site.url}/#person`;
