import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // `NEXT_DIST_DIR=.next-build next build` builds elsewhere, so a build never disturbs a running `next dev` (its cache is .next/dev)
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  // `npm run dev` only allows localhost by default; without this, opening http://127.0.0.1:3000 loads a page whose
  // buttons do nothing (dev assets and server actions are refused)
  allowedDevOrigins: ["127.0.0.1"],
  // browsers: do not guess content types, never frame the dashboard, send little to other sites, and ask for no device access
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(), payment=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        ],
      },
    ];
  },
  turbopack: { root: __dirname },
  // Packages only the custom server (server.ts) loads; keep them out of any Next bundle.
  serverExternalPackages: ["whatsapp-web.js", "puppeteer", "puppeteer-core", "qrcode-terminal", "pg"],
};

export default nextConfig;
