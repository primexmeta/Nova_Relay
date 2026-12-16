#!/usr/bin/env node
// Puts Nova Relay on a server with a domain and https, so the dashboard, the REST API (/v1) and MCP (/mcp) work
// from the internet. Run it from the repository, as the user who will own the app:
//
//   npm run deploy -- --domain relay.example.com [--email you@example.com] [--proxy caddy|nginx] [--port 3000] [--pm2]
//                                            --pm2: keep it running with pm2 instead of a systemd service
//   npm run deploy -- --domain relay.example.com --dry-run    only write .env.local and the config files, change nothing else
//   npm run deploy -- --check                                 only test the public address in APP_PUBLIC_URL
//
// What it does, each step skipped when already done (safe to run again, also after `git pull`):
//   1. setup: dependencies, Chrome, build (scripts/setup.mjs)      2. DNS: the domain points at this server
//   3. .env.local: APP_PUBLIC_URL=https://<domain>, TRUST_PROXY=1     4. Chrome's system libraries (Debian/Ubuntu)
//   5. the https proxy: Caddy (default) or nginx with certbot        6. a systemd service: starts on boot, restarts on crash
//   7. the firewall (ufw, if on): opens 80 and 443                   8. checks /health, the OAuth metadata and /mcp over https
// System steps use sudo when not run as root, and need Linux with apt (Debian, Ubuntu). Elsewhere use --dry-run and
// follow the printed steps.

import { execFileSync, spawnSync } from "node:child_process";
import dns from "node:dns/promises";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(root);

// ---------- arguments ----------
const argv = process.argv.slice(2);
const flag = (name) => argv.includes(`--${name}`);
const option = (name) => {
    const i = argv.findIndex((a) => a === `--${name}` || a.startsWith(`--${name}=`));
    if (i === -1) return undefined;
    const a = argv[i];
    return a.includes("=") ? a.slice(a.indexOf("=") + 1) : argv[i + 1];
};
if (flag("help") || flag("h")) {
    console.log(fs.readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(1, 16).map((l) => l.replace(/^\/\/ ?/, "")).join("\n"));
    process.exit(0);
}

// ---------- output ----------
const bold = (s) => `\x1b[1m${s}\x1b[0m`;
const ok = (s) => console.log(`  \x1b[32m✓\x1b[0m ${s}`);
const warn = (s) => console.log(`  \x1b[33m!\x1b[0m ${s}`);
const info = (s) => console.log(`    ${s}`);
let stepNo = 0;
const step = (title) => console.log(`\n\x1b[36m[${++stepNo}]\x1b[0m ${bold(title)}`);
const die = (message, fix) => {
    console.error(`\n\x1b[31m✗ ${message}\x1b[0m`);
    if (fix) console.error(`  fix: ${fix}`);
    process.exit(1);
};

