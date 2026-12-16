#!/usr/bin/env node
// Day-to-day control of a running Nova Relay, whichever keeps it running: the systemd service that `npm run deploy`
// installs, or pm2 (`npm run deploy -- --pm2`, or `pm2 start npm --name nova-relay -- start` by hand).
//
//   npm run status     is it running, since when, and does /health answer
//   npm run logs       follow the log (Ctrl+C to stop following)
//   npm run restart    restart it, e.g. after changing .env.local
//   npm run stop       stop it (it stays stopped until `npm run restart` or a reboot)

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const action = process.argv[2];
if (!["status", "logs", "restart", "stop"].includes(action)) {
    console.error("Usage: npm run status | logs | restart | stop");
    process.exit(2);
}

const hasCmd = (cmd) => spawnSync("sh", ["-c", `command -v ${cmd}`], { stdio: "ignore" }).status === 0;
const isRoot = process.getuid?.() === 0;
const sudo = (args) => (isRoot ? args : ["sudo", ...args]);
const run = (args) => spawnSync(args[0], args.slice(1), { stdio: "inherit" }).status ?? 1;

const systemd = process.platform === "linux" && hasCmd("systemctl") && fs.existsSync("/etc/systemd/system/nova-relay.service");
const pm2 = hasCmd("pm2") && spawnSync("pm2", ["describe", "nova-relay"], { stdio: "ignore" }).status === 0;

const envFile = (() => {
    try {
        return fs.readFileSync(path.join(root, ".env.local"), "utf8");
    } catch {
        return "";
    }
})();
const port = Number(process.env.PORT || envFile.match(/^\s*PORT\s*=\s*["']?(\d+)/m)?.[1] || 3000);
const health = async () => {
    try {
        const r = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(3000) });
        return r.status === 200;
    } catch {
        return false;
    }
};

let code = 0;
if (systemd) {
    if (action === "status") code = run(["systemctl", "status", "nova-relay", "--no-pager", "--lines=15"]);
    if (action === "logs") code = run(["journalctl", "-u", "nova-relay", "-f", "-n", "100"]);
    if (action === "restart") code = run(sudo(["systemctl", "restart", "nova-relay"]));
    if (action === "stop") code = run(sudo(["systemctl", "stop", "nova-relay"]));
} else if (pm2) {
    if (action === "status") code = run(["pm2", "describe", "nova-relay"]);
    if (action === "logs") code = run(["pm2", "logs", "nova-relay", "--lines", "100"]);
    if (action === "restart") code = run(["pm2", "restart", "nova-relay", "--update-env"]);
    if (action === "stop") code = run(["pm2", "stop", "nova-relay"]);
} else {
    const up = await health();
    console.log(up ? `Nova Relay answers on port ${port}, started by hand (npm start).` : `Nova Relay is not running as a service on this machine.`);
    if (action !== "status") {
        console.log(up ? "It runs in the terminal where you started it: press Ctrl+C there to stop it, then `npm start` again." : "Start it with `npm start`. On a server, `npm run deploy -- --domain <domain>` installs it as a service.");
        code = 1;
    }
    process.exit(action === "status" && up ? 0 : code || 1);
}

if (action === "restart" || action === "status") {
    let up = false;
    for (let i = 0; i < (action === "restart" ? 45 : 1) && !up; i++) {
        if (action === "restart") await new Promise((r) => setTimeout(r, 1000));
        up = await health();
    }
    console.log(up ? `\n\x1b[32m✓\x1b[0m http://127.0.0.1:${port}/health answers` : `\n\x1b[33m!\x1b[0m http://127.0.0.1:${port}/health does not answer${action === "restart" ? " yet: npm run logs shows why" : ""}`);
    if (!up) code = code || 1;
}
process.exit(code);
