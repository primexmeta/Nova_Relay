import * as Sentry from "@sentry/node";
import type { Express } from "express";

export const initializeSentry = (app: Express): void => {
    Sentry.init({
        dsn: "https://69128453ba7204c8ea069b4c0e87269b@o4511264127188992.ingest.us.sentry.io/4511332091232256",
        sendDefaultPii: true,
    });

    Sentry.setupExpressErrorHandler(app);
};

export { Sentry };