// ---------- env ----------
const readEnvFile = (file) => {
    try {
        return fs.readFileSync(file, "utf8");
    } catch {
        return "";
    }
};
const envValue = (text, key) => {
    const m = text.match(new RegExp(`^\\s*${key}\\s*=\\s*(.*)$`, "m"));
    return m ? m[1].trim().replace(/^["']|["']$/g, "") : undefined;
};
/** Sets KEY=value in .env.local, keeping every other line (and comments) as they are. */
const setEnv = (pairs) => {
    const file = path.join(root, ".env.local");
    let text = readEnvFile(file);
    const changed = [];
    for (const [key, value] of Object.entries(pairs)) {
        const line = `${key}=${value}`;
        const re = new RegExp(`^\\s*#?\\s*${key}\\s*=.*$`, "m");
        const active = new RegExp(`^\\s*${key}\\s*=.*$`, "m");
        if (envValue(text, key) === value) continue;
        if (active.test(text)) text = text.replace(active, line);
        else if (re.test(text)) text = text.replace(re, line);
        else text = `${text}${text && !text.endsWith("\n") ? "\n" : ""}${line}\n`;
        changed.push(line);
    }
    if (changed.length) fs.writeFileSync(file, text, { mode: 0o600 });
    return changed;
};
const localEnv = readEnvFile(path.join(root, ".env.local"));
const port = Number(option("port") || process.env.PORT || envValue(localEnv, "PORT") || 3000);

// ---------- checks over https ----------
const get = async (url, { timeout = 10000 } = {}) => {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeout), redirect: "manual" });
    return { status: res.status, headers: res.headers, text: await res.text() };
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Tests the public address the way an AI app and an API client will use it. Returns the number of failures. */
const checkPublic = async (origin, { waitSeconds = 0 } = {}) => {
    let failures = 0;
    // /health, retried while the certificate is being issued
    const deadline = Date.now() + waitSeconds * 1000;
    let health = null;
    let lastError = "";
    do {
        try {
            health = await get(`${origin}/health`);
            if (health.status === 200) break;
            lastError = `HTTP ${health.status}`;
        } catch (error) {
            lastError = error.cause?.code || error.cause?.message || error.message;
        }
        if (Date.now() < deadline) await sleep(5000);
    } while (Date.now() < deadline);
    if (health?.status === 200) ok(`${origin}/health answers (https works, the certificate is valid)`);
    else {
        warn(`${origin}/health did not answer: ${lastError}`);
        info("Check that DNS points here, ports 80 and 443 are open (also in your provider's firewall), and the proxy log:");
        info("journalctl -u caddy -n 50   (or: journalctl -u nginx -n 50, and certbot's output above)");
        return 1;
    }

    // OAuth discovery: the issuer must be exactly the public origin, or MCP sign-in fails
    try {
        const meta = await get(`${origin}/.well-known/oauth-authorization-server`);
        const issuer = meta.status === 200 ? JSON.parse(meta.text).issuer : null;
        if (issuer === origin) ok(`MCP sign-in (OAuth) is on, issuer ${issuer}`);
        else if (meta.status === 200) {
            failures++;
            warn(`the OAuth issuer is ${issuer}, not ${origin}: APP_PUBLIC_URL does not match the address. Fix .env.local and restart`);
        } else {
            failures++;
            const reason = (() => {
                try {
                    return JSON.parse(meta.text).error_description || meta.text.slice(0, 160);
                } catch {
                    return meta.text.slice(0, 160);
                }
            })();
            warn(`MCP sign-in is off (HTTP ${meta.status}): ${reason}`);
        }
    } catch (error) {
        failures++;
        warn(`could not read ${origin}/.well-known/oauth-authorization-server: ${error.message}`);
    }

    // /mcp without a token: 401 pointing at the metadata, so AI apps can start sign-in
    try {
        const mcp = await fetch(`${origin}/mcp`, {
            method: "POST",
            headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
            body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "nova-relay-deploy-check", version: "1" } } }),
            signal: AbortSignal.timeout(10000),
        });
        const challenge = mcp.headers.get("www-authenticate") || "";
        if (mcp.status === 401 && challenge.includes(`${origin}/.well-known/oauth-protected-resource`)) ok(`MCP answers at ${origin}/mcp and asks AI apps to sign in`);
        else {
            failures++;
            warn(`${origin}/mcp answered HTTP ${mcp.status} (${challenge || "no sign-in challenge"}); expected 401 with a sign-in challenge`);
        }
    } catch (error) {
        failures++;
        warn(`could not reach ${origin}/mcp: ${error.message}`);
    }

    // REST API: reachable, and refuses a request without a key
    try {
        const api = await get(`${origin}/v1/openapi.json`);
        if (api.status === 200 || api.status === 401) ok(`the REST API answers at ${origin}/v1 (send your key in the x-api-key header)`);
        else {
            failures++;
            warn(`${origin}/v1/openapi.json answered HTTP ${api.status}`);
        }
    } catch (error) {
        failures++;
        warn(`could not reach ${origin}/v1: ${error.message}`);
    }
    return failures;
};

