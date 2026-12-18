import { getDb } from "../../../../lib/db";

// Bot replies per chat, by phone number. "off": the owner turned them off for this person until they turn them back
// on. "paused": a person replied in the chat (dashboard, phone, API or MCP), so the bots stay quiet for a while and a
// human can carry on. Shared by the automation engine, the Inbox switch, the Contacts page and the MCP tools.

export type ChatAiState = "on" | "off" | "paused";

export interface ChatAi {
    phone: string;
    state: ChatAiState;
    ai_off: boolean;
    paused_until: string | null;
    pause_reason: string | null;
}

/** Digits of a phone number or a chat id ("919800000001@c.us"); null for groups, @lid ids and anything too short. */
export const phoneKey = (raw: string | null | undefined): string | null => {
    const s = String(raw ?? "").trim();
    if (!s || s.endsWith("@g.us") || s.endsWith("@lid") || s.endsWith("@newsletter")) return null;
    const digits = s.split("@")[0].replace(/\D/g, "");
    return digits.length >= 6 && digits.length <= 16 ? digits : null;
};

type Row = { phone: string; ai_off: boolean | number; paused_until: string | null; pause_reason: string | null };

const toChatAi = (phone: string, row: Row | null, now = Date.now()): ChatAi => {
    const off = row ? row.ai_off === true || row.ai_off === 1 : false;
    const until = row?.paused_until ?? null;
    const paused = !off && !!until && Date.parse(until) > now;
    return {
        phone,
        state: off ? "off" : paused ? "paused" : "on",
        ai_off: off,
        paused_until: paused ? until : null,
        pause_reason: paused ? (row?.pause_reason ?? null) : null,
    };
};

export async function getChatAi(phoneOrChat: string): Promise<ChatAi | null> {
    const phone = phoneKey(phoneOrChat);
    if (!phone) return null;
    const { data } = await getDb().from("ai_chat_settings").select("phone, ai_off, paused_until, pause_reason").eq("phone", phone).maybeSingle();
    return toChatAi(phone, (data as Row | null) ?? null);
}

/** Many at once, for lists. Numbers without a row are "on". */
export async function getChatAiMany(phones: string[]): Promise<Map<string, ChatAi>> {
    const keys = [...new Set(phones.map(phoneKey).filter((p): p is string => !!p))];
    const out = new Map<string, ChatAi>();
    for (let i = 0; i < keys.length; i += 500) {
        const chunk = keys.slice(i, i + 500);
        const { data } = await getDb().from("ai_chat_settings").select("phone, ai_off, paused_until, pause_reason").in("phone", chunk);
        const rows = new Map(((data ?? []) as Row[]).map((r) => [r.phone, r]));
        for (const p of chunk) out.set(p, toChatAi(p, rows.get(p) ?? null));
    }
    return out;
}

const save = async (phone: string, values: Partial<Omit<Row, "phone">>) => {
    const { error } = await getDb()
        .from("ai_chat_settings")
        .upsert({ phone, ...values, updated_at: new Date().toISOString() }, { onConflict: "phone" });
    if (error) throw new Error(error.message);
};

/**
 * Turn bot replies on or off for one chat. "on" also ends a pause, so the bots answer the next message.
 * Returns null for something that is not a phone number (a group).
 */
export async function setChatAi(phoneOrChat: string, on: boolean): Promise<ChatAi | null> {
    const phone = phoneKey(phoneOrChat);
    if (!phone) return null;
    await save(phone, on ? { ai_off: false, paused_until: null, pause_reason: null } : { ai_off: true, paused_until: null, pause_reason: null });
    return getChatAi(phone);
}

/** Pause the bots for a chat (a person replied). Never shortens a longer pause; does nothing when hours <= 0. */
export async function pauseChatAi(phoneOrChat: string, hours: number, reason: string): Promise<ChatAi | null> {
    const phone = phoneKey(phoneOrChat);
    if (!phone || !(hours > 0)) return null;
    const current = await getChatAi(phone);
    if (current?.state === "off") return current;
    const until = new Date(Date.now() + hours * 3_600_000).toISOString();
    if (current?.paused_until && current.paused_until > until) return current;
    await save(phone, { paused_until: until, pause_reason: reason });
    return getChatAi(phone);
}

/** Why bots must not reply in this chat now, or null when they may. */
export async function chatAiBlock(phoneOrChat: string): Promise<"off" | "paused" | null> {
    const ai = await getChatAi(phoneOrChat);
    return ai && ai.state !== "on" ? ai.state : null;
}

/** The phone number of a personal chat id, including @lid ids the inbox has already matched to a number. */
export async function phoneForChatId(chatId: string): Promise<string | null> {
    const direct = phoneKey(chatId);
    if (direct) return direct;
    if (!chatId?.endsWith("@lid")) return null;
    const { data } = await getDb().from("wa_conversations").select("phone").eq("chat_id", chatId).not("phone", "is", null).limit(1).maybeSingle();
    return phoneKey((data as { phone?: string } | null)?.phone ?? null);
}
