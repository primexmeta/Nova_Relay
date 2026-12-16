import { MessageMedia } from "whatsapp-web.js";
import {
    getInboxMessagesBeforeOneMinute,
    updateInboxMessageStatus,
    getInboxStats,
    getCooldownAndBreakSettings,
    getWhatsappLogs
} from "../../data";
import { getIsClientReady, getWhatsAppClient, log, mediaFromUrl, sendMessageWithRetry } from "../../config";
import { formatPhoneNumber } from "./templateUtils";

// Messages already scheduled or being sent. The ticker runs every minute and a send can take longer (media download,
// retries after a page reload); without this a row still marked "pending" would be picked again and sent twice.
// The app is one process, so this set is the claim.
const inFlight = new Set<string>();

// The timestamp until which task2 should be paused
const current = { until: null as Date | null };
const pause = () => current;

/**
 * Task 2 - Processes inbox messages based on execution_time
 * Sends messages immediately if execution_time is in the past, or schedules them with setTimeout
 */
export const task2 = async (): Promise<void> => {
    // Check if we're still in break period
    const pausedUntil = pause().until;
    if (pausedUntil && new Date() < pausedUntil) {
        const remainingMinutes = Math.ceil((pausedUntil.getTime() - Date.now()) / 60000);
        log.debug(`Task2 still paused for ${remainingMinutes} more minute(s)`);
        return;
    }

    // Reset pause state if break period has ended
    if (pausedUntil) {
        log.info("Task2 break period ended, resuming operations");
        pause().until = null;
    }

    // Check if limit is exceeded
    const limit_exceeded = await getInboxStats();
    if (limit_exceeded) {
        log.warning("Inbox message limit exceeded. Task2 entering break period.");
        const settings = await getCooldownAndBreakSettings();
        if (settings) {
            // Calculate random break time
            const breakMinMs = settings.break_min_minutes * 60 * 1000;
            const breakMaxMs = settings.break_max_minutes * 60 * 1000;
            const breakTimeMs = Math.floor(Math.random() * (breakMaxMs - breakMinMs + 1)) + breakMinMs;

            // Set pause timestamp
            const until = new Date(Date.now() + breakTimeMs);
            pause().until = until;
            const breakMinutes = Math.round(breakTimeMs / 60000);

            log.scheduler(`Task2 paused until ${until.toLocaleTimeString()} (${breakMinutes} minutes)`);
        }
        return;
    }

    // Get messages that are ready to be sent (within 55 seconds window)
    const messages = await getInboxMessagesBeforeOneMinute();

    if (!messages || messages.length === 0) {
        log.debug("No inbox messages ready for execution");
        return;
    }

    log.info(`Found ${messages.length} message(s) to process`);

    // wait until the number is linked and ready, so queued messages are not failed while WhatsApp starts
    const whatsappClient = getIsClientReady() ? getWhatsAppClient() : null;
    if (!whatsappClient) {
        log.debug("WhatsApp is not ready; queued messages wait");
        return;
    }

    // Function to send a single message
    const sendMessage = async (message: (typeof messages)[number]) => {
        try {
            await sendMessageNow(message);
        } finally {
            inFlight.delete(String(message.id));
        }
    };

    const sendMessageNow = async (message: (typeof messages)[number]) => {
        try {
            // Format phone number
            const phoneNumber = formatPhoneNumber(message.to_number);

            log.message(`Sending inbox message to ${message.to_number}`);

            // Send message with or without media
            let sentMessage;
            if (message.media_url) {
                let media: InstanceType<typeof MessageMedia>;
                if (message.media_url.startsWith("data:")) {
                    // Base64 data URL — parse it directly
                    const matches = message.media_url.match(/^data:([^;]+);base64,(.+)$/);
                    if (!matches) {
                        log.warning(`Message ${message.id} has invalid data URL media`);
                        await updateInboxMessageStatus(message.id, "failed");
                        return;
                    }
                    media = new MessageMedia(matches[1], matches[2]);
                } else {
                    media = await mediaFromUrl(message.media_url);
                }
                sentMessage = await sendMessageWithRetry(whatsappClient, phoneNumber, media, {
                    caption: message.message_body || undefined,
                    sendSeen: false
                });
            } else if (message.message_body) {
                sentMessage = await sendMessageWithRetry(whatsappClient, phoneNumber, message.message_body, {
                    sendSeen: false
                });
            } else {
                log.warning(`Message ${message.id} has no content to send`);
                await updateInboxMessageStatus(message.id, "failed");
                return;
            }

            log.success(`Inbox message sent to ${message.to_number}`);

            // Update inbox message status to "sent"
            const updateResult = await updateInboxMessageStatus(message.id, "sent");

            if (updateResult) {
                log.database(`Inbox message ${message.id} marked as sent`);
            } else {
                log.error(`Failed to update inbox message ${message.id} status`);
            }

        } catch (error) {
            log.error(`Error sending inbox message ${message.id}: ${error instanceof Error ? error.message : String(error)}`);

            // Update inbox message status to "failed"
            const updateResult = await updateInboxMessageStatus(message.id, "failed");

            if (updateResult) {
                log.database(`Inbox message ${message.id} marked as failed`);
            } else {
                log.error(`Failed to update inbox message ${message.id} status to failed`);
            }

            // Send failure notification to api_logs groups
            const logs = await getWhatsappLogs();
            if (logs?.api_logs) {
                const logGroupIds = logs.api_logs.split(',').map(id => id.trim()).filter(id => id);
                for (const logGroupId of logGroupIds) {
                    try {
                        await sendMessageWithRetry(
                            whatsappClient,
                            logGroupId,
                            `❌ Failed to send API message to: ${message.to_number}\nError: ${error instanceof Error ? error.message : String(error)}`,
                            { sendSeen: false }
                        );
                    } catch {
                        log.error(`Failed to send notification to ${logGroupId}`);
                    }
                }
            }

        }
    };

    // Process each message once: skip rows an earlier tick already scheduled
    messages.filter((message) => !inFlight.has(String(message.id))).map((message) => {
        inFlight.add(String(message.id));
        const executionTime = new Date(message.execution_time || message.created_at);
        const now = new Date();
        const delayMs = executionTime.getTime() - now.getTime();

        if (delayMs <= 0) {
            // Execute immediately if time has passed
            log.info(`Executing message ${message.id} immediately`);
            sendMessage(message);
        } else {
            // Schedule with setTimeout
            log.info(`Scheduling message ${message.id} for execution in ${Math.round(delayMs / 1000)} seconds`);
            setTimeout(() => {
                sendMessage(message);
            }, delayMs);
        }
    });
};
