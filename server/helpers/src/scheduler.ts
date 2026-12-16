import { CronJob } from "cron";
import { task } from "./task";
import * as schedulerState from "./schedulerState";
import { log } from "../../config";
import { task2 } from "./task2";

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
// A campaign send can outlast the one-minute tick (media download, retries). While one run is going, later ticks and
// timers do nothing, so the same contact is never picked twice.
let taskRunning = false;

const executeTask = async (): Promise<void> => {
    if (taskRunning) {
        log.debug("Previous campaign task still running; skipping this one");
        return;
    }
    taskRunning = true;
    try {
        log.scheduler("Executing scheduled task...");
        await task();
    } catch {
        log.error("Task execution failed");
    } finally {
        // Always schedule next execution
        const { min, max } = schedulerState.getDelayRange();
        const delay = schedulerState.getRandomDelay(min, max);
        const nextTime = new Date(Date.now() + delay);
        schedulerState.setNextExecutionTime(nextTime);
        schedulerState.setWaitingForExactTime(false);
        log.scheduler(`Next task in ${(delay / 60000).toFixed(2)} min at ${nextTime.toISOString()}`);
        taskRunning = false;
    }
};

/** One minute of scheduling. */
const tickOnce = async (): Promise<void> => {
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
                executeTask().catch(() => {});
            }, timeUntilExecution);
        }
    }
};

/**
 * Cron job that checks every minute if it's time to run
 */
export const job = new CronJob(
    "* * * * *", // Check every minute
    async () => {
        try {
            await tickOnce();
        } catch (error) {
            log.error(`Scheduler tick failed: ${error instanceof Error ? error.message : String(error)}`);
        }
    },
    null,
    false,
    "UTC"
);

/**
 * Initialize the random task scheduler
 */
export const initRandomScheduler = (): void => {
    // initialises itself on its first tick (the next-run time starts empty)
    job.start();
    log.success("Random scheduler started");
};

/**
 * Stop the scheduler
 */
export const stopScheduler = (): void => {
    job.stop();
    log.warning("Scheduler stopped");
};
