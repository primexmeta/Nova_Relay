# Nova Relay

Self-hosted WhatsApp marketing and automation. Link your WhatsApp number by QR code, then run everything from one
dashboard on your own machine:

- **Inbox**: read and answer chats live, with media and voice notes.
- **Contacts and audiences**: import contacts from a spreadsheet, group them into audiences, export them.
- **Templates**: reusable messages with variables and a phone preview.
- **Campaigns**: send a template to an audience or groups, paced with a random delay between messages, and follow
  each send in the campaign log.
- **Automations**: 21 cards you switch on and set up, such as prompt-based AI replies, FAQ, commands, conditions,
  group welcome, automod, hate-speech moderation, auto translation, lead capture, sentiment tags, business hours,
  bookings, support tickets, feedback requests, drip campaigns, re-engagement, giveaways, quizzes and polls, invite
  tracking, scheduled actions and a weekly digest.
- **AI**: pick any provider on the AI page (Anthropic, OpenAI, Google Gemini, OpenRouter, Groq, Mistral, DeepSeek,
  xAI, a local Ollama, or any OpenAI-compatible server).
- **REST API** under `/v1`, with an API docs page.
- **MCP** at `/mcp`, so AI apps such as Claude Code, Cursor, Claude Desktop and claude.ai can use the app's tools.

It is one Node process. `server.ts` serves the dashboard (Next.js), the REST API, MCP and `/health` on one port. The
WhatsApp session, the campaign scheduler and the automations run in the same process.

## Requirements

- **Node.js 22.13 or newer** (tested on Node 22). Nothing else to install: no Docker, no database server, no Python
  and no compiler. The database is Node's built-in SQLite.
- About **1 GB of free RAM**. WhatsApp runs inside a headless Chrome, and that takes most of it.
- About 500 MB of disk for `node_modules` and the Chrome download, plus room for your data.
- A phone with WhatsApp, to scan the QR code.

It runs on Windows, macOS and Linux.

## Quick start

```bash
git clone <repo-url> nova-relay
cd nova-relay
npm install
npm run build
npm start
```

`npm install` takes a few minutes. It also downloads the Chrome that WhatsApp runs in (into `~/.cache/puppeteer`,
about 300 MB). You do not need Chrome installed yourself.

For development, run `npm run dev` instead of `npm run build` and `npm start`. To use another port, set `PORT`
(for example `PORT=4000 npm start`, or put `PORT=4000` in `.env.local`).

### First sign-in

Open http://localhost:3000. The first visit asks you to create the owner account with an email and a password. This
is a single-owner app: only that account can sign in.

### Link WhatsApp

Open **Connect** in the sidebar. After about 30 seconds a QR code appears. On your phone open WhatsApp, go to
**Settings > Linked devices > Link a device** and scan it. The login is saved, so you only scan again if you unlink
the device from your phone.

### Add an AI provider

AI features are optional and are set up on the **AI** page, not in the env file. Add a connection, paste its API key
(or the address of your Ollama or OpenAI-compatible server), and pick a main model and a fast model. You can give a
single feature its own model. Keys are checked with the provider, then stored encrypted in the database.

## Configuration

Nothing needs to be configured to start. To change a setting, copy `.env.example` to `.env.local` and uncomment the
lines you need. `server.ts` reads `.env.local`, then `.env`; real environment variables win.

The settings you are most likely to touch:

| Setting | What it does |
| --- | --- |
| `PORT` | The port for everything. Default 3000. |
| `DATA_DIR` | Where the app keeps its data. Default `./data`. |
| `APP_PUBLIC_URL` | The app's public https address, needed for MCP on a server. |
| `APP_SECRET` | Signs sign-in cookies and tokens. Generated if not set. |
| `MCP_API_KEY` | The REST API key. Generated if not set. |
| `CHROME_PATH` | Use a specific Chrome instead of the downloaded one. |
| `FFMPEG_PATH` | ffmpeg for voice notes recorded in the inbox. Optional. |
| `DATABASE_URL` | Use Postgres instead of the built-in SQLite file. Optional. |

See `.env.example` for every setting and what it does.

### Data and backups

Everything the app keeps is in `DATA_DIR` (`./data` by default):

- `marketing.db`: the SQLite database (contacts, chats, campaigns, settings, AI keys).
- `files/`: uploaded and received media.
- `secrets.json`: the generated app secret and REST API key.

The WhatsApp login is kept separately in `.wwebjs_auth/` (set by `WWEBJS_AUTH_DIR`).

To back up, stop the app and copy `DATA_DIR` somewhere safe. Copy `.wwebjs_auth/` too if you want to skip the QR scan
after a restore. Both folders hold private data, so keep the copies private.

## REST API

