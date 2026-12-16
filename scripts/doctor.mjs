#!/usr/bin/env node
// npm run doctor: checks that this machine can run Nova Relay and says how to fix what it can't.
//   npm run doctor            readable report
//   npm run doctor -- --json  the same as JSON, for scripts and AI agents
// Exit code 1 when a required check fails, 0 otherwise (warnings do not fail).
// Plain Node, no dependencies beyond dotenv, so it runs before `npm run build` and even before `npm install`.

import { execFileSync, spawnSync } from "node:child_process";
import { createRequire, isBuiltin } from "node:module";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(root);
const require = createRequire(path.join(root, "package.json"));
const asJson = process.argv.includes("--json");

// Same order as server.ts: .env.local, then .env; real environment variables win.
try {
    const dotenv = require("dotenv");
    dotenv.config({ path: ".env.local", quiet: true });
    dotenv.config({ path: ".env", quiet: true });
} catch {
    // dotenv missing means npm install has not run; the dependency check below reports it
}

const results = [];
const add = (status, name, detail, fix) => results.push({ status, name, detail, ...(fix ? { fix } : {}) });

// 1. Node.js
const [major, minor] = process.versions.node.split(".").map(Number);
if (major > 22 || (major === 22 && minor >= 13)) add("ok", "Node.js", `v${process.versions.node}`);
else add("fail", "Node.js", `v${process.versions.node} is too old; Nova Relay needs 22.13 or newer`, "Install Node.js 22 LTS from https://nodejs.org (or `nvm install` in this folder: .nvmrc pins 22)");

// 2. Dependencies
const hasModule = (name) => {
    try {
        require.resolve(`${name}/package.json`);
        return true;
    } catch {
        return false;
    }
};
const missing = ["next", "express", "whatsapp-web.js", "dotenv", "tsx"].filter((m) => !hasModule(m));
if (missing.length === 0) add("ok", "Dependencies", "node_modules is installed");
else add("fail", "Dependencies", `missing: ${missing.join(", ")}`, "npm install");

// 3. Database
const databaseUrl = process.env.DATABASE_URL?.trim();
if (databaseUrl) {
    add(hasModule("pg") ? "ok" : "fail", "Database", hasModule("pg") ? "Postgres (DATABASE_URL is set)" : "DATABASE_URL is set but the pg package is missing", hasModule("pg") ? undefined : "npm install");
} else {
    // isBuiltin, not require: loading node:sqlite prints an "experimental" warning on some Node versions
    if (isBuiltin("node:sqlite")) add("ok", "Database", "built-in SQLite (node:sqlite)");
    else add("fail", "Database", "node:sqlite is not available in this Node.js", "Use Node.js 22.13 or newer");
}

// 4. Data folder
const dataDir = path.resolve(process.env.DATA_DIR?.trim() || "./data");
try {
    fs.mkdirSync(dataDir, { recursive: true });
    const probe = path.join(dataDir, `.doctor-${process.pid}`);
    fs.writeFileSync(probe, "ok");
    fs.rmSync(probe);
    add("ok", "Data folder", dataDir);
} catch (error) {
    add("fail", "Data folder", `${dataDir} is not writable (${error.message})`, "Set DATA_DIR in .env.local to a folder this user can write");
}

