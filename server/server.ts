import { verifyDatabase, startWhatsAppSession, log, getIsClientReady, getWhatsAppClient } from "./config";
import { dataDir } from "../lib/db/paths";
import { startContactRefresh } from "./inbox";
import { clearThumbnailBodies } from "./inbox/store";
import { initRandomScheduler } from "./helpers";
import { startAutomationTicker } from "./automations/ticker";

/**
 * Background services of the app: the database check, the single WhatsApp session, the campaign scheduler and the
 * automation ticker. The root server.ts calls this once the HTTP server is listening.
 * Returns false when the database cannot be opened (the caller exits).
 */
export const startServices = async (): Promise<boolean> => {
    log.header("SERVER STARTUP");
    const url = process.env.DATABASE_URL?.trim();
    log.database(url && /^postgres/.test(url) ? `Database: Postgres (${new URL(url).host})` : `Database: SQLite in ${dataDir()}`);

    const dbReady = await verifyDatabase();
    if (!dbReady) {
        log.error("The database could not be opened; aborting startup");
        return false;
    }
    log.success("Database ready");
    await clearThumbnailBodies().catch(() => undefined);

    // Initialize the WhatsApp session (one headless Chrome)
    log.whatsapp("Initializing WhatsApp session...");
    try {
        await startWhatsAppSession();
    } catch (error) {
        const errMsg = error instanceof Error
            ? (error.message || error.stack || String(error))
            : String(error);
        log.error(`WhatsApp client initialization failed: ${errMsg}`);
        if (error instanceof Error && error.stack) {
            log.error(error.stack);
        }
        log.warning("Server will continue running without WhatsApp client");
    }

    initRandomScheduler();
    log.scheduler("WhatsApp scheduler started");
    startAutomationTicker();
    // inbox: keep contact names and profile photos in step with WhatsApp
    startContactRefresh(() => (getIsClientReady() ? getWhatsAppClient() : null));
    log.success("Server startup complete!");
    log.header("");
    return true;
};
