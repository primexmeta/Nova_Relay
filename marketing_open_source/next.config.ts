import path from "node:path";
import type { NextConfig } from "next";

// Monorepo root (apps/web → ../..). Dependencies are hoisted there, so file tracing
// for the standalone build and Turbopack both have to start from it.
const monorepoRoot = path.join(__dirname, "../..");

const nextConfig: NextConfig = {
  // `NEXT_DIST_DIR=.next-build next build` builds elsewhere, so a build never disturbs a running `next dev` (its cache is .next/dev)
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  // browsers: do not guess content types, never frame the dashboard, send little to other sites, and ask for no device access
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        ],
      },
    ];
  },
  // `bun run build:release` sets NEXT_OUTPUT=standalone to produce a self-contained
  // server (.next/standalone) that ships without node_modules. Vercel builds are unchanged.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  outputFileTracingRoot: monorepoRoot,
  turbopack: { root: monorepoRoot },
  images: {
    // Self-hosters bring their own Supabase project, so any host serving
    // Supabase public storage is allowed (local Supabase runs on http).
    remotePatterns: [
      { protocol: "https", hostname: "**", pathname: "/storage/v1/object/public/**" },
      { protocol: "http", hostname: "**", pathname: "/storage/v1/object/public/**" },
    ],
  },
};

export default nextConfig;