// 5. Chrome for WhatsApp (same order as server/config/src/chrome.ts)
const chromeCandidates = () => {
    if (process.platform === "win32") {
        return [process.env.PROGRAMFILES, process.env["PROGRAMFILES(X86)"], process.env.LOCALAPPDATA].filter(Boolean).flatMap((r) => [
            path.join(r, "Google", "Chrome", "Application", "chrome.exe"),
            path.join(r, "Microsoft", "Edge", "Application", "msedge.exe"),
            path.join(r, "Chromium", "Application", "chrome.exe"),
        ]);
    }
    if (process.platform === "darwin") {
        return ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"];
    }
    return ["/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/microsoft-edge", "/snap/bin/chromium"];
};
const findChromes = () => {
    const fromEnv = process.env.CHROME_PATH?.trim();
    if (fromEnv) return [{ path: fromEnv, source: "CHROME_PATH" }];
    const found = [];
    try {
        const fromWweb = createRequire(require.resolve("whatsapp-web.js"));
        const p = fromWweb("puppeteer").executablePath();
        if (p && fs.existsSync(p)) found.push({ path: p, source: "downloaded by puppeteer" });
    } catch {
        // puppeteer or its download is missing
    }
    for (const p of chromeCandidates()) if (fs.existsSync(p)) found.push({ path: p, source: "installed on this machine" });
    return found;
};
// A real headless start, like WhatsApp's: `--version` alone can pass while macOS kills the browser on launch.
const tryChrome = (p) => {
    const run = spawnSync(p, ["--headless=new", "--no-sandbox", "--disable-gpu", "--no-first-run", "--dump-dom", "about:blank"], { encoding: "utf8", timeout: 30000 });
    const out = `${run.stderr ?? ""}${run.stdout ?? ""}`.trim();
    const why = run.error ? run.error.message : run.signal ? `killed by ${run.signal}` : `exit ${run.status}`;
    return { ok: run.status === 0 && /<html/i.test(run.stdout ?? ""), out, why };
};
const chromes = findChromes();
if (!chromes.length) {
    add("fail", "Chrome for WhatsApp", "no Chrome found", "npx puppeteer browsers install chrome   (or set CHROME_PATH in .env.local)");
} else if (!fs.existsSync(chromes[0].path)) {
    add("fail", "Chrome for WhatsApp", `CHROME_PATH points to ${chromes[0].path}, which does not exist`, "Fix CHROME_PATH in .env.local, or remove it to use the downloaded Chrome");
} else {
    const first = tryChrome(chromes[0].path);
    if (first.ok) add("ok", "Chrome for WhatsApp", `starts (${chromes[0].source}: ${chromes[0].path})`);
    else if (/error while loading shared libraries|cannot open shared object/i.test(first.out)) {
        add("fail", "Chrome for WhatsApp", `Chrome is missing system libraries: ${first.out.split("\n")[0]}`, "npx puppeteer browsers install chrome --install-deps   (Debian/Ubuntu, needs sudo; see README > Troubleshooting)");
    } else {
        // The app tries the next Chrome by itself; say which one will be used.
        const next = chromes.slice(1).find((c) => tryChrome(c.path).ok);
        const detail = `${chromes[0].path} would not start (${first.why}${first.out ? `: ${first.out.split("\n")[0]}` : ""})`;
        if (next) add("warn", "Chrome for WhatsApp", `${detail}; the app will use ${next.path} instead`, `To skip the first one, set CHROME_PATH="${next.path}" in .env.local`);
        else if (process.platform === "darwin") add("fail", "Chrome for WhatsApp", detail, "Install Google Chrome from google.com/chrome, then run the doctor again (or: rm -rf ~/.cache/puppeteer && npx puppeteer browsers install chrome)");
        else add("fail", "Chrome for WhatsApp", detail, "rm -rf ~/.cache/puppeteer && npx puppeteer browsers install chrome   (or set CHROME_PATH in .env.local)");
    }
}

// 6. Production build
if (fs.existsSync(path.join(root, ".next", "BUILD_ID"))) add("ok", "Production build", ".next/BUILD_ID exists (npm start will work)");
else add("warn", "Production build", "no build yet: `npm start` needs one (`npm run dev` does not)", "npm run build");

// 7. Address and port
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST?.trim() || "127.0.0.1";
const reach = host === "0.0.0.0" ? "127.0.0.1" : host === "::" ? "::1" : host;
const urlHost = reach.includes(":") ? `[${reach}]` : reach;
const portFree = await new Promise((resolve) => {
    const srv = net.createServer();
    srv.once("error", () => resolve(false));
    srv.listen(port, host, () => srv.close(() => resolve(true)));
});
let running = false;
if (!portFree) {
    try {
        const res = await fetch(`http://${urlHost}:${port}/health`, { signal: AbortSignal.timeout(3000) });
        running = res.ok;
    } catch {
        running = false;
    }
}
if (portFree) add("ok", "Port", `${host}:${port} is free`);
else if (running) add("ok", "Port", `Nova Relay is already running at http://${urlHost}:${port} (/health answered)`);
else add("fail", "Port", `${host}:${port} is used by another program`, "Stop that program, or set PORT=4000 (any free port) in .env.local");

if (host === "0.0.0.0" || host === "::") {
    add("warn", "Network exposure", `HOST=${host}: the app is reachable from the network. The first visitor creates the owner account, so create it right away, and put https in front (README > Running on a server)`);
} else add("ok", "Network exposure", `listens on ${host} only`);

