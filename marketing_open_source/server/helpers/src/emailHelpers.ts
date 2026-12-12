import { sendEmail } from "../../config";
import { env } from "../../config";
import { log } from "../../config";
import { getEmailTemplate } from "./emailTemplates";
import type { MessageFailureData, AuthFailureData, AuthSuccessData, DisconnectionData } from "./emailTemplates";

/**
 * Send message failure alert via email
 * This is used as a fallback when WhatsApp log group notifications fail
 */
export const sendMessageFailureEmail = async (
    data: MessageFailureData
): Promise<boolean> => {
    try {
        const htmlContent = getEmailTemplate('message_failure', data);
        
        const result = await sendEmail({
            from: env.mailSender,
            to: env.mailReceiver,
            subject: `🚨 WhatsApp Message Delivery Failure - ${data.type.toUpperCase()}`,
            html: htmlContent,
        });

        if (result) {
            log.success(`Failure notification email sent successfully`);
            return true;
        } else {
            log.error(`Failed to send failure notification email`);
            return false;
        }
    } catch (error) {
        log.error(`Error sending failure email: ${error instanceof Error ? error.message : String(error)}`);
        return false;
    }
};

/**
 * Send authentication failure alert via email
 */
export const sendAuthFailureEmail = async (
    data: AuthFailureData
): Promise<boolean> => {
    try {
        const htmlContent = getEmailTemplate('auth_failure', data);
        
        const result = await sendEmail({
            from: env.mailSender,
            to: env.mailReceiver,
            subject: `🔒 WhatsApp Authentication Failed`,
            html: htmlContent,
        });

        if (result) {
            log.success(`Auth failure email sent successfully`);
            return true;
        } else {
            log.error(`Failed to send auth failure email`);
            return false;
        }
    } catch (error) {
        log.error(`Error sending auth failure email: ${error instanceof Error ? error.message : String(error)}`);
        return false;
    }
};

/**
 * Send authentication success notification via email
 */
export const sendAuthSuccessEmail = async (
    data: AuthSuccessData
): Promise<boolean> => {
    try {
        const htmlContent = getEmailTemplate('auth_success', data);
        
        const result = await sendEmail({
            from: env.mailSender,
            to: env.mailReceiver,
            subject: `✅ WhatsApp Connected Successfully - ${data.phoneNumber}`,
            html: htmlContent,
        });

        if (result) {
            log.success(`Auth success email sent successfully`);
            return true;
        } else {
            log.error(`Failed to send auth success email`);
            return false;
        }
    } catch (error) {
        log.error(`Error sending auth success email: ${error instanceof Error ? error.message : String(error)}`);
        return false;
    }
};

/**
 * Send disconnection alert via email
 */
export const sendDisconnectionEmail = async (
    data: DisconnectionData
): Promise<boolean> => {
    try {
        const htmlContent = getEmailTemplate('disconnection', data);
        
        const result = await sendEmail({
            from: env.mailSender,
            to: env.mailReceiver,
            subject: `⚠️ WhatsApp Disconnected - Action Required`,
            html: htmlContent,
        });

        if (result) {
            log.success(`Disconnection email sent successfully`);
            return true;
        } else {
            log.error(`Failed to send disconnection email`);
            return false;
        }
    } catch (error) {
        log.error(`Error sending disconnection email: ${error instanceof Error ? error.message : String(error)}`);
        return false;
    }
};
