import { CronJob } from "cron";
import { task } from "./task";
import * as schedulerState from "./schedulerState";
import { log, runInWorkspace } from "../../config";
import { forEachWorkspace } from "../../supabase";
import { task2 } from "./task2";
import { safeProcessEmailQueue } from "./emailCampaignProcessor";
import { smsTask } from "./smsTask";

/**
 * Execute task2 (inbox messages processing)
 */
const executeTask2 = async (): Promise<void> => {
    try {
        await task2();
    } catch (error) {
        log.error(`Task2 execution error: ${error instanceof Error ? error.message : String(error)}`);
    }
};

/**
 * Execute the task and schedule next execution
 */
const executeTask = async (): Promise<void> => {
    try {
        log.scheduler("Executing scheduled task...");
        await task();
    } catch (error) {
        log.error("Task execution failed");
    } finally {
        // Always schedule next execution
        const { min, max } = schedulerState.getDelayRange();
        const delay = schedulerState.getRandomDelay(min, max);
        const nextTime = new Date(Date.now() + delay);
        schedulerState.setNextExecutionTime(nextTime);
        schedulerState.setWaitingForExactTime(false);
        log.scheduler(`Next task in ${(delay / 60000).toFixed(2)} min at ${nextTime.toISOString()}`);
    }
};

/** One minute of scheduling for ONE workspace. */
const tickWorkspace = async (workspaceId: string): Promise<void> => {
    // Run task2 in parallel with the main scheduling logic
    executeTask2();

    const now = new Date();
    const next = schedulerState.getNextExecutionTime();

    // Initialize on first run
    if (!next) {
        log.scheduler("Initializing random task scheduler...");
        await executeTask();
        return;
    }

    // Check if we're within 1 minute of the execution time
    const oneMinuteBefore = new Date(next.getTime() - 60 * 1000);

    if (now >= oneMinuteBefore && !schedulerState.isWaitingForExactTime()) {
        const timeUntilExecution = next.getTime() - now.getTime();

        if (timeUntilExecution <= 0) {
            // Time has passed, execute immediately
            await executeTask();
        } else {
            // Schedule with setTimeout for exact timing
            schedulerState.setWaitingForExactTime(true);
            log.debug(`Scheduling exact execution in ${(timeUntilExecution / 1000).toFixed(1)} seconds`);
            setTimeout(() => {
                runInWorkspace(workspaceId, executeTask).catch(() => {});
            }, timeUntilExecution);
        }
    }
};

/**
 * Cron job that checks every minute if it's time to run, for every workspace
 */
export const job = new CronJob(
    "* * * * *", // Check every minute
    async () => {
        await forEachWorkspace(tickWorkspace);
    },
    null,
    false,
    "UTC"
);

/**
 * Initialize the random task scheduler
 */
export const initRandomScheduler = (): void => {
    // each workspace initialises itself on its first tick (its next-run time starts empty)
    job.start();
    log.success("Random scheduler started");
};

/**
 * Email campaign cron — runs every 5 minutes to process pending email sends.
 */
export const emailCampaignJob = new CronJob(
    "*/5 * * * *",
    async () => {
        await forEachWorkspace(async () => {
            try {
                await safeProcessEmailQueue();
            } catch (error) {
                log.error(`Email campaign processor error: ${error instanceof Error ? error.message : String(error)}`);
            }
        });
    },
    null,
    false,
    "Asia/Kolkata"
);

/**
 * Initialize the email campaign scheduler
 */
export const initEmailCampaignScheduler = (): void => {
    emailCampaignJob.start();
    log.success("Email campaign scheduler started (every 5 minutes)");
};

/**
 * SMS campaign cron — runs every minute to send pending SMS messages.
 */
export const smsCampaignJob = new CronJob(
    "* * * * *",
    async () => {
        await forEachWorkspace(async () => {
            try {
                await smsTask();
            } catch (error) {
                log.error(`SMS campaign task error: ${error instanceof Error ? error.message : String(error)}`);
            }
        });
    },
    null,
    false,
    "Asia/Kolkata"
);

/**
 * Initialize the SMS campaign scheduler
 */
export const initSmsCampaignScheduler = (): void => {
    smsCampaignJob.start();
    log.success("SMS campaign scheduler started (every minute)");
};

/**
 * Stop the scheduler
 */
export const stopScheduler = (): void => {
    job.stop();
    emailCampaignJob.stop();
    smsCampaignJob.stop();
    log.warning("Scheduler stopped");
};
