<p align="center">
  <img src="public/logo.svg" width="88" height="88" alt="Nova Relay logo">
</p>

<h1 align="center">Nova Relay</h1>

<p align="center">
  <b>Self-hosted WhatsApp marketing and automation.</b><br>
  Live inbox, campaigns, 21 automations, AI replies, a REST API and MCP, in one Node process on your own machine.
</p>

<p align="center">
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-25D366"></a>
  <img alt="Node 22.13+" src="https://img.shields.io/badge/node-%E2%89%A522.13-4395F9">
  <img alt="No Docker, no database server" src="https://img.shields.io/badge/setup-npm%20run%20setup-6366F1">
  <img alt="Part of the Nova family" src="https://img.shields.io/badge/Nova-family-09090B">
</p>

<p align="center">
  <img src="docs/screenshots/campaigns.png" alt="Nova Relay campaigns page" width="860">
</p>

---

Link your WhatsApp number by QR code, then run everything from one dashboard:

- **Inbox**: answer chats live, with media, voice notes, replies, reactions and group chats, in a WhatsApp Web layout.
- **Contacts and audiences**: import from a spreadsheet, group into audiences, export.
- **Templates**: reusable messages with variables and a phone preview.
- **Campaigns**: send a template to an audience or to groups, paced with random delays, and follow every send.
- **Automations**: 21 cards you switch on: AI replies, FAQ, commands, conditions, group welcome, automod,
  hate-speech moderation, translation, lead capture, sentiment tags, business hours, bookings, support tickets,
  feedback, drip campaigns, re-engagement, giveaways, quizzes and polls, invite tracking, scheduled actions and a
  weekly digest.
- **AI**: any provider (Anthropic, OpenAI, Google Gemini, OpenRouter, Groq, Mistral, DeepSeek, xAI, a local Ollama or
  any OpenAI-compatible server), with a model per feature.
- **REST API** under `/v1` with built-in docs, and **MCP** at `/mcp` so Claude, Cursor and other AI apps can use it.

No Docker, no database server, no cloud account. The database is Node's built-in SQLite (Postgres is optional).

## Set it up with an AI agent

Give your agent (Claude Code, Cursor, Codex, Hermes or any other) this prompt from the folder you want it in:

```text
Clone https://github.com/primexmeta/marketing_ai_automation and set up Nova Relay on this machine.
Follow AGENTS.md in the repository exactly: run `npm run setup`, fix anything `npm run doctor` reports,
start the app, and confirm http://localhost:3000/health answers. Then tell me to open the dashboard,
create the owner account and scan the WhatsApp QR code on the Connect page.
```

[AGENTS.md](AGENTS.md) is written for agents: every step, the command that checks it, what success looks like and
the fix for each known failure. `npm run doctor -- --json` gives them a machine-readable health report.

## Quick start (by hand)

You need **Node.js 22.13 or newer** and about 1 GB of free RAM. That's all.

```bash
git clone https://github.com/primexmeta/marketing_ai_automation nova-relay
cd nova-relay
npm run setup      # installs, downloads WhatsApp's Chrome, builds, then checks everything
npm start          # http://localhost:3000
```

`npm run setup` is safe to run again; it skips what is already done. For development use
`npm run setup -- --skip-build` and then `npm run dev`.

Then, in the browser, a short guided setup takes you through it:

1. **Create the owner account.** The first visit asks for an email and a password. Only this account can sign in.
2. **Link WhatsApp.** Right after sign-up the welcome screen shows the QR code. On your phone open WhatsApp, go to
   **Settings > Linked devices > Link a device** and scan it. The login is saved. You can skip this and do it later
   on **Connect**; until a number is linked, the dashboard shows a reminder.
3. **Optional: add an AI provider.** The welcome screen offers it; it lives on the **AI** page. Keys are checked
   with the provider and stored encrypted.

Something not working? Run `npm run doctor`. It checks Node, dependencies, Chrome, the data folder, the port and
more, and prints the fix for each problem.

<p align="center">
  <img src="docs/screenshots/automation.png" alt="Automations page" width="420">
  <img src="docs/screenshots/mcp.png" alt="MCP page" width="420">
</p>

## Commands

