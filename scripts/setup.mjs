#!/usr/bin/env node
// npm run setup: everything a fresh clone needs, in one non-interactive command.
//   1. checks Node.js
//   2. installs dependencies (npm ci) when node_modules is missing
//   3. makes sure the Chrome that WhatsApp runs in is downloaded
//   4. builds the dashboard (skip with --skip-build, e.g. when you only use `npm run dev`)
//   5. runs the doctor and exits with its result
// Safe to run again: each step is skipped when it is already done.

import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(root);
const skipBuild = process.argv.includes("--skip-build");
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const npx = process.platform === "win32" ? "npx.cmd" : "npx";

const step = (n, text) => console.log(`\n\x1b[36m[${n}/5]\x1b[0m ${text}`);
const run = (cmd, args) => {
    console.log(`\x1b[90m$ ${cmd} ${args.join(" ")}\x1b[0m`);
    const r = spawnSync(cmd, args, { stdio: "inherit", shell: process.platform === "win32" });
    if (r.status !== 0) {
        console.error(`\n\x1b[31mSetup stopped: \`${cmd} ${args.join(" ")}\` failed (exit ${r.status}).\x1b[0m`);
        console.error("Fix the error above, then run `npm run setup` again.");
        process.exit(r.status || 1);
    }
};

step(1, "Node.js");
const [major, minor] = process.versions.node.split(".").map(Number);
if (!(major > 22 || (major === 22 && minor >= 13))) {
    console.error(`\x1b[31mNode.js ${process.versions.node} is too old. Install Node.js 22.13 or newer (https://nodejs.org), then run npm run setup again.\x1b[0m`);
    process.exit(1);
}
console.log(`Node.js ${process.versions.node}`);

step(2, "Dependencies");
// npm records what it installed in node_modules/.package-lock.json: a newer package-lock.json (after git pull) means
// the dependencies changed and are installed again
const mtime = (file) => fs.statSync(file, { throwIfNoEntry: false })?.mtimeMs ?? 0;
const lockChanged = mtime(path.join(root, "package-lock.json")) > mtime(path.join(root, "node_modules", ".package-lock.json"));
if (fs.existsSync(path.join(root, "node_modules", "next")) && fs.existsSync(path.join(root, "node_modules", "whatsapp-web.js")) && !lockChanged) {
    console.log("Already installed.");
} else {
    run(npm, fs.existsSync(path.join(root, "package-lock.json")) ? ["ci", "--no-audit", "--no-fund"] : ["install", "--no-audit", "--no-fund"]);
}

step(3, "Chrome for WhatsApp");
const require = createRequire(path.join(root, "package.json"));
const chromeReady = () => {
    if (process.env.CHROME_PATH?.trim()) return fs.existsSync(process.env.CHROME_PATH.trim());
    try {
        const fromWweb = createRequire(require.resolve("whatsapp-web.js"));
        const p = fromWweb("puppeteer").executablePath();
        return Boolean(p && fs.existsSync(p));
    } catch {
        return false;
    }
};
if (chromeReady()) {
    console.log("Already downloaded.");
} else {
    // the puppeteer whatsapp-web.js loads, so the Chrome version matches it
    run(npx, ["--yes", "puppeteer", "browsers", "install", "chrome"]);
}

step(4, "Build");
if (skipBuild) console.log("Skipped (--skip-build). Use `npm run dev`, or run `npm run build` before `npm start`.");
else run(npm, ["run", "build"]);

step(5, "Doctor");
const doctor = spawnSync(process.execPath, [path.join(root, "scripts", "doctor.mjs")], { stdio: "inherit" });
if (doctor.status === 0 && !process.env.NOVA_DEPLOY) {
    console.log(`Next: \x1b[1m${skipBuild ? "npm run dev" : "npm start"}\x1b[0m, open http://localhost:${process.env.PORT || 3000}, create the owner account, then scan the QR code the welcome screen shows.`);
}
process.exit(doctor.status ?? 1);