// 8. Public address for MCP
const publicUrl = process.env.APP_PUBLIC_URL?.trim();
if (publicUrl) {
    try {
        const u = new URL(publicUrl);
        const local = ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
        if (u.protocol !== "https:" && !local) add("warn", "APP_PUBLIC_URL", `${publicUrl} is not https; MCP sign-in needs https unless it is localhost`, "Put the app behind https (Caddy or nginx) and use the https address");
        else add("ok", "APP_PUBLIC_URL", publicUrl);
        if (!local) {
            if (!process.env.TRUST_PROXY) add("warn", "TRUST_PROXY", "not set: behind Caddy or nginx every visitor looks like 127.0.0.1, so sign-in rate limits hit everyone at once", "Set TRUST_PROXY=1 in .env.local (npm run deploy does this)");
            // what an AI app does first: read the OAuth metadata at the public address
            try {
                const res = await fetch(`${u.origin}/.well-known/oauth-authorization-server`, { signal: AbortSignal.timeout(6000) });
                const issuer = res.ok ? (await res.json()).issuer : null;
                if (issuer === u.origin) add("ok", "Public address", `${u.origin} answers over https; MCP sign-in works there`);
                else if (res.ok) add("warn", "Public address", `${u.origin} answers, but its OAuth issuer is ${issuer}: that server runs with another APP_PUBLIC_URL`, "Make APP_PUBLIC_URL in .env.local match the address, then restart the app");
                else add("warn", "Public address", `${u.origin}/.well-known/oauth-authorization-server answered HTTP ${res.status}`, "npm run deploy -- --check   explains what is wrong");
            } catch (error) {
                add("warn", "Public address", `${u.origin} is not reachable from here (${error.cause?.code || error.message})`, "Normal before the proxy is set up. Otherwise: npm run deploy -- --domain " + u.hostname);
            }
        }
    } catch {
        add("fail", "APP_PUBLIC_URL", `${publicUrl} is not a valid URL`, "Use an origin such as https://relay.example.com");
    }
} else add("ok", "APP_PUBLIC_URL", `not set; MCP uses http://localhost:${port} (fine on your own computer)`);

// 9. ffmpeg (optional, for voice notes)
const ffmpeg = process.env.FFMPEG_PATH?.trim() || "ffmpeg";
try {
    execFileSync(ffmpeg, ["-version"], { stdio: "ignore", timeout: 10000 });
    add("ok", "ffmpeg (optional)", "found: voice notes recorded in the inbox are sent as real voice notes");
} catch {
    add("warn", "ffmpeg (optional)", "not found: voice notes recorded in the inbox are sent as audio files", "Install ffmpeg (apt install ffmpeg / brew install ffmpeg / winget install ffmpeg) or set FFMPEG_PATH");
}

// 10. Memory
// macOS keeps spare memory as cache and reports little of it as free, so judge a Mac by its total memory.
if (process.platform === "darwin") {
    const totalGb = os.totalmem() / 1024 ** 3;
    if (totalGb < 4) add("warn", "Memory", `${totalGb.toFixed(1)} GB in total; WhatsApp's Chrome needs about 1 GB`);
    else add("ok", "Memory", `${totalGb.toFixed(0)} GB in total`);
} else {
    const freeGb = os.freemem() / 1024 ** 3;
    if (freeGb < 0.7) add("warn", "Memory", `${freeGb.toFixed(1)} GB free; WhatsApp's Chrome needs about 1 GB`);
    else add("ok", "Memory", `${freeGb.toFixed(1)} GB free`);
}

const failed = results.filter((r) => r.status === "fail");
const warned = results.filter((r) => r.status === "warn");
const summary = { ok: failed.length === 0, failures: failed.length, warnings: warned.length, url: `http://${urlHost === "127.0.0.1" ? "localhost" : urlHost}:${port}`, running };

if (asJson) {
    console.log(JSON.stringify({ ...summary, checks: results }, null, 2));
} else {
    const icon = { ok: "\x1b[32m✓\x1b[0m", warn: "\x1b[33m!\x1b[0m", fail: "\x1b[31m✗\x1b[0m" };
    console.log("\nNova Relay doctor\n");
    for (const r of results) {
        console.log(`  ${icon[r.status]} ${r.name}: ${r.detail}`);
        if (r.fix) console.log(`      fix: ${r.fix}`);
    }
    console.log(
        failed.length
            ? `\n\x1b[31m${failed.length} problem(s) to fix before Nova Relay can run.\x1b[0m\n`
            : `\n\x1b[32mReady.\x1b[0m ${running ? `Open ${summary.url}` : (fs.existsSync(path.join(root, ".next", "BUILD_ID")) ? "Start it with `npm start` (or `npm run dev` while changing the code)" : "Start it with `npm run dev`, or `npm run build && npm start`")}${warned.length ? ` (${warned.length} warning(s) above are optional)` : ""}\n`,
    );
}
process.exit(failed.length ? 1 : 0);