| Command | What it does |
| --- | --- |
| `npm run setup` | One-time setup: install, Chrome, build, doctor. Add `-- --skip-build` for development. |
| `npm run doctor` | Checks the machine and prints fixes. `-- --json` for scripts and agents. Exit code 1 on a problem. |
| `npm run deploy -- --domain <domain>` | On a Linux server: https, a systemd service and checks ([Running on a server](#running-on-a-server)). `-- --check` tests a running server. |
| `npm run uninstall` | Removes the app from this machine: the service, the https site, `node_modules`, the build and (unless `-- --keep-data`) your data. Asks first; `-- --dry-run` only shows what it would remove ([Uninstalling](#uninstalling)). |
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

## MCP

MCP is one URL, `<your address>/mcp`, with OAuth sign-in:

1. Add the URL to your AI app (Claude Code, Cursor, Claude Desktop, claude.ai). The **MCP** page has a one-click
   setup for each.
2. An Allow page opens. Sign in as the owner and tick the tools the app may use: they are grouped (chats, messages,
   groups, contacts, templates, campaigns, automations, logs, settings, connection) and marked read, create, edit or
   delete.
3. Press Allow. On the MCP page you can change an app's tools, revoke it, and set daily limits for changes and deletes.

On a server, set `APP_PUBLIC_URL` to the https address; AI apps must use exactly that host. For an AI app on the same
machine, `npm run --silent mcp:stdio` starts a stdio server as the owner with every tool and no sign-in.

## Running on a server

To use Nova Relay from anywhere, and to connect AI apps such as claude.ai, Claude Desktop or Cursor over MCP, run it
on an always-on Linux server (a VPS) with your own domain and https. One command sets it all up.

**You need:** a server with Ubuntu or Debian and at least 2 GB of memory, and a domain or subdomain you control
(here `relay.example.com`).

1. **Point the domain at the server.** At your DNS provider, add an `A` record: `relay.example.com` → the server's
   public IP. Allow ports 80 and 443 in your provider's firewall, if it has one.
2. **Get the code and Node.js 22** on the server (as the user that should run the app, or as root):

   ```bash
   git clone https://github.com/primexmeta/marketing_ai_automation nova-relay && cd nova-relay
   ```

3. **Deploy:**

   ```bash
   npm run deploy -- --domain relay.example.com --email you@example.com
   ```

   It installs and builds the app, sets `APP_PUBLIC_URL` and `TRUST_PROXY` in `.env.local`, installs Chrome's
   system libraries, sets up [Caddy](https://caddyserver.com/) with a free Let's Encrypt certificate, runs the app as
   a `nova-relay` systemd service (starts on boot, restarts if it stops), opens ports 80 and 443 in ufw, and then
   checks https, MCP sign-in and the API from the outside. It uses `sudo` for the system steps and is safe to run
   again. Already running nginx for other sites? Add `--proxy nginx` (it uses certbot for the certificate).

4. **Create the owner account right away** at `https://relay.example.com`. Until it exists, the first visitor gets
   to create it. Then scan the WhatsApp QR code on the welcome screen.

Then:

| What | Where |
| --- | --- |
| Dashboard | `https://relay.example.com` |
| MCP | `https://relay.example.com/mcp`: add it to your AI app; it signs in through the dashboard |
| REST API | `https://relay.example.com/v1` with the `x-api-key` header (key on the API page) |
| Logs | `journalctl -u nova-relay -f` |
| Check everything | `npm run deploy -- --check` |

<details>
<summary>Doing it by hand, or on another Linux</summary>

`npm run deploy -- --domain relay.example.com --dry-run` only writes `.env.local` and three files in
`deploy/generated/` for your domain, paths and user, and prints the remaining steps:

- `nova-relay.service`: copy to `/etc/systemd/system/`, then `sudo systemctl enable --now nova-relay`.
  (pm2 works too: `pm2 start npm --name nova-relay -- start && pm2 save && pm2 startup`.)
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

```bash
git pull
npm run setup
```

Then restart the app. On a server set up with `npm run deploy`, run `git pull && npm run deploy -- --domain
relay.example.com` instead: it rebuilds, restarts the service and checks it. New tables and columns are added on start; your data and WhatsApp login are kept. Back up
`DATA_DIR` first.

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
| The QR code never appears | It takes about 30 seconds. If it doesn't come, check the server output for a Chrome error, then run `npm run doctor`. |
| "No Chrome found for WhatsApp" | `npx puppeteer browsers install chrome`, or set `CHROME_PATH`. |
| Chrome fails on Linux (missing `.so` libraries) | `npx puppeteer browsers install chrome --install-deps` (Debian/Ubuntu, needs sudo). Or install: `libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 libxkbcommon0 libxcomposite1 libxdamage1 libxrandr2 libgbm1 libpango-1.0-0 libcairo2 libasound2` (`libasound2t64` on Ubuntu 24.04). |
| WhatsApp logged out | You removed the device on your phone. Open **Connect** and scan again. If it keeps failing, stop the app, delete `.wwebjs_auth/session-default` and start again. |
| "Port 3000 is already in use" | Another program uses it. Stop it, or set `PORT=4000`. |
| Can't open the app from another computer | It listens on `127.0.0.1` by default. Use a reverse proxy (above), or set `HOST=0.0.0.0` on a trusted network. |
| Sign-in doesn't stick on a server | You are on plain http. Use https, or set `INSECURE_COOKIES=1`. |
| `npm start` says there is no build | Run `npm run build` first (or `npm run setup`). |

## How it fits together

```
server.ts            one HTTP server: Next.js dashboard + Express API (/v1, /mcp, /oauth, /files, /health)
app/                 Next.js 16 pages and server actions (the dashboard, sign-in, the MCP Allow page)
components/          React components (ui/ = shared primitives, inbox/, automations/, mcp/)
lib/                 shared code: db (SQLite/Postgres), ai providers, automations catalogue, MCP catalogue, OpenAPI
server/              Express routes, MCP server, OAuth, automations, WhatsApp session, scheduler
scripts/             setup.mjs and doctor.mjs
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

Nova Relay is part of the **Nova** family by [PrimeX Meta](https://www.primexmeta.com).