if (flag("check")) {
    const raw = option("domain") ? `https://${option("domain")}` : process.env.APP_PUBLIC_URL?.trim() || envValue(localEnv, "APP_PUBLIC_URL");
    if (!raw) die("No address to check.", "npm run deploy -- --check --domain relay.example.com   (or set APP_PUBLIC_URL in .env.local)");
    const origin = new URL(raw).origin;
    console.log(`\nChecking ${origin}`);
    const failures = await checkPublic(origin, { waitSeconds: 0 });
    console.log(failures ? `\n\x1b[31m${failures} check(s) failed.\x1b[0m\n` : `\n\x1b[32mAll good.\x1b[0m\n`);
    process.exit(failures ? 1 : 0);
}

// ---------- the domain ----------
const domain = (option("domain") || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
if (!domain) die("Which domain should Nova Relay use?", "npm run deploy -- --domain relay.example.com   (create a DNS A record for it pointing at this server first)");
if (!/^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)) {
    die(`"${domain}" is not a domain name.`, "Use a name such as relay.example.com. An IP address cannot get an https certificate.");
}
const email = option("email")?.trim();
if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) die(`"${email}" is not an email address.`);
const dryRun = flag("dry-run");
const origin = `https://${domain}`;

const isLinux = process.platform === "linux";
const hasCmd = (cmd) => spawnSync("sh", ["-c", `command -v ${cmd}`], { stdio: "ignore" }).status === 0;
const apt = isLinux && hasCmd("apt-get");
const systemd = isLinux && hasCmd("systemctl") && fs.existsSync("/run/systemd/system");
const canApply = !dryRun && apt && systemd;
const isRoot = process.getuid?.() === 0;

/** Runs a system command, with sudo when not root. Output is shown; sudo may ask for a password. */
const sys = (cmd, args, { input, allowFail = false, quiet = false } = {}) => {
    const full = isRoot ? [cmd, ...args] : ["sudo", cmd, ...args];
    if (!quiet) info(`$ ${full.join(" ")}`);
    const r = spawnSync(full[0], full.slice(1), { stdio: [input === undefined ? "inherit" : "pipe", quiet ? "ignore" : "inherit", "inherit"], input, env: { ...process.env, DEBIAN_FRONTEND: "noninteractive" } });
    if (r.status !== 0 && !allowFail) die(`\`${full.join(" ")}\` failed (exit ${r.status}).`, "Read the output above, fix it, and run this again: finished steps are skipped.");
    return r.status === 0;
};
const sysWrite = (file, content) => sys("tee", [file], { input: content, quiet: true });
const sysRead = (file) => {
    try {
        return fs.readFileSync(file, "utf8");
    } catch {
        return null;
    }
};
const active = (unit) => systemd && spawnSync("systemctl", ["is-active", "--quiet", unit]).status === 0;
const portOpen = (p, host = "127.0.0.1") =>
    new Promise((resolve) => {
        const s = net.connect({ port: p, host, timeout: 1500 }, () => {
            s.destroy();
            resolve(true);
        });
        s.on("error", () => resolve(false));
        s.on("timeout", () => {
            s.destroy();
            resolve(false);
        });
    });

console.log(`\n${bold("Nova Relay deploy")}  ${origin}${dryRun ? "  (dry run: only .env.local and the files in deploy/generated change)" : ""}`);
if (!dryRun && !canApply) {
    warn(`This machine has no ${!isLinux ? "Linux" : !apt ? "apt (Debian/Ubuntu)" : "systemd"}, so only the files are written; set up the rest by hand (printed at the end).`);
}

