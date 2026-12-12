import twilio from "twilio";
import { env } from "./env";
import { log } from "./logger";

let twilioClient: ReturnType<typeof twilio> | null = null;

/**
 * Initialize and return the Twilio client.
 */
export const initializeTwilio = (): ReturnType<typeof twilio> => {
    if (twilioClient) return twilioClient;
    twilioClient = twilio(env.twilioAccountSid, env.twilioAuthToken);
    log.success("Twilio client initialized");
    return twilioClient;
};

/**
 * Get the initialized Twilio client instance.
 */
export const getTwilioClient = (): ReturnType<typeof twilio> | null => twilioClient;

/**
 * Send an SMS via Twilio.
 * @param to   Recipient phone number in E.164 format (+1234567890)
 * @param body Message text
 * @returns Result object with success flag, optional sid, and optional error
 */
export const sendSms = async (
    to: string,
    body: string
): Promise<{ success: boolean; sid?: string; error?: string }> => {
    const client = getTwilioClient();
    if (!client) return { success: false, error: "Twilio client not initialized" };

    try {
        const message = await client.messages.create({
            from: env.twilioPhoneNumber,
            to,
            body,
        });

        log.success(`SMS sent to ${to} — SID: ${message.sid}`);
        return { success: true, sid: message.sid };
    } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        log.error(`SMS send failed to ${to}: ${msg}`);
        return { success: false, error: msg };
    }
};
