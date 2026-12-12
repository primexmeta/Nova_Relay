import { MessageMedia } from "whatsapp-web.js";
import {
    getOldestActiveCampaignWithContact,
    getStats,
    getWhatsappSettings,
    updateCampaignToCompleted,
    updateSendingLogStatus,
    updateGroupSendingLogStatus,
    getWhatsappLogs
} from "../../supabase";
import { getWhatsAppClient, log, mediaFromUrl, sendMessageWithRetry } from "../../config";
import { replaceTemplateVariables, formatPhoneNumber } from "./templateUtils";
import { updateDelayRange } from "./schedulerState";
import { sendMessageFailureEmail } from "./emailHelpers";

/**
 * Main task function - sends WhatsApp messages for active campaigns
 */
export const task = async (): Promise<void> => {
    const limit_exceeded = await getStats();
    if (limit_exceeded) {
        log.warning("Message limit exceeded. Pausing message sending.");
        const settings = await getWhatsappSettings();
        if (settings) {
            log.scheduler(`Taking a break: ${settings.break_min_minutes}-${settings.break_max_minutes} minutes`);
            updateDelayRange(settings.break_min_minutes, settings.break_max_minutes);
        }
        return;
    }

    const oldestCampaign = await getOldestActiveCampaignWithContact();

    if (!oldestCampaign.campaign) {
        log.debug("No active campaign found");
        return;
    }

    if (!oldestCampaign.sendingLog && !oldestCampaign.groupSendingLog) {
        log.campaign(`No pending contacts/groups for campaign ${oldestCampaign.campaign.id}`);
        const updateResult = await updateCampaignToCompleted(oldestCampaign.campaign.id);
        if (updateResult.success) {
            log.success(`Campaign ${oldestCampaign.campaign.id} marked as completed`);
            await task(); // Recursively call to process next campaign
        } else {
            log.error(`Failed to update campaign ${oldestCampaign.campaign.id}: ${updateResult.error}`);
        }
        return;
    }

    const whatsappClient = getWhatsAppClient();
    if (!whatsappClient) {
        log.error("WhatsApp client is not initialized");
        return;
    }

    if (!oldestCampaign.template) {
        log.error("Template details are missing");
        return;
    }

    const { campaign, template } = oldestCampaign;

    // Check if this is a group campaign or contact campaign
    const isGroupCampaign = oldestCampaign.audience?.is_group === true;

    if (isGroupCampaign) {
        // Handle group message sending
        if (!oldestCampaign.group) {
            log.error("Group details are missing");
            return;
        }

        if (!oldestCampaign.groupSendingLog) {
            log.error("Group sending log is missing");
            return;
        }

        const { group, groupSendingLog } = oldestCampaign;

        try {
            // Prepare message body (no variable replacement for groups)
            let messageBody = template.message_body || "";

            log.message(`Sending to group ${group.group_name} (${group.group_id})`);

            // Send message with or without media to group
            let sentMessage;
            if (template.media_url) {
                const media = await mediaFromUrl(template.media_url);
                sentMessage = await sendMessageWithRetry(whatsappClient, group.group_id, media, {
                    caption: messageBody || undefined,
                    sendSeen: false
                });
            } else {
                sentMessage = await sendMessageWithRetry(whatsappClient, group.group_id, messageBody, {
                    sendSeen: false
                });
            }

            log.success(`Message sent to group ${group.group_name}`);

            // Update group sending log status to "sent"
            const updateResult = await updateGroupSendingLogStatus(groupSendingLog.id, "sent");

            if (updateResult.success) {
                log.database(`Group sending log ${groupSendingLog.id} marked as sent`);
            } else {
                log.error(`Failed to update group sending log: ${updateResult.error}`);
            }

            // Update scheduling with campaign delay settings
            updateDelayRange(campaign.delay_min_minutes, campaign.delay_max_minutes);

        } catch (error) {
            log.error(`Error sending message to group: ${error instanceof Error ? error.message : String(error)}`);
            
            // Update group sending log status to "failed"
            const updateResult = await updateGroupSendingLogStatus(groupSendingLog.id, "failed");
            
            if (updateResult.success) {
                log.database(`Group sending log ${groupSendingLog.id} marked as failed`);
            } else {
                log.error(`Failed to update group sending log status: ${updateResult.error}`);
            }

            // Send failure notification to campaign_logs groups
            let notificationSent = false;
            const logs = await getWhatsappLogs();
            if (logs?.campaign_logs) {
                const logGroupIds = logs.campaign_logs.split(',').map(id => id.trim()).filter(id => id);
                for (const logGroupId of logGroupIds) {
                    try {
                        await sendMessageWithRetry(
                            whatsappClient,
                            logGroupId,
                            `❌ Failed to send message to group: ${group.group_name}\nError: ${error instanceof Error ? error.message : String(error)}`,
                            { sendSeen: false }
                        );
                        notificationSent = true;
                    } catch (notifyError) {
                        log.error(`Failed to send notification to ${logGroupId}`);
                    }
                }
            }

            // If WhatsApp notification failed, send email as fallback
            if (!notificationSent) {
                await sendMessageFailureEmail({
                    type: 'group',
                    recipient: group.group_name || group.group_id,
                    error: error instanceof Error ? error.message : String(error),
                    timestamp: new Date().toLocaleString(),
                    campaignId: campaign.id
                });
            }
        }
    } else {
        // Handle contact message sending (original logic)
        if (!oldestCampaign.contact) {
            log.error("Contact details are missing");
            return;
        }

        if (!oldestCampaign.sendingLog) {
            log.error("Sending log is missing");
            return;
        }

        const { contact, sendingLog } = oldestCampaign;

        try {
            // Prepare message body
            let messageBody = template.message_body || "";
            messageBody = replaceTemplateVariables(messageBody, contact);

            // Format phone number for WhatsApp
            const phoneNumber = formatPhoneNumber(contact.phone_number);

            log.message(`Sending to ${contact.name} (${contact.phone_number})`);

            // Send message with or without media
            let sentMessage;
            if (template.media_url) {
                const media = await mediaFromUrl(template.media_url);
                sentMessage = await sendMessageWithRetry(whatsappClient, phoneNumber, media, {
                    caption: messageBody || undefined,
                    sendSeen: false
                });
            } else {
                sentMessage = await sendMessageWithRetry(whatsappClient, phoneNumber, messageBody, {
                    sendSeen: false
                });
            }

            log.success(`Message sent to ${contact.name}`);

            // Update sending log status to "sent"
            const updateResult = await updateSendingLogStatus(sendingLog.id, "sent");

            if (updateResult.success) {
                log.database(`Sending log ${sendingLog.id} marked as sent`);
            } else {
                log.error(`Failed to update sending log: ${updateResult.error}`);
            }

            // Update scheduling with campaign delay settings
            updateDelayRange(campaign.delay_min_minutes, campaign.delay_max_minutes);

        } catch (error) {
            log.error(`Error sending message: ${error instanceof Error ? error.message : String(error)}`);
            
            // Update sending log status to "failed"
            const updateResult = await updateSendingLogStatus(sendingLog.id, "failed");
            
            if (updateResult.success) {
                log.database(`Sending log ${sendingLog.id} marked as failed`);
            } else {
                log.error(`Failed to update sending log status: ${updateResult.error}`);
            }

            // Send failure notification to campaign_logs groups
            let notificationSent = false;
            const logs = await getWhatsappLogs();
            if (logs?.campaign_logs) {
                const logGroupIds = logs.campaign_logs.split(',').map(id => id.trim()).filter(id => id);
                for (const logGroupId of logGroupIds) {
                    try {
                        await sendMessageWithRetry(
                            whatsappClient,
                            logGroupId,
                            `❌ Failed to send message to: ${contact.name} (${contact.phone_number})\nError: ${error instanceof Error ? error.message : String(error)}`,
                            { sendSeen: false }
                        );
                        notificationSent = true;
                    } catch (notifyError) {
                        log.error(`Failed to send notification to ${logGroupId}`);
                    }
                }
            }

            // If WhatsApp notification failed, send email as fallback
            if (!notificationSent) {
                await sendMessageFailureEmail({
                    type: 'contact',
                    recipient: `${contact.name} (${contact.phone_number})`,
                    error: error instanceof Error ? error.message : String(error),
                    timestamp: new Date().toLocaleString(),
                    campaignId: campaign.id
                });
            }
        }
    }
};