// the user who owns the repository runs the app, and owns what this script creates in it
const appUser = (() => {
    try {
        return execFileSync("id", ["-nu", String(fs.statSync(root).uid)], { encoding: "utf8" }).trim();
    } catch {
        return os.userInfo().username;
    }
})();
const appGroup = (() => {
    try {
        return execFileSync("id", ["-ng", appUser], { encoding: "utf8" }).trim();
    } catch {
        return appUser;
    }
})();
const asOwner = isRoot && appUser !== "root" && hasCmd("sudo") ? ["sudo", "-u", appUser, "-H"] : [];
const giveToOwner = (file) => {
    if (isRoot && appUser !== "root") spawnSync("chown", ["-R", `${appUser}:${appGroup}`, file]);
};

// [1] DNS: first, so a wrong domain stops before the slow setup
step(`DNS: does ${domain} point at this server?`);
{
    let addresses = [];
    try {
        addresses = (await dns.lookup(domain, { all: true })).map((a) => a.address);
    } catch (error) {
        if (!flag("skip-dns-check")) {
            die(`${domain} does not resolve (${error.code}).`, `At your DNS provider, add an A record: ${domain} -> this server's public IP. Wait a few minutes, then run this again. (--skip-dns-check to go on anyway)`);
        }
        warn(`${domain} does not resolve yet (${error.code}); going on because of --skip-dns-check`);
    }
    const own = Object.values(os.networkInterfaces()).flat().filter((a) => a && !a.internal).map((a) => a.address);
    if (addresses.length) {
        if (addresses.some((a) => own.includes(a))) ok(`${domain} -> ${addresses.join(", ")} (this server)`);
        else {
            warn(`${domain} -> ${addresses.join(", ")}; this server's own addresses are ${own.join(", ") || "unknown"}`);
            info("That is normal behind NAT (AWS, Google Cloud, Oracle): there the public IP is not on the machine.");
            info("Otherwise fix the A record first, or the certificate cannot be issued. A Cloudflare proxy (orange cloud) also works:");
            info("set its SSL mode to Full (strict).");
        }
    }
}

// [2] setup
step("Setup: dependencies, Chrome, build");
if (dryRun) ok("skipped (dry run); run `npm run setup` before starting the app");
else {
    // as the repository's owner, so node_modules, .next and the downloaded Chrome belong to the user the app runs as
    const cmd = [...asOwner, ...(asOwner.length ? ["env", "NOVA_DEPLOY=1"] : []), process.execPath, path.join(root, "scripts", "setup.mjs")];
    const r = spawnSync(cmd[0], cmd.slice(1), { stdio: "inherit", env: { ...process.env, NOVA_DEPLOY: "1" } });
    if (r.status !== 0) die("Setup did not finish.", "Fix what it reported above, then run this again.");
}

// [3] .env.local
step("App settings (.env.local)");
{
    const changed = setEnv({ APP_PUBLIC_URL: origin, TRUST_PROXY: "1", ...(option("port") ? { PORT: String(port) } : {}) });
    giveToOwner(path.join(root, ".env.local"));
    if (changed.length) for (const line of changed) ok(`set ${line}`);
    else ok(`already set: APP_PUBLIC_URL=${origin}, TRUST_PROXY=1`);
    const host = envValue(readEnvFile(path.join(root, ".env.local")), "HOST");
    if (host && host !== "127.0.0.1" && host !== "localhost") {
        warn(`HOST=${host} in .env.local makes the app reachable without https on port ${port}. Behind the proxy it should be removed (default 127.0.0.1).`);
    }
    if (envValue(readEnvFile(path.join(root, ".env.local")), "DEV_LOGIN") === "1") info("DEV_LOGIN=1 is set; it is ignored in production (npm start), so it does no harm here.");
}

