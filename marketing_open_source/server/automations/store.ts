import { db, log } from "../config";
import { isChannel, type Channel } from "../channels/types";

export interface AutomationRow {
    key: string;
    enabled: boolean;
    /** which WhatsApp connection runs this card — exactly one at a time */
    channel: Channel;
    config: unknown;
}

export const getAutomation = async (key: string): Promise<AutomationRow | null> => {
    const { data, error } = await db.from("automations").select("key, enabled, channel, config").eq("key", key).maybeSingle();
    if (error) {
        log.error(`[Automations] Failed to load ${key}: ${error.message}`);
        return null;
    }
    if (!data) return null;
    const row = data as { key: string; enabled: boolean; channel?: unknown; config: unknown };
    return { key: row.key, enabled: !!row.enabled, channel: isChannel(row.channel) ? row.channel : "web", config: row.config };
};

export const getAutomationState = async <T>(key: string, stateKey: string): Promise<T | null> => {
    const { data, error } = await db
        .from("automation_state")
        .select("data")
        .eq("automation_key", key)
        .eq("state_key", stateKey)
        .maybeSingle();
    if (error) {
        log.error(`[Automations] getState ${key}/${stateKey}: ${error.message}`);
        return null;
    }
    return (data?.data as T) ?? null;
};

export const setAutomationState = async (key: string, stateKey: string, value: unknown): Promise<void> => {
    const { error } = await db
        .from("automation_state")
        .upsert({ automation_key: key, state_key: stateKey, data: value, updated_at: new Date().toISOString() });
    if (error) log.error(`[Automations] setState ${key}/${stateKey}: ${error.message}`);
};

const likePrefix = (prefix: string) => `${prefix.replace(/[\\%_]/g, "\\$&")}%`;

/** Every state row whose key starts with `prefix` (e.g. all counts of one group). */
export const listAutomationState = async <T>(key: string, prefix: string): Promise<Array<{ state_key: string; data: T }>> => {
    const { data, error } = await db
        .from("automation_state")
        .select("state_key, data")
        .eq("automation_key", key)
        .like("state_key", likePrefix(prefix))
        .limit(5000);
    if (error) {
        log.error(`[Automations] listState ${key}/${prefix}: ${error.message}`);
        return [];
    }
    return (data ?? []) as Array<{ state_key: string; data: T }>;
};

export const deleteAutomationState = async (key: string, prefix: string): Promise<void> => {
    const { error } = await db
        .from("automation_state")
        .delete()
        .eq("automation_key", key)
        .like("state_key", likePrefix(prefix));
    if (error) log.error(`[Automations] deleteState ${key}/${prefix}: ${error.message}`);
};
