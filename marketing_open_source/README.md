# Marketing AI

Self-hosted WhatsApp marketing and automation: link a number by QR code, then run audiences, campaigns, a live inbox,
AI and rule-based automations, a public REST API and MCP servers from one dashboard.

## Quick start

Needs Node 20.9+ and Chrome (or Chromium). No database to set up and no keys to fill in.

```bash
npm install
npm run dev                  # http://localhost:3000
```

Open http://localhost:3000. The first visit asks you to create the owner account (email and password); only that account
can sign in. Then open **Connect** and scan the QR code with WhatsApp on your phone.

Everything the app keeps is in `./data` (change it with `DATA_DIR`): the SQLite database, uploaded and received files, and
generated secrets. Back up that folder to back up the app. To use Postgres instead, set `DATABASE_URL=postgres://...`;
the tables are created on first start. See `.env.example` for every optional setting.

AI features (replies, summaries, lead capture, tags, translation, moderation, the flow builder) are switched on from the
**AI** page, not the env file. Add one or more connections (Anthropic, OpenAI, Google Gemini, OpenRouter, Groq, Mistral,
DeepSeek, xAI, a local Ollama, or any OpenAI-compatible server), pick a main and a fast model, and optionally give a single
feature its own model. Keys are checked with the provider, then stored encrypted in the database with the app's secret.

One Node process (`server.ts`) serves everything on `PORT`: the dashboard (Next.js), the REST API under `/v1`, the MCP
servers under `/mcp` and `/health`. The WhatsApp session, the campaign scheduler and the automations run in the same process.

| Script | What it does |
| --- | --- |
| `npm run dev` | Development server with reload |
| `npm run build` / `npm start` | Production build and server |
| `npm run typecheck` / `npm test` | Type-check and unit/e2e tests |
| `npm run --silent mcp:stdio -- <server>` | stdio bridge for MCP clients without HTTP support |

## License

MIT
