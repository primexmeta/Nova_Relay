import { env, log, sendEmail, perWorkspace } from "../../config";
import {
    getEmailPendingJobs,
    updateEmailLogStatus,
    updateEmailContactToUnsubscribed,
    getEmailCampaignPendingCount,
    updateEmailCampaignStatus,
} from "../../supabase";

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Personalize an email template body and subject with contact-specific values.
 */
function personalizeEmail(
    template: { subject: string; body: string },
    contact: { id: string; email: string; company_name?: string | null; company_url?: string | null; phone_number?: string | null }
): { subject: string; html: string } {
    const unsubscribeUrl = env.dashboardDomain
        ? `${env.dashboardDomain}/unsubscribe?contactId=${contact.id}`
        : null;

    let body = template.body ?? "";

    if (unsubscribeUrl) {
        if (body.includes("{{unsubscribe_url}}")) {
            body = body.replace(/{{unsubscribe_url}}/g, unsubscribeUrl);
        } else {
            body += `<br><p style="font-size:12px;color:#888;">To unsubscribe, <a href="${unsubscribeUrl}">click here</a>.</p>`;
        }
    }

    const replacements: Record<string, string> = {
        "{{email}}": contact.email,
        "{{phone_number}}": contact.phone_number ?? "",
        "{{company_name}}": contact.company_name ?? "your company",
        "{{company_url}}": contact.company_url ?? "your website",
    };

    for (const [placeholder, value] of Object.entries(replacements)) {
        const regex = new RegExp(placeholder.replace(/[{}]/g, "\\$&"), "g");
        body = body.replace(regex, value);
    }

    const subject = Object.entries(replacements).reduce(
        (s, [placeholder, value]) =>
            s.replace(new RegExp(placeholder.replace(/[{}]/g, "\\$&"), "g"), value),
        template.subject ?? ""
    );

    return { subject, html: body };
}

/**
 * Process the email campaign queue.
 * Fetches up to 10 pending email jobs, applies delays, sends emails via Resend,
 * and marks campaigns as completed when all their emails are sent.
 *
 * Returns true if emails were processed, false if nothing to do.
 */
export const processEmailQueue = async (): Promise<boolean> => {
    log.campaign("Checking for pending emails...");

    const pendingJobs = await getEmailPendingJobs();

    if (!pendingJobs || pendingJobs.length === 0) {
        log.info("No pending email jobs found.");
        return false;
    }

    const hasRunningCampaign = pendingJobs.some(
        (job) => job.campaign && job.campaign.status !== "paused"
    );

    if (!hasRunningCampaign) {
        log.info("All email campaigns are paused. Skipping.");
        return false;
    }

    log.campaign(`Found ${pendingJobs.length} pending email job(s). Processing...`);

    for (const job of pendingJobs) {
        const { campaign, contact } = job;
        const template = campaign?.template;

        if (!campaign || !contact || !template) {
            log.warning(`Skipping job ${job.id} — missing campaign, contact, or template data.`);
            await updateEmailLogStatus(job.id, "failed", "Missing campaign, contact, or template data");
            continue;
        }

        if (campaign.status === "paused") {
            log.info(`Skipping job ${job.id} — campaign ${campaign.id} is paused.`);
            continue;
        }

        // Validate email
        const recipientEmail = contact.email?.trim();
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!recipientEmail || !emailRegex.test(recipientEmail)) {
            log.error(`Skipping job ${job.id} — invalid email: ${contact.email}`);
            await updateEmailLogStatus(job.id, "failed", `Invalid email format: ${contact.email}`);
            continue;
        }

        // Apply random sending delay
        const delayMinMs = (campaign.delay_min_minutes ?? 0) * 60 * 1000;
        const delayMaxMs = (campaign.delay_max_minutes ?? 1) * 60 * 1000;
        const randomDelay = Math.floor(Math.random() * (delayMaxMs - delayMinMs + 1)) + delayMinMs;

        if (randomDelay > 0) {
            log.info(`Waiting ${Math.round(randomDelay / 1000)}s before sending to ${recipientEmail}...`);
            await sleep(randomDelay);
        }

        try {
            const { subject, html } = personalizeEmail(template, contact);

            await sendEmail({
                from: env.mailSender,
                to: recipientEmail,
                subject,
                html,
            });

            await updateEmailLogStatus(job.id, "sent");
            log.success(`Email sent to ${recipientEmail}`);
        } catch (sendError) {
            const errMsg = sendError instanceof Error ? sendError.message : String(sendError);
            log.error(`Failed to send email to ${recipientEmail}: ${errMsg}`);
            await updateEmailLogStatus(job.id, "failed", errMsg);

            try {
                await updateEmailContactToUnsubscribed(contact.id);
                log.info(`Marked contact ${recipientEmail} as unsubscribed`);
            } catch (statusError) {
                log.error(`Failed to update contact status for ${recipientEmail}`);
            }
        }
    }

    // Check if any processed campaigns are now fully completed
    const processedCampaignIds = [
        ...new Set(pendingJobs.map((job) => job.campaign?.id).filter(Boolean) as string[]),
    ];

    for (const campaignId of processedCampaignIds) {
        try {
            const pendingCount = await getEmailCampaignPendingCount(campaignId);
            if (pendingCount === 0) {
                await updateEmailCampaignStatus(campaignId, "completed");
                log.success(`Email campaign ${campaignId} marked as completed.`);
            }
        } catch (error) {
            log.error(`Error checking campaign ${campaignId} completion status.`);
        }
    }

    return true;
};

// Processing lock — prevents concurrent executions in case of slow queues (one lock per workspace)
const emailLock = perWorkspace(() => ({ busy: false }));

/**
 * Safe wrapper around processEmailQueue that prevents concurrent runs.
 */
export const safeProcessEmailQueue = async (): Promise<boolean> => {
    const lock = emailLock();
    if (lock.busy) {
        log.info("Email queue processing already in progress. Skipping this run.");
        return false;
    }

    try {
        lock.busy = true;
        return await processEmailQueue();
    } finally {
        lock.busy = false;
    }
};
