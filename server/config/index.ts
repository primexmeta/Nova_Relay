export { env } from "./src/env";
export { safeFetch, assertPublicUrl, fetchBytes, isPublicIp, UnsafeUrlError } from "./src/safeFetch";
export { mediaFromUrl } from "./src/safeMedia";
export { db, verifyDatabase } from "./src/database";
export {
    initializeWhatsAppClient,
    getWhatsAppClient,
    startWhatsAppClient,
    startWhatsAppSession,
    disconnectWhatsApp,
    getSessionStatus,
    addSSEClient,
    removeSSEClient,
    getCurrentQR,
    getIsClientReady,
    sendMessageWithRetry,
    isBrokenPageError,
    recoverWhatsAppSession,
} from "./src/whatsapp";
export { automatedSend, noteAutomatedText, noteAutomatedId, wasAutomatedSend } from "./src/automatedSends";
export { generateToken, verifyToken, resolveCaller, authenticateJWT, requireAuth, isOwnerApiKey, currentMcpApiKey, callerFromToken } from "./src/jwt";
export { SCOPES, ALL_SCOPES, isScope, parseScopes, hasScope, requireScope, isPublicKeyRoute, PUBLIC_KEY_ROUTES, sendError } from "./src/scopes";
export type { Scope, CallerKind, RequestCaller } from "./src/scopes";
export { rateLimit, apiLimit, aiLimit, callerKey, createCounter, refuseIfAuthBlocked, recordAuthFailure } from "./src/rateLimit";
export { okResult, errResult, isServiceError, sendResult, statusForError } from "./src/apiResult";
export type { ServiceResult, ServiceError } from "./src/apiResult";
export type { JWTPayload, Caller, AuthenticatedRequest } from "./src/jwt";
export { log, colors, addDebugStep, writeDebugReport } from "./src/logger";
export type { DebugTrace } from "./src/logger";
