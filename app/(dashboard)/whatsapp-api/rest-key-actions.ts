"use server"

import { requireOwner } from "@/lib/require-user"
import { mcpApiKeyInfo, rotateMcpApiKey } from "@/lib/secret"

// The REST API key (MCP_API_KEY): the owner key for /v1. MCP does not accept it; MCP signs in with OAuth.

export type RestKeyInfo = { key: string; source: "env" | "generated" }

/** The REST API key (owner only). */
export async function getRestApiKey(): Promise<RestKeyInfo> {
    await requireOwner()
    return mcpApiKeyInfo()
}

/** Replace the REST API key. Scripts using the old key stop working at once. */
export async function rotateRestApiKeyAction(): Promise<{ key?: string; error?: string }> {
    await requireOwner()
    return rotateMcpApiKey()
}
