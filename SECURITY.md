# Security

## Reporting a vulnerability

Please report security problems privately, not in a public issue.

Use GitHub's private reporting: open the repository's **Security** tab and choose **Report a vulnerability**. Include
what you found, how to reproduce it, and what an attacker could do with it.

We will confirm we got your report, keep you updated while we fix it, and credit you in the release notes if you want.
Please give us a reasonable time to release a fix before you talk about it publicly.

Only the latest version on the main branch gets security fixes.

## What is sensitive

Nova Relay keeps everything on the machine it runs on. These hold private data. Never commit them, share them or put
them in a public backup:

| What | Where | Why it matters |
| --- | --- | --- |
| Data folder | `DATA_DIR` (default `./data`) | The database with your contacts, chats, campaigns and settings, plus received media. |
| `secrets.json` | `DATA_DIR/secrets.json` | The generated app secret and REST API key. |
| WhatsApp login | `.wwebjs_auth/` (`WWEBJS_AUTH_DIR`) | Anyone with this folder can use your WhatsApp account. |
| Env files | `.env`, `.env.local` | May hold `APP_SECRET`, `MCP_API_KEY`, `WEBHOOK_INCOMING_SECRET` or `DATABASE_URL`. |

`.gitignore` already leaves all of these out of git. If one of them leaks, see "If something leaks" below.

## Keys and secrets

- **App secret** (`APP_SECRET`, or generated into `secrets.json`). Signs sign-in cookies and tokens, and is the key
  that encrypts saved AI provider keys. If you change it, everyone is signed out and the AI keys must be entered again.
- **REST API key** (`MCP_API_KEY`, or generated). Full access to `/v1` as the owner. Send it only in the `x-api-key`
  header and only over https. A generated key can be rotated on the API Settings page.
- **AI provider keys** are entered on the AI page, checked with the provider, then stored encrypted. They are never
  shown again in full.
- **Webhook secret** (`WEBHOOK_INCOMING_SECRET`). Required outside development for `POST /api/whatsapp/incoming`.

## MCP and OAuth

- `/mcp` accepts OAuth sign-in only. API keys do not work there.
- When an AI app connects, the owner signs in and ticks the tools it may use. Tools not ticked are hidden from it and
  refused.
- Access tokens last one hour. Tokens are bound to the address in `APP_PUBLIC_URL`, which must be https unless it is
  localhost.
- The owner can change an app's tools or revoke it on the MCP page at any time, and set daily limits for changes and
  deletes.
- `npm run mcp:stdio` runs as the owner with every tool and no sign-in. Use it only on a machine you trust.

## Running it safely

- The app listens on `127.0.0.1` unless you set `HOST`. Keep it that way and put https (a reverse proxy) in front
  before you expose it to the internet. Do not expose the port directly.
- Create the owner account as soon as the app is reachable: until it exists, the first visitor can create it.
- Behind a proxy, set `TRUST_PROXY=1` so rate limits see the real visitor.
- Set `CORS_ORIGINS` if only some websites should call `/v1` from a browser.
- Keep Node.js and the app up to date.
- Use `INSECURE_COOKIES=1` only if you have no other choice, and never on a public address.
- `DEV_LOGIN=1` is for local development only. It is ignored in production builds.

## If something leaks

- **REST API key**: rotate it on the API Settings page, or change `MCP_API_KEY` and restart.
- **App secret**: set a new `APP_SECRET` (or delete `app_secret` from `secrets.json`) and restart. Then enter the AI
  keys again.
- **AI provider key**: revoke it with the provider and add a new one on the AI page.
- **WhatsApp login** (`.wwebjs_auth/`): on your phone, open **Settings > Linked devices** and log out the device.
- **An MCP app you no longer trust**: revoke it on the MCP page.
