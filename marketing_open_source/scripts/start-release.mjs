// Starts the released web app (dist/web). Before launching the Next.js server it
// writes the NEXT_PUBLIC_* values from .env into the built files, so one build
// works for every self-hoster. Re-running with changed values re-applies them.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { PUBLIC_ENV } from "./runtime-env.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.join(root, "apps", "web");
const nextDir = path.join(appDir, ".next");
const templateDir = path.join(root, ".runtime-template");

// ── load .env (process env wins) ─────────────────────────────────────────────
const envFile = path.join(root, ".env");
if (existsSync(envFile)) {
    for (const line of readFileSync(envFile, "utf8").split(/\r?\n/)) {
        const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
        if (!m || line.trim().startsWith("#")) continue;
        const value = m[2].replace(/^(['"])(.*)\1$/, "$2");
        if (process.env[m[1]] === undefined) process.env[m[1]] = value;
    }
}

const missing = Object.entries(PUBLIC_ENV).filter(([k, v]) => v.required && !process.env[k]).map(([k]) => k);
if (missing.length) {
    console.error(`✗ Missing in .env: ${missing.join(", ")}`);
    process.exit(1);
}

// ── apply public values ──────────────────────────────────────────────────────
const TEXT = new Set([".js", ".mjs", ".cjs", ".json", ".html", ".rsc", ".txt", ".body", ".meta", ".map", ".css"]);
const placeholders = Object.values(PUBLIC_ENV).map((v) => v.placeholder);

const walk = (dir, out = []) => {
    for (const name of readdirSync(dir)) {
        const p = path.join(dir, name);
        const st = statSync(p);
        if (st.isDirectory()) walk(p, out);
        else if (TEXT.has(path.extname(name))) out.push(p);
    }
    return out;
};

// First start: keep a pristine copy of every file that contains a placeholder, so the
// values can be re-applied on later starts (e.g. after editing .env).
if (!existsSync(templateDir)) {
    let n = 0;
    for (const file of walk(nextDir)) {
        const text = readFileSync(file, "utf8");
        if (!placeholders.some((p) => text.includes(p))) continue;
        const dest = path.join(templateDir, path.relative(appDir, file));
        mkdirSync(path.dirname(dest), { recursive: true });
        cpSync(file, dest);
        n++;
    }
    console.log(`• prepared ${n} file(s) for runtime config`);
}

const restore = (dir) => {
    for (const name of readdirSync(dir)) {
        const p = path.join(dir, name);
        if (statSync(p).isDirectory()) { restore(p); continue; }
        const target = path.join(appDir, path.relative(templateDir, p));
        let text = readFileSync(p, "utf8");
        for (const [key, { placeholder }] of Object.entries(PUBLIC_ENV)) {
            text = text.split(placeholder).join(process.env[key] ?? "");
        }
        writeFileSync(target, text);
    }
};
restore(templateDir);

// ── start Next.js ────────────────────────────────────────────────────────────
process.env.PORT ||= "3000";
process.env.HOSTNAME ||= "0.0.0.0";
console.log(`• starting on http://localhost:${process.env.PORT}`);
await import(pathToFileURL(path.join(appDir, "server.js")).href);
