#!/usr/bin/env node
// Removes Nova Relay from this machine: stops it, takes away what `npm run deploy` put on the system, and deletes
// the app's local files. Run it from the repository:
//
//   npm run uninstall                    shows what it will remove, asks you to type "delete", then removes it
//   npm run uninstall -- --dry-run       only shows what it would remove
//   npm run uninstall -- --keep-data     keeps the database, files, WhatsApp login and .env.local (for a reinstall)
//   npm run uninstall -- --remove-chrome also deletes the Chrome that setup downloaded (~/.cache/puppeteer, shared with
//                                        other projects that use puppeteer)
//   npm run uninstall -- --yes           no question (for scripts)
//
// What it removes, each only when it is there:
//   system (sudo when not root): the systemd service nova-relay, the pm2 process nova-relay, the Caddy site
//     (/etc/caddy/nova-relay.caddy and its import line) or the nginx site (nova-relay.conf) and its certbot certificate
//   files: node_modules, .next, deploy/generated; and unless --keep-data: DATA_DIR (database, uploads, secrets.json),
//     .wwebjs_auth (the WhatsApp login), .wwebjs_cache, .env.local
// It leaves Node.js, Caddy, nginx, certbot and firewall rules installed, and the code itself: delete the folder after.
// The phone keeps the linked device until you remove it there (WhatsApp > Settings > Linked devices).

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import readline from "node:readline/promises";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(root);

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(`--${name}`);
const dryRun = flag("dry-run");
const keepData = flag("keep-data");
const removeChrome = flag("remove-chrome");
const yes = flag("yes") || flag("y");

const bold = (s) => `\x1b[1m${s}\x1b[0m`;
const ok = (s) => console.log(`  \x1b[32m✓\x1b[0m ${s}`);
const warn = (s) => console.log(`  \x1b[33m!\x1b[0m ${s}`);
const info = (s) => console.log(`    ${s}`);
const die = (message, fix) => {
    console.error(`\n\x1b[31m✗ ${message}\x1b[0m`);
    if (fix) console.error(`  fix: ${fix}`);
    process.exit(1);
};

// npm 7+ does not run an "uninstall" lifecycle script, but never let one (or anything but `npm run uninstall`) delete data
if (process.env.npm_command && process.env.npm_command !== "run-script") {
    die("This only runs as `npm run uninstall`.");
}

