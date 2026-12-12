import type { NextConfig } from "next";
import type { RemotePattern } from "next/dist/shared/lib/image-config";

// Images from Supabase public storage: the project named by NEXT_PUBLIC_SUPABASE_URL, or any host when it is unset
// (the build may run without the app's env).
const storagePatterns = (): RemotePattern[] => {
  const pathname = "/storage/v1/object/public/**";
  try {
    const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
    const protocol = url.protocol === "http:" ? "http" : "https";
    return [{ protocol, hostname: url.hostname, port: url.port, pathname }];
  } catch {
    return [
      { protocol: "https", hostname: "**", pathname },
      { protocol: "http", hostname: "**", pathname },
    ];
  }
};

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
  turbopack: { root: __dirname },
  images: { remotePatterns: storagePatterns() },
  // Packages only the custom server (server.ts) loads; keep them out of any Next bundle.
  serverExternalPackages: ["whatsapp-web.js", "puppeteer", "puppeteer-core", "qrcode-terminal"],
};

export default nextConfig;
