import { log } from "../../config";
import { recordMetaOutgoing } from "../../inbox";
import { digitsOf, isGroupChat, type ChatSender, type SendOptions, type SentMessage } from "../types";
import { isMetaConfigValid, loadMetaConfig, type MetaApiConfig } from "./config";
import { mediaByIdPayload, mediaKindOfMime, mediaPayload, menuPayload, numberedMenuText, reactionPayload, sendPayload, setBlocked, textPayload, uploadMediaToMeta } from "./api";
import { rememberMenu } from "./state";

const assertDm = (chatId: string) => {
    if (isGroupChat(chatId)) throw new Error("The Meta API channel can only message individual contacts, not groups");
};

const requireConfig = async (): Promise<MetaApiConfig> => {
    const cfg = await loadMetaConfig();
    if (!isMetaConfigValid(cfg)) throw new Error("Meta API is not connected — add the phone number id and access token in the dashboard");
    return cfg;
};

/** Our side of the conversation: shown in the inbox and used as AI history on this channel. */
const recordOutgoing = (chatId: string, body: string | null, id?: string, type: "text" | "image" | "video" | "audio" | "document" = "text", mediaUrl?: string) =>
    recordMetaOutgoing(chatId, body, id, type, mediaUrl).catch(() => null);

/** The WhatsApp Business Platform (Cloud API) as a ChatSender. */
export const metaSender = (): ChatSender => ({
    channel: "meta",

    async sendText(chatId: string, text: string, opts?: SendOptions): Promise<SentMessage> {
        assertDm(chatId);
        const cfg = await requireConfig();
        const sent = await sendPayload(cfg, textPayload(digitsOf(chatId), text, opts?.quotedMessageId));
        await recordOutgoing(chatId, text, sent.id);
        return sent;
    },

    async sendMediaUrl(chatId: string, url: string, caption?: string): Promise<SentMessage> {
        assertDm(chatId);
        const cfg = await requireConfig();
        try {
            const payload = mediaPayload(digitsOf(chatId), url, caption);
            const sent = await sendPayload(cfg, payload);
            await recordOutgoing(chatId, caption || null, sent.id, payload.type as "image", url);
            return sent;
        } catch (e) {
            log.error(`[meta] media ${url}: ${e instanceof Error ? e.message : e}`);
            if (caption) return this.sendText(chatId, caption);
            return {};
        }
    },

    async sendMenu(chatId: string, title: string, labels: string[]): Promise<SentMessage> {
        assertDm(chatId);
        const cfg = await requireConfig();
        const payload = menuPayload(digitsOf(chatId), title, labels);
        if (!payload) {
            // more options than a list allows — typed numbers still work
            const text = numberedMenuText(title, labels);
            await sendPayload(cfg, textPayload(digitsOf(chatId), text));
            await recordOutgoing(chatId, text);
            return {};
        }
        const sent = await sendPayload(cfg, payload);
        if (sent.id) await rememberMenu(sent.id, chatId, labels);
        await recordOutgoing(chatId, `${title}\n${labels.map((l) => `• ${l}`).join("\n")}`, sent.id);
        return sent;
    },

    async react(chatId: string, messageId: string, emoji: string): Promise<void> {
        assertDm(chatId);
        const cfg = await requireConfig();
        await sendPayload(cfg, reactionPayload(digitsOf(chatId), messageId, emoji));
    },

    async sendMediaBytes(chatId: string, file: { bytes: Uint8Array; mime: string; filename: string }, caption?: string): Promise<SentMessage> {
        assertDm(chatId);
        const cfg = await requireConfig();
        // two steps on Meta: upload, then send by media id
        const mediaId = await uploadMediaToMeta(cfg, file.bytes, file.mime, file.filename);
        const kind = mediaKindOfMime(file.mime);
        const sent = await sendPayload(cfg, mediaByIdPayload(digitsOf(chatId), kind, mediaId, caption, file.filename));
        await recordOutgoing(chatId, caption || null, sent.id, kind === "sticker" ? "image" : kind);
        return sent;
    },

    async setBlocked(chatId: string, blocked: boolean): Promise<void> {
        assertDm(chatId);
        const cfg = await requireConfig();
        await setBlocked(cfg, [digitsOf(chatId)], blocked);
    },
});