// ---------- where things are ----------
const readFile = (file) => {
    try {
        return fs.readFileSync(file, "utf8");
    } catch {
        return null;
    }
};
const envValue = (text, key) => {
    const m = (text ?? "").match(new RegExp(`^\\s*${key}\\s*=\\s*(.*)$`, "m"));
    return m ? m[1].trim().replace(/^["']|["']$/g, "") : undefined;
};
const localEnv = readFile(path.join(root, ".env.local"));
const dotEnv = readFile(path.join(root, ".env"));
const setting = (key) => process.env[key]?.trim() || envValue(localEnv, key) || envValue(dotEnv, key);
const port = Number(setting("PORT") || 3000);
const dataDir = path.resolve(root, setting("DATA_DIR") || "data");
const insideRepo = (p) => p === root || p.startsWith(root + path.sep);

const isLinux = process.platform === "linux";
const isRoot = process.getuid?.() === 0;
const hasCmd = (cmd) => spawnSync("sh", ["-c", `command -v ${cmd}`], { stdio: "ignore" }).status === 0;
const systemd = isLinux && hasCmd("systemctl") && fs.existsSync("/run/systemd/system");
const exists = (p) => fs.existsSync(p);

/** Runs a system command, with sudo when not root. */
const sys = (cmd, args, { allowFail = false, input } = {}) => {
    const full = isRoot ? [cmd, ...args] : ["sudo", cmd, ...args];
    info(`$ ${full.join(" ")}`);
    const r = spawnSync(full[0], full.slice(1), { stdio: [input === undefined ? "inherit" : "pipe", "inherit", "inherit"], input });
    if (r.status !== 0 && !allowFail) die(`\`${full.join(" ")}\` failed (exit ${r.status}).`, "Read the output above, fix it, and run this again.");
    return r.status === 0;
};
const run = (cmd, args) => spawnSync(cmd, args, { encoding: "utf8" });
const portOpen = (p) =>
    new Promise((resolve) => {
        const s = net.connect({ host: "127.0.0.1", port: p });
        s.once("connect", () => (s.destroy(), resolve(true)));
        s.once("error", () => resolve(false));
        s.setTimeout(1500, () => (s.destroy(), resolve(false)));
    });

// ---------- the plan ----------
const unit = "/etc/systemd/system/nova-relay.service";
const hasUnit = systemd && exists(unit);
const pm2 = hasCmd("pm2") && run("pm2", ["describe", "nova-relay"]).status === 0;
const caddySite = "/etc/caddy/nova-relay.caddy";
const caddyMain = "/etc/caddy/Caddyfile";
const hasCaddy = exists(caddySite) || (readFile(caddyMain) ?? "").includes("import nova-relay.caddy");
const nginxFiles = ["/etc/nginx/sites-enabled/nova-relay.conf", "/etc/nginx/sites-available/nova-relay.conf", "/etc/nginx/conf.d/nova-relay.conf"].filter(
    (f) => exists(f) || fs.lstatSync(f, { throwIfNoEntry: false })?.isSymbolicLink(),
);
const nginxDomain = (() => {
    for (const f of nginxFiles) {
        const m = (readFile(f) ?? "").match(/^\s*server_name\s+([^\s;]+)/m);
        if (m) return m[1];
    }
    return null;
})();
const certbotCert = nginxDomain && hasCmd("certbot") && exists(`/etc/letsencrypt/live/${nginxDomain}`) ? nginxDomain : null;

const always = ["node_modules", ".next", "deploy/generated"].map((p) => path.join(root, p));
const dataPaths = keepData ? [] : [dataDir, ...[".wwebjs_auth", ".wwebjs_cache", ".env.local"].map((p) => path.join(root, p))];
const chromeDir = process.env.PUPPETEER_CACHE_DIR?.trim() || path.join(os.homedir(), ".cache", "puppeteer");
const localPaths = [...always, ...dataPaths, ...(removeChrome ? [chromeDir] : [])].filter(exists);
// a DATA_DIR outside the repository is the user's choice of place: show it, never delete it
const outsideData = localPaths.filter((p) => p === dataDir && !insideRepo(p));
const deletable = localPaths.filter((p) => !outsideData.includes(p));

const rel = (p) => (insideRepo(p) ? path.relative(root, p) || "." : p);

console.log(`\n${bold("Nova Relay: uninstall")}${dryRun ? " (dry run: nothing is changed)" : ""}\n`);
const system = [
    hasUnit && `stop and remove the systemd service nova-relay (${unit})`,
    pm2 && "stop and remove the pm2 process nova-relay",
    hasCaddy && `remove the Caddy site (${caddySite} and its import line in ${caddyMain}), reload Caddy`,
    nginxFiles.length && `remove the nginx site (${nginxFiles.join(", ")}), reload nginx`,
    certbotCert && `delete the Let's Encrypt certificate for ${certbotCert} (certbot delete)`,
].filter(Boolean);
if (system.length) {
    console.log(bold("On the system:"));
    for (const s of system) info(`- ${s}`);
}
console.log(bold("Files:"));
if (deletable.length) for (const p of deletable) info(`- delete ${rel(p)}`);
else info("- nothing to delete");
if (keepData) info(`- keep ${rel(dataDir)}, .wwebjs_auth, .wwebjs_cache and .env.local (--keep-data)`);
else if (deletable.some((p) => p === dataDir || p.endsWith(".wwebjs_auth"))) {
    warn("This deletes your contacts, chats, campaigns, settings and the WhatsApp login. It cannot be undone.");
    info(`Keep a copy first if you may want them: cp -R ${rel(dataDir)} ~/nova-relay-backup   (or run with --keep-data)`);
}
for (const p of outsideData) warn(`DATA_DIR is outside the repository (${p}): not deleted. Remove it yourself if you want it gone.`);
console.log(bold("Left in place:"));
info("- the code in this folder, Node.js" + (hasCaddy ? ", Caddy" : "") + (nginxFiles.length ? ", nginx and certbot" : "") + ", firewall rules" + (removeChrome ? "" : ", the downloaded Chrome (--remove-chrome deletes it)"));

if (dryRun) {
    console.log(`\nDry run: nothing was changed. Run \`npm run uninstall\` to do it.`);
    process.exit(0);
}
if (!system.length && !deletable.length) {
    console.log("\nNothing to remove.");
    process.exit(0);
}

if (!yes) {
    if (!process.stdin.isTTY) die("Not confirmed.", "Run it in a terminal, or add --yes: npm run uninstall -- --yes");
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const answer = (await rl.question(`\nType ${bold("delete")} to remove all of the above: `)).trim().toLowerCase();
    rl.close();
    if (answer !== "delete") {
        console.log("Cancelled: nothing was changed.");
        process.exit(0);
    }
}
console.log("");

// ---------- 1. stop the app ----------
if (hasUnit) {
    sys("systemctl", ["disable", "--now", "nova-relay"], { allowFail: true });
    sys("rm", ["-f", unit]);
    sys("systemctl", ["daemon-reload"]);
    ok("removed the systemd service nova-relay");
}
if (pm2) {
    run("pm2", ["delete", "nova-relay"]);
    run("pm2", ["save"]);
    ok("removed the pm2 process nova-relay");
}
// deleting the database under a running app corrupts nothing it can save, but the app would recreate it: stop first
for (let i = 0; i < 10 && (await portOpen(port)); i++) await new Promise((r) => setTimeout(r, 500));
if (!keepData && (await portOpen(port))) {
    die(
        `Something still listens on port ${port}, probably Nova Relay started by hand.`,
        "Stop it (Ctrl+C in its terminal; on a Mac or Linux: lsof -ti tcp:" + port + " | xargs kill), then run this again.",
    );
}

// ---------- 2. the https proxy ----------
if (hasCaddy) {
    if (exists(caddySite)) sys("rm", ["-f", caddySite]);
    const main = readFile(caddyMain);
    if (main?.includes("import nova-relay.caddy")) {
        const rest = main.replace(/^\s*import nova-relay\.caddy\s*$\n?/m, "");
        sys("tee", [caddyMain], { input: rest });
    }
    if (systemd && run("systemctl", ["is-active", "--quiet", "caddy"]).status === 0) sys("systemctl", ["reload", "caddy"], { allowFail: true });
    ok("removed the Caddy site");
}
if (nginxFiles.length) {
    sys("rm", ["-f", ...nginxFiles]);
    if (certbotCert) sys("certbot", ["delete", "--cert-name", certbotCert, "--non-interactive"], { allowFail: true });
    if (hasCmd("nginx") && sys("nginx", ["-t"], { allowFail: true }) && systemd) sys("systemctl", ["reload", "nginx"], { allowFail: true });
    ok("removed the nginx site" + (certbotCert ? " and its certificate" : ""));
}

// ---------- 3. files ----------
for (const p of deletable) {
    try {
        fs.rmSync(p, { recursive: true, force: true });
        ok(`deleted ${rel(p)}`);
    } catch (error) {
        // files written by the root-run service can need sudo
        if (sys("rm", ["-rf", p], { allowFail: true })) ok(`deleted ${rel(p)}`);
        else warn(`could not delete ${rel(p)}: ${error.message}`);
    }
}

console.log(`\n${bold("Nova Relay is uninstalled.")}`);
if (!keepData) info("On your phone, remove the linked device: WhatsApp > Settings > Linked devices.");
info(`To delete the code as well: cd .. && rm -rf ${path.basename(root)}`);
if (keepData) info("To install again: npm run setup (your data and WhatsApp login are still here).");
