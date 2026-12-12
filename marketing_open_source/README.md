# Marketing AI

Self-hosted WhatsApp marketing and automation: link a number by QR code, then run audiences, campaigns, a live inbox,
AI and rule-based automations, a public REST API and MCP servers from one dashboard.

Full setup instructions are coming soon.

## Quick start

Needs Node 20.9+ and a Supabase project.

```bash
npm install
cp .env.example .env.local   # fill in Supabase keys, APP_SECRET and OWNER_EMAILS
npx supabase link --project-ref <your-project-ref>
npm run db:push              # applies supabase/migrations
npm run dev                  # http://localhost:3000
```

Open http://localhost:3000. On first run the login page asks one of the `OWNER_EMAILS` addresses to set a password; after that it is a normal email + password sign-in.

One Node process (`server.ts`) serves everything on `PORT`: the dashboard (Next.js), the REST API under `/v1`, the MCP
servers under `/mcp` and `/health`. The WhatsApp session, the campaign scheduler and the automations run in the same process.

| Script | What it does |
| --- | --- |
| `npm run dev` | Development server with reload |
| `npm run build` / `npm start` | Production build and server |
| `npm run typecheck` / `npm test` | Type-check and unit/e2e tests |
| `npm run --silent mcp:stdio -- <server>` | stdio bridge for MCP clients without HTTP support |
| `npm run db:push` / `npm run db:test` | Apply migrations / check the schema rules (needs `psql` and `DATABASE_URL`) |

## License

MIT
