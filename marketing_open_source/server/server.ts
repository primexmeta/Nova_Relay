import { verifySupabaseConnection, env, startWhatsAppSession, log, supabaseAdmin, getIsClientReady, getWhatsAppClient } from "./config";
import { startContactRefresh } from "./inbox";
import { initRandomScheduler } from "./helpers";
import { startAutomationTicker } from "./automations/ticker";

/**
 * Background services of the app: the Supabase check, the single WhatsApp session, the campaign scheduler and the
 * automation ticker. The root server.ts calls this once the HTTP server is listening.
 * Returns false when Supabase cannot be reached (the caller exits).
 */
export const startServices = async (): Promise<boolean> => {
    const supabaseHost = (() => {
        try {
            return new URL(env.supabaseUrl).host;
        } catch {
            log.warning("Unable to parse Supabase URL");
            return "unknown";
        }
    })();

    log.header("SERVER STARTUP");
    log.database(`Environment loaded - Supabase host: ${supabaseHost}`);

    const supabaseReady = await verifySupabaseConnection();
    if (!supabaseReady) {
        log.error("Supabase connectivity check failed; aborting startup");
        return false;
    }
    log.success("Supabase connectivity verified");

    // Row-level security lets the browser in only for the emails in app_config.owner_emails; keep it equal to OWNER_EMAILS.
    const ownerEmails = (process.env.OWNER_EMAILS ?? "")
        .split(",")
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean);
    if (ownerEmails.length === 0) log.warning("OWNER_EMAILS is empty: nobody can sign in to the dashboard");
    const { error: ownerError } = await supabaseAdmin
        .from("app_config")
        .update({ owner_emails: ownerEmails.join(",") })
        .eq("id", true);
    if (ownerError) log.error(`Could not save OWNER_EMAILS to app_config: ${ownerError.message}`);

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
