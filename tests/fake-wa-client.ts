// A stand-in for the whatsapp-web.js Client, for group automation tests. Nothing reaches WhatsApp:
// sends, deletes and removals are only recorded. Ids can have a phone ("@c.us") and an "@lid" form.
import type { Client, Message } from "whatsapp-web.js";
import type { GroupMessageEvent } from "../server/automations/group-event";

export interface SentRecord { chatId: string; content: unknown; options?: Record<string, unknown>; id: string }

export interface FakeGroup {
    name: string;
    participants: Array<{ id: string; admin?: boolean }>;
}

export const BOT = "919000000000@c.us";

export const createFakeClient = (opts: { groups?: Record<string, FakeGroup>; lid?: Record<string, string> } = {}) => {
    const groups = opts.groups ?? {};
    // phone id ↔ lid id
    const pairs = Object.entries(opts.lid ?? {});
    const sent: SentRecord[] = [];
    const removed: Array<{ chatId: string; ids: string[] }> = [];
    let n = 0;
    const client = {
        info: { wid: { _serialized: BOT } },
        async sendMessage(chatId: string, content: unknown, options?: Record<string, unknown>) {
            const id = `true_${chatId}_MSG${++n}_${BOT}`;
            sent.push({ chatId, content, options, id });
            return { id: { _serialized: id } };
        },
        async getChatById(chatId: string) {
            const g = groups[chatId];
            if (!g) throw new Error("wid error: invalid wid");
            return {
                name: g.name,
                participants: g.participants.map((p) => ({ id: { _serialized: p.id }, isAdmin: !!p.admin, isSuperAdmin: false })),
                removeParticipants: async (ids: string[]) => {
                    removed.push({ chatId, ids });
                    return { status: 200 };
                },
            };
        },
        async getContactById(id: string) {
            return { pushname: `Name ${id.split("@")[0]}`, name: undefined };
        },
        async getContactLidAndPhone(ids: string[]) {
            return ids.map((id) => {
                const pair = pairs.find(([pn, lid]) => pn === id || lid === id);
                return pair ? { pn: pair[0], lid: pair[1] } : { pn: id.endsWith("@c.us") ? id : undefined, lid: id.endsWith("@lid") ? id : undefined };
            });
        },
        async getMessageById(id: string) {
            return { id: { _serialized: id }, react: async () => undefined };
        },
    };
    return { client: client as unknown as Client, sent, removed, texts: () => sent.map((s) => String(s.content)) };
};

export interface FakeMessage {
    deleted: boolean;
    reactions: string[];
}

/** A group message event with a fake Message that records delete / react. */
export const groupMessage = (chatId: string, senderId: string, body: string, extra: Record<string, unknown> = {}) => {
    const state: FakeMessage = { deleted: false, reactions: [] };
    const msg = {
        id: { _serialized: `false_${chatId}_IN${Math.random().toString(36).slice(2, 8)}_${senderId}` },
        type: "chat",
        mentionedIds: [],
        isForwarded: false,
        forwardingScore: 0,
        async delete() { state.deleted = true; },
        async react(e: string) { state.reactions.push(e); },
        ...extra,
    };
    const ev: GroupMessageEvent = { chatId, senderId, senderName: "Member", body, msg: msg as unknown as Message };
    return { ev, state };
};
