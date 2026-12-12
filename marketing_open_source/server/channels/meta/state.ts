// Channel-level worker state for Meta, kept in automation_state under the 'meta_api' row.

import { deleteAutomationState, getAutomationState, listAutomationState, setAutomationState } from "../../automations/store";
import { META_API_KEY } from "./config";

/** Meta only lets a business message people who wrote in the last 24 hours (free-form). */
export const META_WINDOW_MS = 24 * 3_600_000;

interface Seen { at: number; name?: string }

/** Remember a contact who just messaged — they are reachable for the next 24h. */
export const markSeen = (chatId: string, name?: string) =>
    setAutomationState(META_API_KEY, `seen:${chatId}`, { at: Date.now(), name } satisfies Seen);

/** Contacts inside the 24h customer-service window, newest first. */
export const activeContacts = async (now = Date.now()): Promise<Array<{ chatId: string; name?: string }>> => {
    const rows = await listAutomationState<Seen>(META_API_KEY, "seen:");
    return rows
        .filter((r) => now - (r.data?.at ?? 0) < META_WINDOW_MS)
        .sort((a, b) => b.data.at - a.data.at)
        .map((r) => ({ chatId: r.state_key.slice("seen:".length), name: r.data.name }));
};

/** Option labels of an interactive menu we sent, by message id (row ids are indexes). */
export const rememberMenu = (messageId: string, chatId: string, labels: string[]) =>
    setAutomationState(META_API_KEY, `menu:${messageId}`, { chat_id: chatId, labels, at: Date.now() });

export const recallMenu = (messageId: string) =>
    getAutomationState<{ chat_id: string; labels: string[]; at: number }>(META_API_KEY, `menu:${messageId}`);

/** Drop menu rows older than 7 days and "seen" rows older than 30 — the ticker calls this hourly. */
export const sweepMetaState = async (now = Date.now()) => {
    const menus = await listAutomationState<{ at: number }>(META_API_KEY, "menu:");
    for (const m of menus) if (now - (m.data?.at ?? 0) > 7 * 86_400_000) await deleteAutomationState(META_API_KEY, m.state_key);
    const seen = await listAutomationState<Seen>(META_API_KEY, "seen:");
    for (const s of seen) if (now - (s.data?.at ?? 0) > 30 * 86_400_000) await deleteAutomationState(META_API_KEY, s.state_key);
};