Every route is under `/v1` and needs the header `x-api-key: <your key>`.

- The key is shown, with copy and rotate buttons, on the **API** page, **API Settings** tab. It is generated on first start,
  or you can set it yourself with `MCP_API_KEY`.
- The **API Docs** tab lists every endpoint with its request, responses and errors.
- The machine-readable spec is at `/v1/openapi.json` (OpenAPI 3.1).

```bash
curl -H "x-api-key: <your key>" http://localhost:3000/v1/openapi.json
```

## MCP

MCP is one URL: `<your address>/mcp`. It uses OAuth sign-in only, with no API keys.

1. Add the URL to your AI app (Claude Code, Cursor, Claude Desktop or claude.ai).
2. The app opens an Allow page in your browser. Sign in as the owner and tick the tools the AI app may use. Tools are
   grouped (chats, messages, groups, contacts, templates, campaigns, automations, logs, settings, connection) and
   marked read, create, edit or delete.
3. Press Allow.

On the **MCP** page you can change an app's tools, revoke it, and set daily limits for changes and deletes. Reads are
never limited. The count starts again at midnight UTC.

On a server, set `APP_PUBLIC_URL` to the app's public https address. AI apps must use exactly that host.

For an AI app on the same machine, `npm run --silent mcp:stdio` starts a local stdio MCP server. It runs as the owner
with every tool and no sign-in, so use it only on a machine you trust.

## Running on a server

Any machine that stays on works: a VPS, a home server, or a spare PC. Follow the quick start there, then:

**Keep it running.** Use a process manager so it restarts after a crash or a reboot. With
[pm2](https://pm2.keymetrics.io/), from the project folder:

```bash
npm install -g pm2
pm2 start npm --name nova-relay -- start
pm2 save
pm2 startup        # prints the command that starts pm2 at boot
```

A systemd service or a Windows service that runs `npm start` in the project folder works just as well.

**Use https.** Put a reverse proxy in front of the app and point it at `127.0.0.1:3000`. With
[Caddy](https://caddyserver.com/), which gets the certificate for you:

```
relay.example.com {
    reverse_proxy 127.0.0.1:3000
}
```

With nginx, turn off response buffering (`proxy_buffering off;`) so live updates reach the browser.

Then set these in `.env.local` and restart:

```
APP_PUBLIC_URL=https://relay.example.com
TRUST_PROXY=1
```

Sign-in cookies are https-only in production. If you really must serve plain http on a server, set
`INSECURE_COOKIES=1`, but https is the better fix.

Do not expose the port to the internet without https in front of it.

## Updating

```bash
git pull
npm install
npm run build
```

Then restart the app (`pm2 restart nova-relay`, or stop and run `npm start` again). Your data and WhatsApp login are
kept. New database tables and columns are added on start. Back up `DATA_DIR` first.

## Troubleshooting

**The QR code does not show.** It takes about 30 seconds after start; the page says "Starting" until then. If it never
appears, check the server output for a Chrome error.

**"No Chrome found for WhatsApp".** The Chrome download during `npm install` was skipped or failed. Run:

```bash
npx puppeteer browsers install chrome
```

Or set `CHROME_PATH` to a Chrome or Chromium you already have.

**Chrome fails to start on Linux** (errors about missing `.so` libraries). A minimal Linux server may lack the
libraries Chrome needs. This is not a requirement on Windows or macOS. On Debian or Ubuntu:

```bash
npx puppeteer browsers install chrome --install-deps
```

or install them by hand:

```bash
sudo apt-get install -y libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 libxkbcommon0 \
  libxcomposite1 libxdamage1 libxrandr2 libgbm1 libpango-1.0-0 libcairo2 libasound2
```

(On Ubuntu 24.04 the last one is `libasound2t64`.)

**WhatsApp logged out.** This happens if you remove the device under Linked devices on your phone, or WhatsApp ends
the session. Open **Connect** and scan the new QR code. If it keeps failing, stop the app, delete
`.wwebjs_auth/session-default`, and start it again.

**Port already in use.** Another program, or another copy of the app, is using port 3000. Stop it, or start on another
port with `PORT=4000`.

**Sign-in does not stick on a server.** You are on plain http. Put the app behind https (see above), or set
`INSECURE_COOKIES=1`.

## Use it responsibly

Nova Relay drives WhatsApp Web through [whatsapp-web.js](https://github.com/pedroslopez/whatsapp-web.js). This is not
an official WhatsApp API, and WhatsApp can restrict or ban numbers that it sees as automated or spammy. Message only
people who agreed to hear from you, keep the campaign pacing slow, and do not use it for spam. You are responsible for
how you use it.

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md) to work on the code, and [SECURITY.md](SECURITY.md) to report a vulnerability.

## License

[MIT](LICENSE)
