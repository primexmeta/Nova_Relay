import type { Client, GroupChat } from "whatsapp-web.js";

// Group admin lists change rarely — cache them briefly so every message isn't a lookup.
// Shared by the group moderation automations (hate speech, automod).

export interface GroupInfo {
    at: number;
    admins: Set<string>;
    botIsAdmin: boolean;
    name: string;
}

const adminCache = new Map<string, GroupInfo>();

export const groupInfo = async (client: Client, chatId: string, fresh = false): Promise<GroupInfo> => {
    const cacheKey = chatId;
    const hit = adminCache.get(cacheKey);
    if (!fresh && hit && Date.now() - hit.at < 5 * 60_000) return hit;
    const chat = (await client.getChatById(chatId)) as GroupChat;
    const admins = new Set((chat.participants ?? []).filter((p) => p.isAdmin || p.isSuperAdmin).map((p) => p.id._serialized));
    const botId = client.info?.wid?._serialized ?? "";
    // groups that list members by private @lid ids hold the linked number under its lid, not its phone id
    let botIsAdmin = admins.has(botId);
    if (!botIsAdmin && botId) {
        const [r] = await client.getContactLidAndPhone([botId]).catch(() => [] as Array<{ lid: string; pn: string }>);
        botIsAdmin = !!r?.lid && admins.has(r.lid);
    }
    const info = { at: Date.now(), admins, botIsAdmin, name: chat.name || chatId };
    adminCache.set(cacheKey, info);
    return info;
};

/** Whether the bot is an admin (so it can delete / remove) in each group. */
export const botAdminStatus = async (client: Client | null, groups: Array<{ id: string; name: string }>) =>
    Promise.all(groups.map(async (g) => {
        if (!client) return { id: g.id, name: g.name, bot_is_admin: null as boolean | null };
        const info = await groupInfo(client, g.id, true).catch(() => null);
        return { id: g.id, name: info?.name ?? g.name, bot_is_admin: info ? info.botIsAdmin : null };
    }));