// generated files
const nodeDir = path.dirname(process.execPath);
// nginx will not start with `listen [::]:80` on a machine where IPv6 is turned off (some VPS images)
const hasIPv6 = Object.values(os.networkInterfaces()).flat().some((a) => a?.family === "IPv6");
const files = {
    caddy: `# Nova Relay: ${origin} -> 127.0.0.1:${port}. Caddy gets and renews the certificate itself.
${domain} {
${email ? `\ttls ${email}\n` : ""}\treverse_proxy 127.0.0.1:${port} {
\t\t# live updates (server-sent events) and MCP streams must not be buffered
\t\tflush_interval -1
\t}
}
`,
    nginx: `# Nova Relay: ${origin} -> 127.0.0.1:${port}. certbot adds the https part (listen 443, certificate, redirect).
server {
    listen 80;
${hasIPv6 ? "    listen [::]:80;\n" : ""}    server_name ${domain};

    # uploads go up to 100 MB
    client_max_body_size 101m;

    location / {
        proxy_pass http://127.0.0.1:${port};
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header Connection "";

        # live updates (server-sent events) and MCP streams must not be buffered or cut off
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 1h;
        proxy_send_timeout 1h;
    }
}
`,
    pm2: `// Nova Relay for pm2: pm2 startOrReload deploy/generated/ecosystem.config.cjs && pm2 save
module.exports = {
    apps: [
        {
            name: "nova-relay",
            cwd: ${JSON.stringify(root)},
            script: ${JSON.stringify(path.join(root, "node_modules", ".bin", "tsx"))},
            args: "server.ts",
            interpreter: "none",
            env: { NODE_ENV: "production", PATH: ${JSON.stringify(`${nodeDir}:/usr/local/bin:/usr/bin:/bin`)} },
            autorestart: true,
            restart_delay: 5000,
            kill_timeout: 30000,
        },
    ],
};
`,
    service: `# Nova Relay as a systemd service: starts on boot, restarts if it stops.
# Logs: journalctl -u nova-relay -f      Restart after an update: sudo systemctl restart nova-relay
[Unit]
Description=Nova Relay (WhatsApp marketing and automation)
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=${appUser}
Group=${appGroup}
WorkingDirectory=${root}
Environment=NODE_ENV=production
Environment=PATH=${nodeDir}:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
ExecStart=${path.join(root, "node_modules", ".bin", "tsx")} server.ts
Restart=always
RestartSec=5
TimeoutStopSec=30

[Install]
WantedBy=multi-user.target
`,
};
const genDir = path.join(root, "deploy", "generated");
fs.mkdirSync(genDir, { recursive: true });
fs.writeFileSync(path.join(genDir, "Caddyfile"), files.caddy);
fs.writeFileSync(path.join(genDir, "nginx-nova-relay.conf"), files.nginx);
fs.writeFileSync(path.join(genDir, "nova-relay.service"), files.service);
fs.writeFileSync(path.join(genDir, "ecosystem.config.cjs"), files.pm2);
giveToOwner(path.join(root, "deploy"));
ok(`wrote deploy/generated/ (Caddyfile, nginx-nova-relay.conf, nova-relay.service, ecosystem.config.cjs for pm2)`);

const proxyChoice = (() => {
    const asked = option("proxy");
    if (asked && !["caddy", "nginx"].includes(asked)) die(`--proxy ${asked}: use caddy or nginx.`);
    if (asked) return asked;
    if (active("nginx")) return "nginx"; // already serving other sites: add to it rather than fight over ports 80/443
    return "caddy";
})();

if (!canApply) {
    console.log(`\n${bold("Next, by hand")} (the files are in deploy/generated/):`);
    if (dryRun) console.log(`  0. npm run setup   (dependencies, Chrome, build), if not done yet`);
    console.log(`  1. Keep the app running: install deploy/generated/nova-relay.service into /etc/systemd/system/ and`);
    console.log(`     \`systemctl enable --now nova-relay\`, or with pm2: pm2 start deploy/generated/ecosystem.config.cjs && pm2 save && pm2 startup`);
    console.log(`  2. https: Caddy with deploy/generated/Caddyfile (gets the certificate itself), or nginx with`);
    console.log(`     deploy/generated/nginx-nova-relay.conf and then: certbot --nginx -d ${domain}`);
    console.log(`  3. Open ports 80 and 443 in the firewall.`);
    console.log(`  4. Check: npm run deploy -- --check`);
    console.log(`  5. Open ${origin} and create the owner account right away.\n`);
    process.exit(0);
}

