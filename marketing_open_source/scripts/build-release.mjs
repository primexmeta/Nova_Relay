// Builds the web app for distribution: a standalone Next.js server (no node_modules,
// no source) with placeholders for public env values.
//
//   bun run build:release        →  apps/web/dist/web/
//   cd dist/web && node start.mjs   (reads .env from that folder)

import { spawnSync } from "node:child_process";
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readlinkSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PUBLIC_ENV } from "./runtime-env.mjs";

const webDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(webDir, "dist", "web");
const require = createRequire(import.meta.url);

const placeholders = Object.fromEntries(Object.entries(PUBLIC_ENV).map(([k, v]) => [k, v.placeholder]));

console.log("▶ next build (standalone, public env → placeholders)");
const build = spawnSync(process.execPath, [require.resolve("next/dist/bin/next"), "build"], {
    cwd: webDir,
    stdio: "inherit",
    // process env wins over .env.local, so real values never get baked in
    env: { ...process.env, ...placeholders, NEXT_OUTPUT: "standalone", NEXT_TELEMETRY_DISABLED: "1" },
});
if (build.status !== 0) process.exit(build.status ?? 1);

// With outputFileTracingRoot at the monorepo root, the app sits at standalone/apps/web.
const standalone = path.join(webDir, ".next", "standalone");
const appInStandalone = path.join(standalone, "apps", "web");
if (!existsSync(path.join(appInStandalone, "server.js"))) {
    console.error(`✗ ${appInStandalone}/server.js not found — standalone output layout changed?`);
    process.exit(1);
}

console.log(`▶ assembling ${path.relative(webDir, outDir)}`);
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

// Bun installs packages under node_modules/.bun/<pkg>@<ver>/node_modules/<pkg> and links
// them together with symlinks. Next's standalone output keeps those symlinks, pointing at
// absolute paths in *this* repo — so it only runs on the build machine. Rebuild it as a
// plain, flat node_modules (npm style) that can be copied anywhere.
const isLink = (p) => lstatSync(p).isSymbolicLink();
cpSync(standalone, outDir, {
    recursive: true,
    filter: (src) => !isLink(src) && !src.includes(`${path.sep}node_modules${path.sep}.bun`),
});

const bunStore = path.join(standalone, "node_modules", ".bun");
const flat = path.join(outDir, "node_modules");
const placed = new Map();
for (const entry of existsSync(bunStore) ? readdirSync(bunStore) : []) {
    const pkgRoot = path.join(bunStore, entry, "node_modules");
    if (entry === "node_modules" || !existsSync(pkgRoot)) continue;
    for (const name of readdirSync(pkgRoot)) {
        const names = name.startsWith("@") ? readdirSync(path.join(pkgRoot, name)).map((n) => `${name}/${n}`) : [name];
        for (const pkg of names) {
            const src = path.join(pkgRoot, pkg);
            if (isLink(src)) continue; // a dependency link — its real copy lives in its own store entry
            if (placed.has(pkg)) {
                console.error(`✗ two versions of ${pkg} (${placed.get(pkg)}, ${entry}) — flat layout can't hold both`);
                process.exit(1);
            }
            placed.set(pkg, entry);
            cpSync(src, path.join(flat, pkg), { recursive: true, dereference: true });
        }
    }
}

// Remaining links outside the store, e.g. .next/node_modules/rimraf-<hash> → rimraf.
// App-level node_modules links are dropped: Node finds those packages in the flat root.
const fixLinks = (dir) => {
    for (const name of readdirSync(dir)) {
        const p = path.join(dir, name);
        if (p.startsWith(path.join(standalone, "node_modules"))) continue;
        if (isLink(p)) {
            const rel = path.relative(standalone, p);
            if (rel.split(path.sep).slice(-2, -1)[0] === "node_modules" && rel.startsWith(path.join("apps", "web", "node_modules"))) continue;
            const target = readlinkSync(p);
            const pkg = target.split(/[\\/]node_modules[\\/]/).pop();
            const real = path.join(flat, pkg);
            if (!existsSync(real)) {
                console.error(`✗ ${rel} links to ${pkg}, which isn't in the traced packages`);
                process.exit(1);
            }
            cpSync(real, path.join(outDir, rel), { recursive: true });
        } else if (lstatSync(p).isDirectory()) {
            fixLinks(p);
        }
    }
};
fixLinks(standalone);
console.log(`  flattened ${placed.size} package(s) into node_modules`);
// standalone output leaves static assets and public/ for us to copy
cpSync(path.join(webDir, ".next", "static"), path.join(outDir, "apps", "web", ".next", "static"), { recursive: true });
if (existsSync(path.join(webDir, "public"))) cpSync(path.join(webDir, "public"), path.join(outDir, "apps", "web", "public"), { recursive: true });
// the build's own .env files must never ship
for (const f of [".env", ".env.local", ".env.prod-backup", ".env.production"]) rmSync(path.join(outDir, "apps", "web", f), { force: true });

cpSync(path.join(webDir, "scripts", "start-release.mjs"), path.join(outDir, "start.mjs"));
cpSync(path.join(webDir, "scripts", "runtime-env.mjs"), path.join(outDir, "runtime-env.mjs"));
writeFileSync(path.join(outDir, ".env.example"), [
    "# Copy to .env next to start.mjs, then: node start.mjs",
    "PORT=3000",
    "",
    "# Supabase (your own project or the bundled local stack)",
    "NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY=",
    "SUPABASE_SERVICE_ROLE_KEY=",
    "",
    "# The worker (marketing-worker binary) URL",
    "NEXT_PUBLIC_WORKER_URL=http://localhost:6005",
    "",
    "# Optional",
    "NEXT_PUBLIC_APP_URL=http://localhost:3000",
    "NEXT_PUBLIC_TINYMCE_API_KEY=",
    "IS_EMAIL_ENABLED=true",
    "IS_WHATSAPP_ENABLED=true",
    "IS_SMS_ENABLED=true",
    "IS_INSTAGRAM_ENABLED=false",
    "BLOB_READ_WRITE_TOKEN=",
    "",
].join("\n"));

console.log(`✓ web release ready: ${outDir}`);
