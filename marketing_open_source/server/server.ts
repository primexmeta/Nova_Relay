import type { Server } from "http";

import app from "./app";
import { verifySupabaseConnection, env, startAllWhatsAppSessions, log, initializeResend, initializeTwilio } from "./config";
import { initRandomScheduler, initEmailCampaignScheduler, initSmsCampaignScheduler } from "./helpers";
import { startAutomationTicker } from "./automations/ticker";

const port = Number(Bun.env.PORT ?? 3000);

let server: Server | undefined;

const startServer = async () => {
    const supabaseHost = (() => {
        try {
            return new URL(env.supabaseUrl).host;
        } catch (error) {
            log.warning("Unable to parse Supabase URL");
            return "unknown";
        }
    })();
    
    log.header("SERVER STARTUP");
    log.database(`Environment loaded - Supabase host: ${supabaseHost}`);

    // Initialize Resend client
    log.info("Initializing Resend email client...");
    try {
        initializeResend();
    } catch (error) {
        log.warning("Resend initialization failed - email notifications will not work");
    }

    // Initialize Twilio client
    log.info("Initializing Twilio SMS client...");
    try {
        initializeTwilio();
    } catch (error) {
        log.warning("Twilio initialization failed - SMS will not work");
    }

    const supabaseReady = await verifySupabaseConnection();
    if (!supabaseReady) {
        log.error("Supabase connectivity check failed; aborting startup");
        process.exit(1);
    }
    log.success("Supabase connectivity verified");

    // Initialize every workspace's WhatsApp session (one browser each)
    log.whatsapp("Initializing WhatsApp sessions...");
    try {
        await startAllWhatsAppSessions();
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

    server = app.listen(port, () => {
        log.api(`Express server running on http://localhost:${port}`);
    });

    initRandomScheduler();
    log.scheduler("WhatsApp scheduler started");
    initEmailCampaignScheduler();
    log.scheduler("Email campaign scheduler started");
    initSmsCampaignScheduler();
    log.scheduler("SMS campaign scheduler started");
    startAutomationTicker();
    log.success("Server startup complete!");
    log.header("");
};

startServer().catch((error) => {
    log.error(`Server startup failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
});

// Prevent crashes from unhandled errors
process.on("uncaughtException", (error) => {
    log.error(`Uncaught Exception: ${error.message}`);
    log.warning("Server continues running despite the error");
});

process.on("unhandledRejection", (reason, promise) => {
    log.error(`Unhandled Rejection: ${reason}`);
    log.warning("Server continues running despite the error");
});

process.on("SIGINT", () => {
    if (!server) {
        process.exit(0);
        return;
    }
    server.close(() => {
        log.info("Express server closed");
        process.exit(0);
    });
});
