export { env } from "./src/env";
export { safeFetch, assertPublicUrl, fetchBytes, isPublicIp, UnsafeUrlError } from "./src/safeFetch";
export { mediaFromUrl } from "./src/safeMedia";
export { supabase, supabaseAdmin, verifySupabaseConnection } from "./src/supabase";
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
export { generateToken, verifyToken, resolveCaller, authenticateJWT, authenticateJWTOrQuery } from "./src/jwt";
export type { JWTPayload, Caller, AuthenticatedRequest } from "./src/jwt";
export { log, colors, addDebugStep, writeDebugReport } from "./src/logger";
export type { DebugTrace } from "./src/logger";
