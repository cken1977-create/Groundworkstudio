import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

// Portal-first site (Oct 22 2026). Retired pages redirect permanently (308).
// /food-trucks is retired with no redirect: it 404s like any unknown path.
const PORTAL_ORIGIN = (process.env.PORTAL_ORIGIN || process.env.NEXT_PUBLIC_PORTAL_ORIGIN || "https://portal.yakini.digital").replace(/\/$/, "");
const PORTAL_SIGN_IN = `${PORTAL_ORIGIN}/enter`;
// Nov 10 2026 (Clarence approved): v2 immersive site with the valley film opening.
// Roll back by setting this back to "https://yakini-immersive-concept.vercel.app" (or Instant Rollback in Vercel).
const IMMERSIVE_ORIGIN = (process.env.IMMERSIVE_ORIGIN || "https://yakini-immersive-v2.vercel.app").replace(/\/$/, "");

// /watch videos stream from the public video store. This header only limits
// where video and audio may load from on those pages; nothing else changes.
const WATCH_MEDIA_CSP = "media-src 'self' https://ec22ch0piqcoe7i7.public.blob.vercel-storage.com"

const nextConfig: NextConfig = {
  // Shared code moved out of this app for Yakini Builder (Phase 0): brand reader + pricing.
  transpilePackages: ["@yakini/brand", "@yakini/pricing"],
  // Serve next/image as AVIF where the browser supports it, WebP otherwise.
  images: { formats: ['image/avif', 'image/webp'] },
  async headers() {
    return [
      { source: '/watch', headers: [{ key: 'Content-Security-Policy', value: WATCH_MEDIA_CSP }] },
      { source: '/watch/:path*', headers: [{ key: 'Content-Security-Policy', value: WATCH_MEDIA_CSP }] },
    ]
  },
  // Home page (Nov 9 2026, Clarence approved): / is the immersive walkthrough, built and deployed
  // from its own project (yakini-immersive-concept) and served here through rewrites so every other
  // yakini.digital path keeps running in this app. Its static files live under /assets, /audio,
  // /rooms, /ad, /hero, /kit-cards and /favicon.svg (none of which exist in this app). The old home is now /portal.
  async rewrites() {
    return {
      beforeFiles: [
        { source: "/", destination: `${IMMERSIVE_ORIGIN}/` },
        { source: "/es", destination: `${IMMERSIVE_ORIGIN}/es` },
        { source: "/es/", destination: `${IMMERSIVE_ORIGIN}/es/` },
        { source: "/es/demo", destination: `${IMMERSIVE_ORIGIN}/es/demo` },
        { source: "/es/demo/", destination: `${IMMERSIVE_ORIGIN}/es/demo/` },
        { source: "/assets/:path*", destination: `${IMMERSIVE_ORIGIN}/assets/:path*` },
        { source: "/audio/:path*", destination: `${IMMERSIVE_ORIGIN}/audio/:path*` },
        { source: "/rooms/:path*", destination: `${IMMERSIVE_ORIGIN}/rooms/:path*` },
        { source: "/ad/:path*", destination: `${IMMERSIVE_ORIGIN}/ad/:path*` },
        { source: "/favicon.svg", destination: `${IMMERSIVE_ORIGIN}/favicon.svg` },
        { source: "/hero/:path*", destination: `${IMMERSIVE_ORIGIN}/hero/:path*` },
        { source: "/kit-cards/:path*", destination: `${IMMERSIVE_ORIGIN}/kit-cards/:path*` },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  async redirects() {
    return [
      // Nov 20 2026: the Terms of Service live with the portal (one source of truth). Temporary (307)
      // so a dedicated yakini.digital/terms page can replace it later without stale browser caches.
      { source: "/terms", destination: `${PORTAL_ORIGIN}/terms`, permanent: false },
      { source: "/es/terms", destination: `${PORTAL_ORIGIN}/es/terms`, permanent: false },
      { source: "/es/privacy", destination: "/privacy?lang=es", permanent: false },
      { source: "/platforms", destination: "/custom-builds", permanent: true },
      { source: "/platforms/:path*", destination: "/custom-builds", permanent: true },
      { source: "/intelligence", destination: "/portal#portal", permanent: true },
      { source: "/intelligence/:path*", destination: "/portal#portal", permanent: true },
      { source: "/process", destination: "/how-it-works", permanent: true },
      { source: "/process/:path*", destination: "/how-it-works", permanent: true },
      { source: "/client", destination: PORTAL_SIGN_IN, permanent: true },
      { source: "/client/:path*", destination: PORTAL_SIGN_IN, permanent: true },
    ];
  },
};

export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG ?? "yakini",
  project: process.env.SENTRY_PROJECT ?? "yakini-digital",
  // Only print source-map upload logs in CI
  silent: !process.env.CI,
  // Skip source-map upload unless SENTRY_AUTH_TOKEN is present (follow-up)
  sourcemaps: {
    disable: !process.env.SENTRY_AUTH_TOKEN,
  },
});
