import { perWorkspace } from "../../config";

// The WhatsApp campaign scheduler's timing, one copy per workspace: each has its own pace and its own "next run".
const state = perWorkspace(() => ({
    nextExecutionTime: null as Date | null,
    minMinutes: 5,
    maxMinutes: 15,
    isWaitingForExactTime: false,
}));

export const getNextExecutionTime = (): Date | null => state().nextExecutionTime;
export const getDelayRange = () => ({ min: state().minMinutes, max: state().maxMinutes });
export const isWaitingForExactTime = (): boolean => state().isWaitingForExactTime;
export const setWaitingForExactTime = (waiting: boolean): void => {
    state().isWaitingForExactTime = waiting;
};

/**
 * Get random delay between min and max minutes (in milliseconds)
 */
export const getRandomDelay = (min: number, max: number): number => {
    const minMs = min * 60 * 1000;
    const maxMs = max * 60 * 1000;
    return Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
};

/**
 * Update the delay range for scheduling
 */
export const updateDelayRange = (min: number, max: number): void => {
    state().minMinutes = min;
    state().maxMinutes = max;
};

/**
 * Set the next execution time
 */
export const setNextExecutionTime = (time: Date | null): void => {
    state().nextExecutionTime = time;
};
