// Mint a real OAuth access token for /mcp, the way the sign-in does it: register a client, store an authorization
// request, approve it as the owner would on the Allow page (ticking tools), then swap the code (PKCE) for tokens.
// MCP accepts nothing else, so every MCP test gets its credentials here.

const REDIRECT = "http://localhost:53682/callback";

/** Access token whose audience is `${issuer()}/mcp`, for a new app with `tools` ticked (default: every tool). */
export const mintMcpToken = async (tools?: readonly string[], clientName = "test client"): Promise<string> => {
    const { everyTool } = await import("../lib/mcp/catalogue");
    const { registerClient, getClient } = await import("../server/oauth/src/clients");
    const { createAuthorizationRequest, decideConsent } = await import("../server/oauth/src/requests");
    const { exchangeCode } = await import("../server/oauth/src/tokens");
    const { resourceUrl } = await import("../server/oauth/src/config");
    const { newSecret, pkceChallenge } = await import("../server/oauth/src/crypto");

    // a fresh name per call, so each token is its own app (same-name apps share one connection)
    const name = clientName === "test client" ? `test client ${newSecret().slice(0, 8)}` : clientName;
    const client = await registerClient({ client_name: name, redirect_uris: [REDIRECT], token_endpoint_auth_method: "none" });
    const verifier = newSecret();
    const requestId = await createAuthorizationRequest({
        client_id: client.client_id,
        redirect_uri: REDIRECT,
        state: null,
        code_challenge: pkceChallenge(verifier),
        resource: resourceUrl(),
    });
    const decided = await decideConsent(requestId, { approve: true, tools: tools ?? everyTool() });
    if ("error" in decided) throw new Error(decided.error);
    const code = new URL(decided.redirectTo).searchParams.get("code");
    if (!code) throw new Error("no authorization code");
    const tokens = await exchangeCode(await getClient(client.client_id), { code, code_verifier: verifier });
    return tokens.access_token;
};

/** Authorization header for an MCP client transport. */
export const bearer = (token: string): Record<string, string> => ({ authorization: `Bearer ${token}` });
