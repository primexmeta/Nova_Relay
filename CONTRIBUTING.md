# Contributing to Nova Relay

Thanks for helping. Bug reports, fixes and small focused features are all welcome. For a bigger change, open an issue
first so we can agree on the approach before you spend time on it.

## Setup

You need Node.js 22.13 or newer. Nothing else: no Docker, no database server, no build tools.

```bash
git clone https://github.com/primexmeta/marketing_ai_automation nova-relay
cd nova-relay
npm run setup -- --skip-build   # install, download WhatsApp's Chrome, check the machine
npm run dev
```

If anything is off, `npm run doctor` says what and how to fix it. AI agents working on the code should read
[AGENTS.md](AGENTS.md); it has the same rules in checklist form.

Open http://localhost:3000, create the owner account and, if your change touches WhatsApp, link a test number on
**Connect**. Use a spare number for development, not your main one.

`npm run dev` restarts the server when server files change. Wait for http://localhost:3000/health to answer before you
test again.

For a quick sign-in while developing, put `DEV_LOGIN=1` in `.env.local`. It adds a "Dev sign-in" button on the login
page. It is ignored in production builds.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run setup` | Install, Chrome download, build and doctor (`-- --skip-build` for development) |
| `npm run doctor` | Checks the machine and prints fixes (`-- --json` for scripts) |
| `npm run dev` | Development server with reload |
| `npm run build` | Production build of the dashboard |
| `npm start` | Production server (run `npm run build` first) |
| `npm test` | Unit and end-to-end tests (Vitest) |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript check, no output files |
| `npm run --silent mcp:stdio` | Local stdio MCP server, as the owner |

## Project layout

```
server.ts            Entry point: one HTTP server for Next.js and the Express API
proxy.ts             Next.js proxy (sign-in checks for dashboard pages)
app/                 Next.js pages and server actions
  (dashboard)/       The signed-in dashboard
  login/             Owner sign-up and sign-in
  connect/consent/   The MCP Allow page
components/          React components (ui/ holds the shared primitives)
lib/                 Code shared by the dashboard and the server
  db/                Database layer: SQLite driver, schema, queries (Postgres optional)
  ai/                AI providers and per-feature model choice
  automations/       Automation catalogue
  mcp/               MCP tool catalogue
  openapi/           OpenAPI spec for /v1
server/              Express API and background services
  app.ts             Express app: /v1, /mcp, /health
  routes/            REST API routes
  mcp/               MCP server and tools (see server/mcp/README.md)
  oauth/             OAuth for MCP
  automations/       One folder per automation
  config/            Env, logging, Chrome lookup, WhatsApp session
  data/              Data access used by the API and MCP
  inbox/, channels/  Incoming messages and the WhatsApp channel
scripts/             setup.mjs and doctor.mjs (plain Node, no build needed)
tests/               Tests that span modules (db, mcp, oauth, openapi)
```

Smaller tests sit next to the code they test as `*.test.ts`.

Next.js here is version 16, which differs from older versions in places. When in doubt, read the guides in
`node_modules/next/dist/docs/`.

## Tests never touch your data

`vitest.config.mts` points `DATA_DIR` at a new temporary folder and clears `DATABASE_URL`, and
`tests/setup-data-dir.ts` gives every test file its own empty folder inside it. Tests never open your real `./data`
folder or your WhatsApp login, and they never send WhatsApp messages. Keep it that way: a new test must not read
`./data`, `.wwebjs_auth/` or `.env*` files, and must not need a linked phone.

## Pull request checklist

Before you open a pull request:

- [ ] `npm run typecheck` passes.
- [ ] `npm test` passes, and new behaviour has a test where it can.
- [ ] `npm run lint` shows no errors.
- [ ] `npm run build` works if you touched pages, components or config.
- [ ] You looked at any UI you changed in the browser, at desktop and phone width.
- [ ] New settings are added to `.env.example` and, if users need them, to the README.
- [ ] No secrets, `.env*` files, `data/` or `.wwebjs_auth/` in the diff.
- [ ] The PR says what changed, why, and how you tested it.

Keep each pull request to one change. Small PRs get reviewed faster.

## Code style

- TypeScript everywhere. Avoid `any`; if you truly need it, disable the lint rule on that line and say why.
- Follow the style of the file you are editing. ESLint (`eslint.config.mjs`) is the reference.
- Short, plain comments that explain why, not what.
- UI text is short and plain. The app is light mode only.
- Colours come from the tokens in `app/globals.css`: WhatsApp green for actions, Nova blue for focus and info,
  `.nova-hero` for page headers. Don't hard-code new colours in components.
- In tables, the first column is left-aligned and every other column is centred.
- Every password field has a show/hide toggle.
- New database tables go in `lib/db/schema.ts` and must work on both SQLite and Postgres.

## License

By contributing, you agree that your work is released under the [MIT License](LICENSE).