// [4] Chrome libraries
step("System libraries for WhatsApp's Chrome");
{
    const libasound = spawnSync("sh", ["-c", "apt-cache show libasound2t64"], { stdio: "ignore" }).status === 0 ? "libasound2t64" : "libasound2";
    const libs = ["libnss3", "libatk1.0-0", "libatk-bridge2.0-0", "libcups2", "libdrm2", "libxkbcommon0", "libxcomposite1", "libxdamage1", "libxrandr2", "libgbm1", "libpango-1.0-0", "libcairo2", libasound, "fonts-liberation"];
    const missing = libs.filter((p) => spawnSync("dpkg-query", ["-W", "-f=${Status}", p], { encoding: "utf8" }).stdout?.includes("install ok installed") !== true);
    if (!missing.length) ok("already installed");
    else {
        sys("apt-get", ["update", "-qq"]);
        sys("apt-get", ["install", "-y", "-qq", ...missing]);
        ok(`installed ${missing.join(" ")}`);
    }
}

// [5] proxy
step(`https proxy: ${proxyChoice === "caddy" ? "Caddy" : "nginx + certbot"}`);
if (proxyChoice === "caddy") {
    if (!hasCmd("caddy")) {
        if ((await portOpen(80)) || (await portOpen(443))) {
            die("Something else already uses port 80 or 443, so Caddy cannot get a certificate.", "If that is nginx or Apache serving other sites, run again with --proxy nginx; otherwise stop that program first.");
        }
        sys("apt-get", ["install", "-y", "-qq", "debian-keyring", "debian-archive-keyring", "apt-transport-https", "curl", "gnupg"]);
        sys("sh", ["-c", "curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --batch --yes --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg"]);
        sys("sh", ["-c", "curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list && chmod o+r /usr/share/keyrings/caddy-stable-archive-keyring.gpg /etc/apt/sources.list.d/caddy-stable.list"]);
        sys("apt-get", ["update", "-qq"]);
        sys("apt-get", ["install", "-y", "-qq", "caddy"]);
        ok("installed Caddy");
    } else ok("Caddy is installed");

    // our site lives in its own file; the main Caddyfile imports it (and keeps any other sites)
    const site = "/etc/caddy/nova-relay.caddy";
    if (sysRead(site) !== files.caddy) sysWrite(site, files.caddy);
    const main = sysRead("/etc/caddy/Caddyfile") ?? "";
    const stock = !main.trim() || (main.includes("/usr/share/caddy") && !/^[a-z0-9.-]+\.[a-z]{2,}\s*\{/im.test(main));
    if (stock) sysWrite("/etc/caddy/Caddyfile", "# Sites are in their own files.\nimport nova-relay.caddy\n");
    else if (!main.includes("import nova-relay.caddy")) sysWrite("/etc/caddy/Caddyfile", `${main.replace(/\s*$/, "\n")}\nimport nova-relay.caddy\n`);
    sys("caddy", ["validate", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"], { quiet: true });
    sys("systemctl", ["enable", "--quiet", "caddy"]);
    sys("systemctl", [active("caddy") ? "reload" : "restart", "caddy"]);
    ok(`Caddy serves ${domain} (config: ${site})`);
} else {
    if (!hasCmd("nginx")) {
        sys("apt-get", ["update", "-qq"]);
        sys("apt-get", ["install", "-y", "-qq", "nginx"]);
    }
    if (!hasCmd("certbot")) sys("apt-get", ["install", "-y", "-qq", "certbot", "python3-certbot-nginx"]);
    const enabled = fs.existsSync("/etc/nginx/sites-enabled");
    const conf = enabled ? "/etc/nginx/sites-available/nova-relay.conf" : "/etc/nginx/conf.d/nova-relay.conf";
    // certbot edits the file to add https, so write it only once: a rewrite would drop the certificate lines
    if (!sysRead(conf)) {
        sysWrite(conf, files.nginx);
        if (enabled) sys("ln", ["-sf", conf, "/etc/nginx/sites-enabled/nova-relay.conf"]);
    } else if (!sysRead(conf).includes(`server_name ${domain};`)) {
        die(`${conf} exists for another domain.`, `Remove it (and /etc/nginx/sites-enabled/nova-relay.conf), then run again.`);
    } else ok(`${conf} exists; kept (certbot manages its https part)`);
    sys("nginx", ["-t", "-q"]);
    sys("systemctl", ["enable", "--quiet", "nginx"]);
    sys("systemctl", [active("nginx") ? "reload" : "restart", "nginx"]);
    sys("certbot", ["--nginx", "-d", domain, "--non-interactive", "--agree-tos", "--redirect", "--keep-until-expiring", ...(email ? ["-m", email] : ["--register-unsafely-without-email"])]);
    ok(`nginx serves ${domain} with a certificate from Let's Encrypt (renewed automatically)`);
}

// [6] service: systemd by default, pm2 with --pm2; switching from one to the other removes the first
const usePm2 = flag("pm2");
const pm2Bin = () => spawnSync("sh", ["-c", "command -v pm2"], { encoding: "utf8" }).stdout.trim();
// pm2 runs as the app's owner, so its processes and logs are theirs
const pm2 = (args, opts = {}) => {
    const full = [...asOwner, pm2Bin() || "pm2", ...args];
    if (!opts.quiet) info(`$ ${full.join(" ")}`);
    return spawnSync(full[0], full.slice(1), { stdio: opts.quiet ? "ignore" : "inherit", env: { ...process.env, PATH: `${nodeDir}:${process.env.PATH}` } }).status === 0;
};
const pm2Has = () => !!pm2Bin() && pm2(["describe", "nova-relay"], { quiet: true });
const waitUp = async () => {
    for (let i = 0; i < 60; i++) {
        await sleep(1000);
        try {
            if ((await get(`http://127.0.0.1:${port}/health`, { timeout: 2000 })).status === 200) return true;
        } catch {
            // still starting
        }
    }
    return false;
};
const unit = "/etc/systemd/system/nova-relay.service";
if (!usePm2) {
    step("Keep it running (systemd service nova-relay)");
    if (pm2Has()) {
        pm2(["delete", "nova-relay"]);
        pm2(["save", "--force"], { quiet: true });
        ok("stopped the pm2 process nova-relay: the systemd service takes over (use --pm2 to keep pm2)");
        await sleep(1500);
    }
    const ours = active("nova-relay");
    if (!ours && (await portOpen(port))) {
        die(`Port ${port} is already in use, probably by Nova Relay started by hand.`, "Stop it (Ctrl+C in its terminal, or: lsof -ti tcp:" + port + " | xargs kill), then run this again.");
    }
    const changed = sysRead(unit) !== files.service;
    if (changed) sysWrite(unit, files.service);
    sys("systemctl", ["daemon-reload"], { quiet: true });
    sys("systemctl", ["enable", "--quiet", "nova-relay"]);
    // restart so a new build and new .env.local values are picked up
    sys("systemctl", ["restart", "nova-relay"]);
    if (!(await waitUp())) die("The app did not start.", "npm run logs (journalctl -u nova-relay -n 80 --no-pager) shows why; `npm run doctor` checks the usual causes.");
    ok(`running as ${appUser}, starts on boot, restarts if it stops`);
} else {
    step("Keep it running (pm2 process nova-relay)");
    if (!pm2Bin()) {
        // a user-owned Node (nvm) installs globals without sudo; the system Node needs it
        const r = spawnSync("npm", ["install", "-g", "--no-audit", "--no-fund", "pm2"], { stdio: "inherit" });
        if (r.status !== 0) sys("npm", ["install", "-g", "--no-audit", "--no-fund", "pm2"]);
        if (!pm2Bin()) die("pm2 did not install.", "npm install -g pm2, then run this again.");
        ok("installed pm2");
    } else ok("pm2 is installed");
    if (systemd && fs.existsSync(unit)) {
        sys("systemctl", ["disable", "--now", "nova-relay"], { allowFail: true, quiet: true });
        sys("rm", ["-f", unit], { quiet: true });
        sys("systemctl", ["daemon-reload"], { quiet: true });
        ok("removed the systemd service nova-relay: pm2 takes over");
    }
    const ecosystem = path.join(genDir, "ecosystem.config.cjs");
    fs.writeFileSync(ecosystem, files.pm2);
    giveToOwner(ecosystem);
    if (!pm2Has() && (await portOpen(port))) {
        die(`Port ${port} is already in use, probably by Nova Relay started by hand.`, "Stop it (Ctrl+C in its terminal, or: lsof -ti tcp:" + port + " | xargs kill), then run this again.");
    }
    // startOrReload starts it the first time and restarts it after an update, with the current .env.local
    if (!pm2(["startOrReload", ecosystem, "--update-env"])) die("pm2 could not start the app.", "pm2 logs nova-relay --lines 80");
    pm2(["save", "--force"], { quiet: true });
    // boot start: pm2 installs its own systemd unit (pm2-<user>) that restores the saved processes
    const home = (() => {
        try {
            return execFileSync("sh", ["-c", `getent passwd ${appUser} | cut -d: -f6`], { encoding: "utf8" }).trim() || os.homedir();
        } catch {
            return os.homedir();
        }
    })();
    if (systemd) sys("env", [`PATH=${nodeDir}:/usr/local/bin:/usr/bin:/bin`, pm2Bin(), "startup", "systemd", "-u", appUser, "--hp", home], { quiet: true, allowFail: true });
    if (!(await waitUp())) die("The app did not start.", "npm run logs (pm2 logs nova-relay --lines 80) shows why; `npm run doctor` checks the usual causes.");
    ok(`running under pm2 as ${appUser}, starts on boot (pm2-${appUser} service), restarts if it stops`);
}

// [7] firewall
step("Firewall");
{
    const ufw = hasCmd("ufw") ? spawnSync(isRoot ? "ufw" : "sudo", isRoot ? ["status"] : ["ufw", "status"], { encoding: "utf8" }).stdout || "" : "";
    if (/Status: active/i.test(ufw)) {
        if (!/\b80\/tcp\b.*ALLOW|\b80\b.*ALLOW/i.test(ufw)) sys("ufw", ["allow", "80/tcp"]);
        if (!/\b443\/tcp\b.*ALLOW|\b443\b.*ALLOW/i.test(ufw)) sys("ufw", ["allow", "443/tcp"]);
        ok("ufw allows 80 and 443");
    } else ok("ufw is not on; nothing to open here");
    info("Also allow ports 80 and 443 in your provider's firewall or security group, if it has one.");
    info(`Port ${port} stays closed: the app listens on 127.0.0.1 only.`);
}

// [8] check from outside
step(`Check ${origin}`);
const failures = await checkPublic(origin, { waitSeconds: 120 });

console.log(`\n${failures ? "\x1b[33mAlmost done.\x1b[0m Fix the warnings above, then: npm run deploy -- --check" : "\x1b[32mDone.\x1b[0m"}

  ${bold("1. Create the owner account now:")} ${origin}
     Until it exists, anyone who opens the address can create it.
  2. The welcome screen shows the WhatsApp QR code; scan it with your phone.

  Dashboard   ${origin}
  MCP         ${origin}/mcp        add this URL to Claude, Cursor or another AI app; it signs in through the dashboard
  REST API    ${origin}/v1         key on the API page; spec at ${origin}/v1/openapi.json
  Status      npm run status        Logs  npm run logs        Restart  npm run restart
  Update      git pull && npm run deploy -- --domain ${domain}${usePm2 ? " --pm2" : ""}
`);
process.exit(failures ? 1 : 0);
