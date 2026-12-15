#!/usr/bin/env -S npx tsx
/**
 * Local stdio MCP server.
 * -----------------------
 * Builds one of the MCP servers inside this process and serves it over stdio, for clients that start a local
 * command (Claude Desktop, Cursor, Claude Code with `command`/`args`). It reads the same database as the app
 * (DATA_DIR or DATABASE_URL from .env), so it must run on the machine that hosts the app.
 *
 * No key and no HTTP: whoever can start this process can already read the app's data folder, so it runs as the
 * owner with every scope. Remote clients use the HTTP endpoint /mcp/<server> and sign in with OAuth instead.
 *
 * WhatsApp tools that need the live WhatsApp session (it lives in the app process) answer "not ready" here.
 * Database tools work, and queued sends (wa_send_text, wa_send_media) are picked up by the running app's outbox.
 *
 * Usage:
 *   npm run --silent mcp:stdio -- <server>   # whatsapp | analytics | crm | automation | all
 *
 * stdout is the MCP channel, so every log line is sent to stderr.
 */
import dotenv from "dotenv";

// keep stdout clean for JSON-RPC: app logs go to stderr
console.log = console.error;
console.info = console.error;
console.debug = console.error;

dotenv.config({ path: ".env.local", quiet: true });
dotenv.config({ path: ".env", quiet: true });

const main = async (): Promise<void> => {
    const { ensureSecrets } = await import("../../lib/secret");
    ensureSecrets();
    const { StdioServerTransport } = await import("@modelcontextprotocol/sdk/server/stdio.js");
    const { MCP_SERVERS, getMcpServerDef } = await import("./src/registry");

    const name = process.argv[2] ?? "all";
    const def = getMcpServerDef(name);
    if (!def) {
        console.error(`[mcp-stdio] unknown server "${name}". Use one of: ${MCP_SERVERS.map((s) => s.name).join(", ")}`);
        process.exit(1);
    }

    // no live WhatsApp client in this process
    const server = def.build({ getClient: () => null });
    await server.connect(new StdioServerTransport());
    console.error(`[mcp-stdio] "${name}" ready on stdio`);

    const shutdown = async () => {
        await server.close().catch(() => undefined);
        process.exit(0);
    };
    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
};

main().catch((error) => {
    console.error(`[mcp-stdio] fatal: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
});
