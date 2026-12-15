import path from "node:path";
import type { NextConfig } from "next";

/**
 * Served at prashantsinha.dev/roadmaps/<roadmap> through rewrites in the main site
 * (see ROUTING_PLAN.md). basePath keeps this app's pages and its /_next files under
 * /roadmaps, so they can't collide with the main site's own /_next.
 */
const nextConfig: NextConfig = {
  basePath: "/roadmaps",
  poweredByHeader: false,
  turbopack: { root: path.resolve(import.meta.dirname) },
  // Opened directly on the Vercel URL or in local dev, send the bare domain somewhere useful.
  async redirects() {
    return [{ source: "/", destination: "/roadmaps", basePath: false, permanent: false }];
  },
  async rewrites() {
    return [{ source: "/:roadmap/sitemap.xml", destination: "/:roadmap/sitemap-pages" }];
  },
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ],
    }];
  },
};

export default nextConfig;
