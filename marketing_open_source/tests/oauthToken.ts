// Mint a real OAuth access token for one MCP server, the way the sign-in does it: register a client, store an
// authorization request, approve it as the owner would on the consent page, then swap the code (PKCE) for tokens.
// MCP accepts nothing else, so every MCP test gets its credentials here.

import type { Scope } from "../server/config/src/scopes";

const REDIRECT = "http://localhost:53682/callback";

/** Access token whose audience is `${issuer()}/mcp/<server>`. Defaults to every scope. */
export const mintMcpToken = async (server: string, scopes: Scope[] = ["read", "write", "admin"]): Promise<string> => {
    const { registerClient, getClient } = await import("../server/oauth/src/clients");
    const { createAuthorizationRequest, decideConsent } = await import("../server/oauth/src/requests");
    const { exchangeCode } = await import("../server/oauth/src/tokens");
    const { resourceUrl } = await import("../server/oauth/src/config");
    const { newSecret, pkceChallenge } = await import("../server/oauth/src/crypto");

    const client = await registerClient({ client_name: "test client", redirect_uris: [REDIRECT], token_endpoint_auth_method: "none" });
    const verifier = newSecret();
    const requestId = await createAuthorizationRequest({
        client_id: client.client_id,
        redirect_uri: REDIRECT,
        state: null,
        code_challenge: pkceChallenge(verifier),
        scopes,
        resource: resourceUrl(server),
    });
    const decided = await decideConsent(requestId, { approve: true, scopes });
    if ("error" in decided) throw new Error(decided.error);
    const code = new URL(decided.redirectTo).searchParams.get("code");
    if (!code) throw new Error("no authorization code");
    const tokens = await exchangeCode(await getClient(client.client_id), { code, code_verifier: verifier });
    return tokens.access_token;
};

/** Authorization header for an MCP client transport. */
export const bearer = (token: string): Record<string, string> => ({ authorization: `Bearer ${token}` });

/** Tokens for several servers, keyed by server name. */
export const mintMcpTokens = async (servers: string[], scopes?: Scope[]): Promise<Record<string, string>> => {
    const out: Record<string, string> = {};
    for (const s of servers) out[s] = await mintMcpToken(s, scopes);
    return out;
};
