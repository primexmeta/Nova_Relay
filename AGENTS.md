# AGENTS.md: Nova Relay for AI agents

This file is for AI coding agents (Claude Code, Cursor, Codex, Hermes, Aider and others) that are asked to **set up**,
**run** or **change** Nova Relay. Humans can read [README.md](README.md) instead; both say the same things.

Nova Relay, part of [Nova](https://flow.primexmeta.com) by PrimeX Meta, is a self-hosted WhatsApp marketing and automation app: one Node.js process (`server.ts`) that serves a
Next.js 16 dashboard, an Express REST API (`/v1`), MCP (`/mcp`) and `/health`, and runs the WhatsApp session
(whatsapp-web.js in a headless Chrome), the campaign scheduler and the automations. Data is in SQLite under `./data`.

## Rules for agents

- **Do not ask the user for configuration to start.** Nothing is required: no `.env` file, no API key, no database
  server, no Docker. Secrets are generated on first start.
- **Never commit or print** `.env*`, `data/`, `.wwebjs_auth/`, `.wwebjs_cache/` or `secrets.json`. They are
  gitignored; keep it that way.
- **Two steps are the user's, not yours:** creating the owner account (email and password in the browser) and
  scanning the WhatsApp QR code with their phone. Stop and hand over at that point. Do not invent credentials and do
  not create the owner account for them unless they explicitly give you an email and password to use.
- **Do not set `HOST=0.0.0.0`** unless the user asks for network access or the app runs in a container. The first
  visitor creates the owner account, so an exposed fresh install can be taken over.
- **Use `npm`**, not yarn, pnpm or bun: `package-lock.json` is the lockfile.
- Prefer `npm run doctor -- --json` over guessing: it reports every check with a `fix` command.

## Set up (fresh clone)

Run these from the repository root, in order. Each has a check.

| # | Command | Success looks like | If it fails |
| --- | --- | --- | --- |
| 1 | `node --version` | `v22.13.0` or newer (v23, v24 are fine) | Install Node.js 22 LTS. `.nvmrc` pins 22: `nvm install && nvm use`. |
| 2 | `npm run setup` | Ends with the doctor's `Ready.` and exit code 0 | Read the failing step's output; most fixes are in the table below. Re-run: it skips finished steps. |
| 3 | `npm run doctor -- --json` | `"ok": true` | Each failed check has a `fix` field. Apply it, run the doctor again. |
| 4 | `npm start` (production) or `npm run dev` (development) | The log prints `App running on http://127.0.0.1:3000` and `Server startup complete!` | Port busy: set `PORT`. Anything else: run the doctor. |
| 5 | `curl -s http://localhost:3000/health` | JSON with a status, HTTP 200 | The app is not running or listens elsewhere (`HOST`, `PORT`). |

`npm run setup` does: Node check, `npm ci` if `node_modules` is missing, download of the Chrome that WhatsApp runs in
(`npx puppeteer browsers install chrome`, about 300 MB, into `~/.cache/puppeteer`), `npm run build`, then the doctor.
For development only, `npm run setup -- --skip-build` skips the build and you use `npm run dev`.

`npm start` runs in the foreground. To keep it running after you finish, use the user's process manager
(`pm2 start npm --name nova-relay -- start`) or a background shell; say which you used.

Then tell the user:

> Open http://localhost:3000 and create the owner account. The welcome screen then shows the QR code: scan it with
> WhatsApp on your phone (**Settings > Linked devices > Link a device**). You can also do it later on **Connect**.

After sign-up the app sends the owner to `/welcome` (optional two-step sign-in, link WhatsApp, optional AI, done). The dashboard redirects there
until the owner finishes or skips it, or a number has been linked (`app_owner.onboarded_at`, `lib/onboarding.ts`).

The QR code takes about 30 seconds to appear. WhatsApp needs outbound internet access to `web.whatsapp.com`.

## Known failures and their fixes

| Symptom | Fix |
| --- | --- |
| `npm ci` fails with `EBADENGINE`, node:sqlite errors, `ReferenceError: File is not defined`, or `npm start` says "needs Node.js 22.13" | Node is older than 22.13 (`npm start`, `dev` and `build` check it first). Install Node 22, then `rm -rf node_modules && npm run setup`. |
| `No Chrome found for WhatsApp` | `npx puppeteer browsers install chrome`, or set `CHROME_PATH=/path/to/chrome` in `.env.local`. |
| Chrome exits with `error while loading shared libraries` (Linux) | `npx puppeteer browsers install chrome --install-deps` (needs sudo), or `sudo apt-get install -y libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 libxkbcommon0 libxcomposite1 libxdamage1 libxrandr2 libgbm1 libpango-1.0-0 libcairo2 libasound2` (`libasound2t64` on Ubuntu 24.04). |
| Chrome cannot start as root in a container | Already handled: the app passes `--no-sandbox`. If it still fails, check memory (needs about 1 GB). |
| `Cannot listen on 127.0.0.1:3000: port 3000 is already in use` | Another program (or another copy of the app) has the port. Stop it or set `PORT=4000` in `.env.local`. |
| `npm start` complains about a missing build | `npm run build`. |
| The QR code never shows; log says `net::ERR_...` at web.whatsapp.com | No internet access to WhatsApp from this machine (firewall, proxy, sandbox). Not fixable in the app. |
| The dashboard is unreachable from another machine | By design it listens on `127.0.0.1`. Use a reverse proxy (README > Running on a server) or `HOST=0.0.0.0` on a trusted network. |
| Sign-in does not stick on a server over http | Use https behind a reverse proxy, or `INSECURE_COOKIES=1`. |
| Owner locked out by two-step sign-in (no phone, no recovery code) | Only when the user asks: `npm run reset-2fa` on the server turns it off; they sign in with the password and can turn it on again in **Profile**. Never turn 2FA off on your own. |
| WhatsApp logged out / keeps asking for a QR | The device was removed on the phone. Scan again on **Connect**. If it loops: stop the app, delete `.wwebjs_auth/session-default`, start again. |

## Configuration

All optional, in `.env.local` (copy from `.env.example`). The ones an agent may need:

| Variable | Default | Use |
| --- | --- | --- |
| `PORT` | `3000` | One port for everything. |
| `HOST` | `127.0.0.1` | `0.0.0.0` only for containers or a trusted LAN. |
| `DATA_DIR` | `./data` | Where the database, files and secrets live. |
| `APP_PUBLIC_URL` | `http://localhost:PORT` | The https origin on a server (needed for MCP). |
| `TRUST_PROXY` | unset | `1` behind Caddy or nginx. |
| `CHROME_PATH` | downloaded Chrome | A specific Chrome or Chromium. |
| `DEV_LOGIN` | unset | `1` adds a "Dev sign-in" button in development (ignored in production). |
| `UPDATE_CHECK` | on | `0` stops the 6-hourly GitHub check behind the dashboard's "update available" strip (`lib/update-check.ts`). |

## Server deployment (when the user asks for it)

On a Debian or Ubuntu server, one command does everything. Ask the user for the **domain** (and optionally an email
for Let's Encrypt); those are the only inputs. The domain's DNS `A` record must already point at the server.

```bash
npm run deploy -- --domain relay.example.com --email you@example.com
```

On a fresh server without Node 22 or the code, `scripts/install.sh` does it all (git, Node.js 22 from NodeSource, clone
to `~/nova-relay`, then this deploy): `curl -fsSL https://raw.githubusercontent.com/primexmeta/Nova_Relay/main/scripts/install.sh | bash -s -- --domain relay.example.com --email you@example.com`.
Do not run `npm audit fix --force`: it downgrades puppeteer and whatsapp-web.js and breaks WhatsApp.

| Step | What it does | If it fails |
| --- | --- | --- |
| DNS | the domain resolves to this server (a NAT warning on AWS/GCP is normal) | add the A record, wait, run again |
| Setup | `scripts/setup.mjs` as the repo's owner | see the setup table above |
| `.env.local` | `APP_PUBLIC_URL=https://<domain>`, `TRUST_PROXY=1` | — |
| Chrome libraries | `apt-get install` of what headless Chrome needs | read the apt output |
| Proxy | Caddy (default; certificate automatic) or `--proxy nginx` (certbot). An nginx already serving other sites is detected and used | port 80/443 taken: `--proxy nginx`, or stop that program |
| Service | systemd unit `nova-relay` (boot start, restart on crash), restarted to pick up the build; with `--pm2` a pm2 process `nova-relay` plus `pm2 startup` instead (each switch removes the other) | `npm run logs` |
| Firewall | ufw allows 80 and 443 if ufw is on | also open them in the provider's firewall |
| Check | `/health` over https, OAuth issuer = the domain, `/mcp` returns 401 with a sign-in challenge, `/v1` answers | `npm run deploy -- --check` after fixing |

It uses `sudo` for system steps (or runs them directly as root), is idempotent, and exits non-zero on failure.
Without apt or systemd, or with `--dry-run`, it only writes `.env.local` and `deploy/generated/` (Caddyfile,
nginx config, systemd unit) and prints the manual steps. Then tell the user to open `https://<domain>` and create the
owner account **immediately** (the first visitor creates it), and that the MCP URL is `https://<domain>/mcp`.
Updating later: `git pull && npm run deploy -- --domain <domain>`.

## Uninstall (only when the user asks)

`npm run uninstall` removes the service, the https site, `node_modules`, the build and the user's data (database,
WhatsApp login, `.env.local`). It cannot be undone, so: run `npm run uninstall -- --dry-run` first, show the user the
list, and run the real command only after they confirm. Use `-- --keep-data` unless they said to delete their data too.
It refuses to run without a terminal unless given `-- --yes`; pass `--yes` only after that confirmation.

## Working on the code

| Task | Command |
| --- | --- |
| Type check | `npm run typecheck` |
| Lint | `npm run lint` (0 errors expected; warnings exist) |
| Tests | `npm test` (Vitest; uses a temporary `DATA_DIR`, never real data, never sends WhatsApp messages) |
| Build | `npm run build` |
| Run | `npm run dev` with `DEV_LOGIN=1` in `.env.local` for a passwordless local sign-in |

Before you finish a change: `npm run typecheck && npm test && npm run lint`, plus `npm run build` if you touched
pages, components or config.

Where things are:

```
server.ts            entry point: one HTTP server; routes /v1 /mcp /oauth /files /api/db /api/realtime /health to Express,
                     everything else to Next.js; listens on HOST:PORT; starts the background services
proxy.ts             Next.js proxy: sign-in check for dashboard pages
app/                 Next.js pages and server actions ("use server" files; every exported action calls requireOwner())
  (dashboard)/       the signed-in dashboard          login/  owner sign-up and sign-in      welcome/  first-run setup after sign-up
  connect/consent/   the MCP Allow page               globals.css  the design tokens (Nova + WhatsApp)
components/          React components; ui/ holds the shared primitives (shadcn style)
lib/                 shared code: db/ (schema.ts, SQLite/Postgres), auth/, ai/, automations/, mcp/, openapi/
server/              Express app (app.ts), routes/, mcp/, oauth/, automations/, config/ (env, Chrome, WhatsApp
                     session), data/ (queries), helpers/ (scheduler, campaign and outbox senders), inbox/, channels/
scripts/             install.sh (server one-liner), check-node.mjs, setup.mjs, doctor.mjs, deploy.mjs (server with domain and https), uninstall.mjs, reset-2fa.ts
tests/               cross-module tests; unit tests sit next to the code as *.test.ts
lib/auth/            owner sign-in: session.ts (cookie), owner.ts, two-factor.ts + totp.ts (optional 2FA, recovery codes)
server/assistant/    the dashboard's AI assistant (Ask AI): agent.ts runs the model with the MCP tools in-process (reads at once,
                     sends and changes only after the owner approves), routes.ts serves /api/assistant (owner cookie)
components/assistant/ its panel (top bar button, Ctrl/Cmd + J)
lib/brand.ts         NOVA_URL (https://flow.primexmeta.com): every "Part of Nova" link uses it
public/logo.svg      the Nova Relay mark (also app/icon.svg, app/favicon.ico, app/apple-icon.png)
```

Conventions:

- TypeScript everywhere, no `any` without a reason in a comment. Follow the style of the file you edit.
- Every exported function in a `"use server"` file is a public HTTP endpoint: start it with `await requireOwner()`,
  or do not export it.
- New tables go in `lib/db/schema.ts` and must work on SQLite and Postgres; they are created on start.
- New settings go in `.env.example` (and the README if users need them) and in `scripts/doctor.mjs` if they can break
  startup.
- Design: colours come from tokens in `app/globals.css`. WhatsApp green (`--primary` `#128C7E`, `#25D366`) is the
  action colour; Nova blue (`#4395F9`) is focus and info; page headers use `.nova-hero`. The font is Geist (`geist`
  package). Light and dark themes (top bar toggle: Light, Dark, System; `lib/ui/appearance.ts` sets `.dark` on
  `<html>` before paint). Use the tokens (`bg-card`, `text-muted-foreground`, `border-border`) or give fixed palette
  colours a `dark:` pair; a dark fallback layer in `globals.css` covers plain `bg-amber-50`-style classes. The inbox
  (`.wa-inbox`) uses WhatsApp's own light and dark colours. The sidebar collapses to icons (`data-sidebar` on `<html>`).
- In tables, the first column is left-aligned and the others centred. Every password field has a show/hide toggle.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
