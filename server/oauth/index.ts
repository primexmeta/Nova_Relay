// MCP OAuth (proposal section 5). Server side entry; the Next consent page and the dashboard import
// ./src/requests and ./src/connections directly (they need only the database).

export { createOAuthRouter, protectedResourceMetadata, authorizationServerMetadata } from "./src/router";
export { verifyAccessToken, type VerifiedAccess } from "./src/tokens";
export { issuer, oauthStatus, resourceMetadataUrl, resourceUrl, isMcpResource } from "./src/config";
export { cleanupOAuth, startOAuthCleanup } from "./src/cleanup";
export { setClientMetadataFetcher } from "./src/clients";
export { listConnections, getConnection, findConnection, saveConnectionTools, revokeConnection, revokeGrant, type McpConnection } from "./src/connections";
export { loadConsentRequest, decideConsent } from "./src/requests";
