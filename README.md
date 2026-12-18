<p align="center">
  <img src="public/logo.svg" width="88" height="88" alt="Nova Relay logo">
</p>

<h1 align="center">Nova Relay</h1>

<p align="center">
  <b>Self-hosted WhatsApp marketing and automation.</b><br>
  Live inbox, campaigns, 21 automations, AI replies, a REST API and MCP, in one Node process on your own machine.<br>
  Part of <a href="https://flow.primexmeta.com"><b>Nova</b></a>.
</p>

<p align="center">
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-25D366"></a>
  <img alt="Node 22.13+" src="https://img.shields.io/badge/node-%E2%89%A522.13-4395F9">
  <img alt="No Docker, no database server" src="https://img.shields.io/badge/setup-npm%20run%20setup-6366F1">
  <a href="https://flow.primexmeta.com"><img alt="Part of Nova" src="https://img.shields.io/badge/part%20of-Nova-4395F9"></a>
</p>

<p align="center">
  <img src="docs/screenshots/inbox.png" alt="Nova Relay inbox" width="900">
</p>

---

> **Part of Nova.** Nova Relay is the WhatsApp app of **[Nova](https://flow.primexmeta.com)** by PrimeX Meta.
> Discover the rest of Nova at **[flow.primexmeta.com](https://flow.primexmeta.com)**.

Link your WhatsApp number by QR code, then run everything from one dashboard:

- **Inbox**: answer chats live, with media, voice notes, replies, reactions and group chats, in a WhatsApp Web layout
  (light and dark, like WhatsApp). Your earlier chats are imported from the phone.
- **Bot replies per chat**: turn AI and other bot replies off for one chat from the Inbox or Contacts. When you reply
  yourself (Inbox, your phone, the API or MCP) the bots pause in that chat for 12 hours (set it on the AI card), so they
  never talk over you
- **Contacts and audiences**: import from a spreadsheet, group into audiences, export. A default **General** audience
  fills in by itself with everyone on your WhatsApp (saved contacts, chats and every other audience). On Contacts, tick
  people and press **Create audience** to make a new audience or a new WhatsApp group from them.
- **Templates**: reusable messages with variables and a phone preview: text with an image or document, or a **poll**,
  an **event**, a **location** or a **contact card** (with an optional message sent before it).
- **Campaigns**: send a template to an audience or to groups, paced with random delays, and follow every send. A poll
  campaign shows its votes per option.
- **Automations**: 21 cards you switch on: AI replies, FAQ, commands, conditions, group welcome, automod,
  hate-speech moderation, translation, lead capture, sentiment tags, business hours, bookings, support tickets,
  feedback, drip campaigns, re-engagement, giveaways, quizzes and polls, invite tracking, scheduled actions and a
  weekly digest.
- **AI**: any provider (Anthropic, OpenAI, Google Gemini, OpenRouter, Groq, Mistral, DeepSeek, xAI, a local Ollama or
  any OpenAI-compatible server), with a model per feature.
- **AI assistant**: **Ask AI** in the top bar (or Ctrl/Cmd + J) opens a chat on the right of every page. Ask about your
  campaigns, chats, contacts and automations, or tell it what to do ("send Maya a message that her order is ready",
  "make an audience of everyone who asked about cakes", "set up a sales bot that asks what website they need"): it can
  also write automation settings and step-by-step flows, not only switch them on. It works on your own data through
  the same tools as MCP, and the page behind it updates as soon as you approve a change. The dock button keeps the
  chat beside the page instead of over it.
  Before it sends, creates or changes anything it shows you exactly what it will do, with **Approve** and **Decline**;
  a delete shows as a red card. It has every MCP tool except logging the number out. It uses the main model from the
  **AI** page (Claude gets all the tools; OpenAI-style servers take 128, so the group-admin tools come last).
- **REST API** under `/v1` with built-in docs, and **MCP** at `/mcp` so Claude, Cursor and other AI apps can use it.
- **Light and dark themes** and a sidebar that collapses to icons.
- **Optional two-step sign-in (2FA)** with any authenticator app, plus recovery codes.

No Docker, no database server, no cloud account. The database is Node's built-in SQLite (Postgres is optional).

**Contents:** [Install on a server (one command)](#install-on-a-server-one-command) ·
[Install on your computer](#install-on-your-computer) · [Set it up with an AI agent](#set-it-up-with-an-ai-agent) ·
[First run](#first-run) · [Tour](#tour) · [Commands](#commands) · [Configuration](#configuration) ·
[REST API](#rest-api) · [MCP](#mcp) · [Server details](#server-details) · [Updating](#updating) ·
[Uninstalling](#uninstalling) · [Troubleshooting](#troubleshooting)

## Install on a server (one command)

Use this to run Nova Relay around the clock on a VPS with your own domain and https. That's also what claude.ai,
Claude Desktop and Cursor need to reach it over MCP.

**Before you start**

| You need | Details |
| --- | --- |
| A server | Ubuntu 22.04 or 24.04, or Debian 12, with **2 GB of memory** or more and root or sudo access. Any provider works (Hetzner, DigitalOcean, AWS Lightsail, Contabo...). |
| A domain or subdomain | For example `relay.example.com`. At your DNS provider add an **A record**: `relay.example.com` → the server's public IP. Wait until it resolves (`ping relay.example.com` shows the IP). |
| Open ports | **80 and 443** in your provider's firewall (security group), if it has one. |

**Install**

Log in to the server (`ssh root@your-server-ip`), then paste this, with your domain and email:

```bash
curl -fsSL https://raw.githubusercontent.com/primexmeta/Nova_Relay/main/scripts/install.sh | bash -s -- --domain relay.example.com --email you@example.com
```

It takes 5 to 10 minutes and does everything:

1. installs `git`, `curl` and **Node.js 22** (from NodeSource) when they are missing or too old;
2. downloads the code to `~/nova-relay` (or updates it when it is already there);
3. installs the packages, downloads the Chrome that WhatsApp runs in and builds the app;
4. sets `APP_PUBLIC_URL=https://relay.example.com` and `TRUST_PROXY=1` in `.env.local`;
5. installs the system libraries Chrome needs;
6. sets up [Caddy](https://caddyserver.com/) with a free Let's Encrypt certificate (add `--proxy nginx` if nginx
   already serves other sites on this server);
7. keeps the app running as the `nova-relay` **systemd service**: it starts on boot and restarts if it stops or
   crashes. Prefer **pm2**? Add `--pm2` to the command: it installs pm2 and runs the app under it instead, with
   `pm2 startup` for boot start;
8. opens ports 80 and 443 in ufw (when ufw is on) and checks https, MCP sign-in and the API from the outside.

It ends with `Done.` and the addresses below. If a step fails, it says why and how to fix it; run
the same command again after fixing it, finished steps are skipped.

**Then, right away:** open `https://relay.example.com` and create the owner account. Until it exists, the first
visitor gets to create it. Then link WhatsApp ([First run](#first-run)).

| What | Where |
| --- | --- |
| Dashboard | `https://relay.example.com` |
| MCP for AI apps | `https://relay.example.com/mcp` |
| REST API | `https://relay.example.com/v1` with the `x-api-key` header (key on the **API** page) |
| Is it running? | `cd ~/nova-relay && npm run status` |
| Logs | `npm run logs` (Ctrl+C stops following) |
| Restart (e.g. after editing `.env.local`) | `npm run restart` |
| Stop | `npm run stop` |
| Check everything | `cd ~/nova-relay && npm run deploy -- --check` |
| Update to the latest version | Paste the same install command again |

<details>
<summary>Prefer to read the script first, or to run the steps yourself?</summary>

The installer is [`scripts/install.sh`](scripts/install.sh). The same steps by hand, as root:

```bash
apt-get update && apt-get install -y git curl ca-certificates
```

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | bash - && apt-get install -y nodejs
```

```bash
git clone https://github.com/primexmeta/Nova_Relay ~/nova-relay
```

```bash
cd ~/nova-relay && npm run deploy -- --domain relay.example.com --email you@example.com
```

Installer options: `--dir /path` (default `~/nova-relay`), `--pm2` (pm2 instead of systemd), `--proxy nginx`,
`--port 3000`, `--dry-run` (only write
`.env.local` and the config files in `deploy/generated/`). Without `--domain` it only installs and builds; the app
then listens on `127.0.0.1` and is not reachable from outside.

</details>

## Install on your computer

For trying it out, or using it from your own Mac or PC. It runs while your computer is on.

**1. Install Node.js 22** (22.13 or newer) and git:

| System | How |
| --- | --- |
| macOS | `brew install node@22 git`, or the installer from [nodejs.org](https://nodejs.org) |
| Windows | The **LTS** installer from [nodejs.org](https://nodejs.org) and [Git for Windows](https://git-scm.com/download/win). Use PowerShell for the commands below. |
| Ubuntu / Debian | `curl -fsSL https://deb.nodesource.com/setup_22.x \| sudo -E bash - && sudo apt-get install -y nodejs git` |
| With nvm | `nvm install 22 && nvm use 22` (the repository has an `.nvmrc`) |

Check it with `node --version`: it must print `v22.13.0` or higher.

**2. Get the code and set it up:**

```bash
git clone https://github.com/primexmeta/Nova_Relay nova-relay
```

```bash
cd nova-relay
```

```bash
npm run setup
```

`npm run setup` installs the packages, downloads the Chrome that WhatsApp runs in (about 300 MB), builds the app and
checks everything. It ends with `Ready.` It is safe to run again; it skips what is already done.

**3. Start it:**

```bash
npm start
```

Open **http://localhost:3000**. To stop it, press **Ctrl+C** in that terminal. For development use
`npm run setup -- --skip-build` and then `npm run dev`.

## Set it up with an AI agent

Give your agent (Claude Code, Cursor, Codex, Hermes or any other) this prompt from the folder you want it in:

```text
Clone https://github.com/primexmeta/Nova_Relay and set up Nova Relay on this machine.
Follow AGENTS.md in the repository exactly: run `npm run setup`, fix anything `npm run doctor` reports,
start the app, and confirm http://localhost:3000/health answers. Then tell me to open the dashboard,
create the owner account and scan the WhatsApp QR code on the Connect page.
```

On a server, ask it to deploy instead: *"...and deploy it with `npm run deploy -- --domain relay.example.com`"*.
[AGENTS.md](AGENTS.md) is written for agents: every step, the command that checks it, what success looks like and the
fix for each known failure. `npm run doctor -- --json` gives them a machine-readable health report.

## First run

A short guided setup opens in the browser:

1. **Create the owner account.** The first visit asks for an email and a password. Only this account can sign in.
2. **Optional: turn on two-step sign-in (2FA).** Scan a QR code with an authenticator app (Google Authenticator,
   Microsoft Authenticator, 1Password, Authy...) and save the ten recovery codes. Sign-in then asks for a code after
   your password. Recommended on a server. **Skip for now** if you like: it is in **Profile** any time.
3. **Link WhatsApp.** The welcome screen shows a QR code within about 30 seconds. On your phone open WhatsApp, go to
   **Settings > Linked devices > Link a device** and scan it. The login is saved, and your recent chats are imported
   into the inbox. You can skip this and do it later on **Connect**.
4. **Optional: add an AI provider** for AI replies, the AI automations and the **Ask AI** assistant. It lives on the **AI** page; keys are
   checked with the provider and stored encrypted.

<p align="center">
  <img src="docs/screenshots/sign-up.png" alt="Create the owner account" width="440">
  <img src="docs/screenshots/welcome.png" alt="Link WhatsApp by scanning the QR code" width="440">
</p>

Something not working? Run `npm run doctor`. It checks Node, the packages, Chrome, the data folder, the port and
more, and prints the fix for each problem.

## Tour

| | |
| --- | --- |
| <img src="docs/screenshots/campaigns.png" alt="Campaigns" width="440"><br>**Campaigns**: sent, delivered and read for every send | <img src="docs/screenshots/automations.png" alt="Automations" width="440"><br>**Automations**: 21 cards, switch on what you need |
| <img src="docs/screenshots/inbox-dark.png" alt="Inbox in dark mode" width="440"><br>**Inbox** in dark mode, with WhatsApp's colours | <img src="docs/screenshots/lead-capture.png" alt="Lead capture" width="440"><br>**Lead capture**: the AI builds a lead list from chats |
| <img src="docs/screenshots/contacts.png" alt="Contacts" width="440"><br>**Contacts**, with AI auto-reply per contact | <img src="docs/screenshots/templates.png" alt="Templates" width="440"><br>**Templates** with `{{variables}}` |
| <img src="docs/screenshots/ai.png" alt="AI providers" width="440"><br>**AI**: any provider, a model per job | <img src="docs/screenshots/mcp.png" alt="MCP" width="440"><br>**MCP**: one-click setup for Claude, Cursor and others |
| <img src="docs/screenshots/campaigns-dark.png" alt="Dark theme" width="440"><br>**Dark theme**: Light, Dark or System from the top bar | <img src="docs/screenshots/collapsed-dark.png" alt="Collapsed sidebar" width="440"><br>The **sidebar collapses** to icons |

The screenshots use made-up demo data.

## Commands

| Command | What it does |
| --- | --- |
| `scripts/install.sh` | On a Debian/Ubuntu server: Node.js 22, the code and `npm run deploy` in one go ([Install on a server](#install-on-a-server-one-command)). |
| `npm run setup` | One-time setup: install, Chrome, build, doctor. Add `-- --skip-build` for development. |
| `npm run doctor` | Checks the machine and prints fixes. `-- --json` for scripts and agents. Exit code 1 on a problem. |
| `npm run deploy -- --domain <domain>` | On a Linux server: https, a systemd service and checks ([Running on a server](#running-on-a-server)). `-- --check` tests a running server. |
| `npm run uninstall` | Removes the app from this machine: the service, the https site, `node_modules`, the build and (unless `-- --keep-data`) your data. Asks first; `-- --dry-run` only shows what it would remove ([Uninstalling](#uninstalling)). |
| `npm run reset-2fa` | Turns two-step sign-in off, for when you lost your phone and your recovery codes. Run it on the server. |
| `npm run status` / `logs` / `restart` / `stop` | Control the app on a server, whether systemd (the default) or pm2 (`--pm2`) keeps it running. |
| `npm run dev` | Development server with reload, on http://localhost:3000. |
| `npm run build` / `npm start` | Production build, then the production server. |
| `npm test` | Unit and end-to-end tests (Vitest). They never touch your data. |
| `npm run typecheck` / `npm run lint` | TypeScript and ESLint. |
| `npm run --silent mcp:stdio` | A local stdio MCP server running as the owner. |

## Configuration

Nothing needs configuring to start. To change a setting, copy `.env.example` to `.env.local` and uncomment the lines
you need. `.env.local` wins over `.env`; real environment variables win over both.

| Setting | Default | What it does |
| --- | --- | --- |
| `PORT` | `3000` | The one port for the dashboard, `/v1`, `/mcp` and `/health`. |
| `HOST` | `127.0.0.1` | The address to listen on. Keep the default behind a reverse proxy; use `0.0.0.0` in a container or on a LAN. |
| `DATA_DIR` | `./data` | Database, uploaded files and generated secrets. |
| `APP_PUBLIC_URL` | `http://localhost:PORT` | The public https address. Needed for MCP on a server. |
| `TRUST_PROXY` | off | Set to `1` behind Caddy or nginx so rate limits see the real visitor. |
| `APP_SECRET` | generated | Signs cookies and tokens and encrypts AI keys. Stored in `DATA_DIR/secrets.json` if not set. |
| `MCP_API_KEY` | generated | The REST API key (`x-api-key`). Shown and rotatable on the API page. |
| `CHROME_PATH` | downloaded Chrome | Use a specific Chrome or Chromium for WhatsApp. |
| `FFMPEG_PATH` | `ffmpeg` | Optional: turns inbox recordings into real WhatsApp voice notes. |
| `DATABASE_URL` | SQLite | Optional: a Postgres URL instead of the SQLite file. |
| `UPDATE_CHECK` | on | `0` stops the 6-hourly check on GitHub for a newer version. |

Every setting, with an explanation, is in [`.env.example`](.env.example).

### Data and backups

Everything lives in `DATA_DIR` (`./data`): `marketing.db` (the database), `files/` (media) and `secrets.json`. The
WhatsApp login is in `.wwebjs_auth/`. To back up, stop the app and copy both folders. Keep the copies private: they
hold your contacts, chats and WhatsApp login.

## REST API

Every route is under `/v1` and takes the header `x-api-key: <your key>`. The key is on the **API** page (**API
Settings** tab), next to full docs for every endpoint. The OpenAPI 3.1 spec is at `/v1/openapi.json`.

```bash
curl -H "x-api-key: <your key>" http://localhost:3000/v1/openapi.json
```

Anything MCP can do, the API can do too. `GET /v1/tools` lists every MCP tool, and `POST /v1/tools/<name>` runs one,
with the tool's arguments as the JSON body (the same arguments and answers as MCP). That covers what has no route of
its own, such as group admin, WhatsApp labels and customer notes. Read tools need the `read` scope, create and edit
tools `write`, delete tools `admin`. Logging the number out stays on its own route.

```bash
curl -X POST -H "x-api-key: <your key>" -H "content-type: application/json" \
  -d '{"chatId":"919800000001@c.us"}' http://localhost:3000/v1/tools/wa_get_chat_labels
```

## MCP

MCP is one URL, `<your address>/mcp`, with OAuth sign-in:

1. Add the URL to your AI app (Claude Code, Cursor, Claude Desktop, claude.ai). The **MCP** page has a one-click
   setup for each.
2. An Allow page opens. Sign in as the owner and choose what the app may do: **Read only**, **Read and write** (no
   deletes), **Everything**, or pick by group (chats, messages, groups, contacts, templates, campaigns, automations,
   logs, settings, connection) and by kind (read, create, edit, delete). A review step shows the result.
3. Press Allow. On the MCP page you can change an app's tools, revoke it, and set daily limits for changes and deletes.

<p align="center">
  <img src="docs/screenshots/mcp-allow.png" alt="The Allow page an AI app opens" width="720">
</p>

On a server, set `APP_PUBLIC_URL` to the https address; AI apps must use exactly that host. For an AI app on the same
machine, `npm run --silent mcp:stdio` starts a stdio server as the owner with every tool and no sign-in.

## Server details

[Install on a server](#install-on-a-server-one-command) covers the usual case. `npm run deploy` is what the installer
runs once Node.js and the code are in place; run it yourself from `~/nova-relay` to change the domain or proxy:
`npm run deploy -- --domain relay.example.com [--email you@example.com] [--proxy caddy|nginx] [--port 3000] [--pm2]`.
`--pm2` runs the app under pm2 instead of systemd; running deploy again without it switches back. It uses
`sudo` for the system steps and is safe to run again.

<details>
<summary>Without apt or systemd (another Linux), or doing it by hand</summary>

`npm run deploy -- --domain relay.example.com --dry-run` only writes `.env.local` and three files in
`deploy/generated/` for your domain, paths and user, and prints the remaining steps:

- `nova-relay.service`: copy to `/etc/systemd/system/`, then `sudo systemctl enable --now nova-relay`.
- `ecosystem.config.cjs`: for pm2 instead: `pm2 start deploy/generated/ecosystem.config.cjs && pm2 save && pm2 startup`.
- `Caddyfile`: a site block for Caddy, which gets the certificate itself.
- `nginx-nova-relay.conf`: for nginx, then `sudo certbot --nginx -d relay.example.com`. It turns off buffering
  (live updates and MCP stream), allows 100 MB uploads and passes the original host and visitor IP.

The app itself needs two settings in `.env.local`, then a restart:

```
APP_PUBLIC_URL=https://relay.example.com
TRUST_PROXY=1
```

`APP_PUBLIC_URL` must be exactly the address people and AI apps use: MCP sign-in and the API docs are built from it.
Keep `HOST` at its default (`127.0.0.1`) so the app is reachable only through the proxy. Behind Cloudflare's proxy,
set Cloudflare's SSL mode to **Full (strict)**.

</details>

Sign-in cookies are https-only in production. `INSECURE_COOKIES=1` allows plain http, but https is the real fix.

## Updating

The dashboard tells you when there is a newer version: the server compares your copy with this repository's `main`
branch on GitHub every 6 hours, shows an **update available** strip under the top bar, and lists the command for your
install on **System Settings > Updates** (with a **Check now** button). It never updates anything by itself. Set
`UPDATE_CHECK=0` to turn the check off.

Back up `DATA_DIR` first (see [Data and backups](#data-and-backups)). Your data and WhatsApp login are kept; new
tables and columns are added on start.

**On a server installed with the one command:** paste the [install command](#install-on-a-server-one-command) again
(add `--pm2` again if you used it). It pulls the new code, installs the new packages, rebuilds, restarts the service and checks it. Or, from
`~/nova-relay`:

```bash
git pull && npm run deploy -- --domain relay.example.com
```

**On your computer:** stop the app (Ctrl+C), then:

```bash
git pull
```

```bash
npm run setup
```

```bash
npm start
```

## Uninstalling

Stop the app (Ctrl+C in its terminal), then from the repository:

```bash
npm run uninstall -- --dry-run
```

```bash
npm run uninstall
```

The first command only lists what would go; the second asks you to type `delete`, then:

- stops and removes the `nova-relay` systemd service or pm2 process, and the Caddy or nginx site (with its
  certificate) that `npm run deploy` set up;
- deletes `node_modules`, `.next` and `deploy/generated`;
- deletes your data: `DATA_DIR` (database, uploads, keys), `.wwebjs_auth` (the WhatsApp login), `.wwebjs_cache` and
  `.env.local`. Add `-- --keep-data` to keep them for a reinstall. A `DATA_DIR` outside the repository is never deleted.

Add `-- --remove-chrome` to also delete the downloaded Chrome (`~/.cache/puppeteer`, which other puppeteer projects may
share). Node.js, Caddy, nginx, certbot and firewall rules stay installed. Then delete the folder (`cd .. && rm -rf
<folder>`) and, on your phone, remove the linked device under **Settings > Linked devices**.

## Troubleshooting

`npm run doctor` catches most of these and prints the fix.

| Problem | Fix |
| --- | --- |
| `ReferenceError: File is not defined`, `node:sqlite` errors or "Nova Relay needs Node.js 22.13" | Node.js is too old (often 18 or 20 from the system packages). Install Node.js 22 ([Install on your computer](#install-on-your-computer), step 1), then `rm -rf node_modules && npm run setup`. On a server, the [install command](#install-on-a-server-one-command) does this for you. |
| `npm install` prints `deprecated` warnings and "N vulnerabilities" | Expected: they come from packages that WhatsApp Web and spreadsheet import depend on. Don't run `npm audit fix --force`: it downgrades those packages and breaks WhatsApp. Use `npm run setup`, which runs `npm ci` from the lockfile. |
| The QR code never appears | It takes about 30 seconds. If it doesn't come, check the server output (`journalctl -u nova-relay -n 80` on a server) for a Chrome error, then run `npm run doctor`. The machine needs internet access to `web.whatsapp.com`. |
| macOS: "Failed to launch the browser process" | macOS blocked the downloaded Chrome. Install Google Chrome from google.com/chrome: Nova Relay uses it automatically. |
| "No Chrome found for WhatsApp" | `npx puppeteer browsers install chrome`, or set `CHROME_PATH`. |
| Chrome fails on Linux (missing `.so` libraries) | `npx puppeteer browsers install chrome --install-deps` (Debian/Ubuntu, needs sudo). Or install: `libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 libxkbcommon0 libxcomposite1 libxdamage1 libxrandr2 libgbm1 libpango-1.0-0 libcairo2 libasound2` (`libasound2t64` on Ubuntu 24.04). |
| WhatsApp logged out (a red **WhatsApp is disconnected** strip on every page) | You removed the device on your phone, or WhatsApp logged it out. Open **Connect** and scan again. If it keeps failing, stop the app, delete `.wwebjs_auth/session-default` and start again. |
| "Port 3000 is already in use" | Another program uses it. Stop it, or set `PORT=4000`. |
| Can't open the app from another computer | It listens on `127.0.0.1` by default. Use a reverse proxy (above), or set `HOST=0.0.0.0` on a trusted network. |
| Lost the phone with your authenticator app | On the sign-in page, choose **Use a recovery code**. No recovery codes left? Run `npm run reset-2fa` in the app's folder on the server, sign in with your password and turn 2FA on again in **Profile**. |
| Sign-in doesn't stick on a server | You are on plain http. Use https, or set `INSECURE_COOKIES=1`. |
| `npm start` says there is no build | Run `npm run build` first (or `npm run setup`). |

## How it fits together

```
server.ts            one HTTP server: Next.js dashboard + Express API (/v1, /mcp, /oauth, /files, /health)
app/                 Next.js 16 pages and server actions (the dashboard, sign-in, the MCP Allow page)
components/          React components (ui/ = shared primitives, inbox/, automations/, mcp/)
lib/                 shared code: db (SQLite/Postgres), ai providers, automations catalogue, MCP catalogue, OpenAPI
server/              Express routes, MCP server, OAuth, automations, WhatsApp session, scheduler
scripts/             install.sh (server one-liner), setup.mjs, doctor.mjs, deploy.mjs, uninstall.mjs
tests/               cross-module tests (db, mcp, oauth, openapi); unit tests sit next to the code
```

The WhatsApp session, the campaign scheduler and the automations all run in the same process.

## Use it responsibly

Nova Relay drives WhatsApp Web through [whatsapp-web.js](https://github.com/pedroslopez/whatsapp-web.js). It is not an
official WhatsApp API, and WhatsApp can restrict or ban numbers it sees as automated or spammy. Message only people
who agreed to hear from you, keep campaign pacing slow, and never use it for spam. You are responsible for how you use
it. Nova Relay is not affiliated with WhatsApp or Meta.

## Contributing, security, license

- [CONTRIBUTING.md](CONTRIBUTING.md): set up a development copy and open a pull request.
- [SECURITY.md](SECURITY.md): report a vulnerability privately.
- [MIT License](LICENSE).

Nova Relay is part of **[Nova](https://flow.primexmeta.com)** by [PrimeX Meta](https://www.primexmeta.com).
See the rest of Nova at **[flow.primexmeta.com](https://flow.primexmeta.com)**.
