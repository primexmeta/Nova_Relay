import { MessageMedia, Poll, type Client } from "whatsapp-web.js";
import { automatedSend, log, mediaFromUrl, sendMessageWithRetry } from "../config";
import type { ChatSender, SendOptions, SentMessage } from "./types";

const idOf = (sent: unknown): string | undefined => (sent as { id?: { _serialized?: string } } | undefined)?.id?._serialized;

/** The QR-linked number (whatsapp-web.js) as a ChatSender. Automations send through it, so every send is marked as
 * automated (a person's own reply pauses the bot for that chat; these must not). */
export const webSender = (client: Client): ChatSender => ({
    channel: "web",

    async sendText(chatId: string, text: string, opts?: SendOptions): Promise<SentMessage> {
        const options: Record<string, unknown> = {};
        if (opts?.quotedMessageId) options.quotedMessageId = opts.quotedMessageId;
        if (opts?.mentions?.length) options.mentions = opts.mentions;
        const sent = await automatedSend(text, () => sendMessageWithRetry(client, chatId, text, Object.keys(options).length ? options : undefined));
        return { id: idOf(sent) };
    },

    async sendMediaUrl(chatId: string, url: string, caption?: string): Promise<SentMessage> {
        try {
            const media = await mediaFromUrl(url);
            const sent = await automatedSend(caption ?? "", () => sendMessageWithRetry(client, chatId, media, caption ? { caption } : undefined));
            return { id: idOf(sent) };
        } catch (e) {
            log.error(`[web] media ${url}: ${e instanceof Error ? e.message : e}`);
            if (caption) return this.sendText(chatId, caption);
            return {};
        }
    },

    async sendMenu(chatId: string, title: string, labels: string[], opts?: { multiple?: boolean }): Promise<SentMessage> {
        const poll = new Poll(title, labels, { allowMultipleAnswers: !!opts?.multiple, messageSecret: undefined });
        const sent = await automatedSend(title, () => sendMessageWithRetry(client, chatId, poll));
        return { id: idOf(sent) };
    },

    async react(_chatId: string, messageId: string, emoji: string): Promise<void> {
        const msg = await client.getMessageById(messageId);
        await msg.react(emoji);
    },

    async sendMediaBytes(chatId: string, file: { bytes: Uint8Array; mime: string; filename: string }, caption?: string, opts?: SendOptions & { voice?: boolean; sticker?: boolean }): Promise<SentMessage> {
        const media = new MessageMedia(file.mime, Buffer.from(file.bytes).toString("base64"), file.filename);
        const sticker = file.mime === "image/webp" || !!opts?.sticker;
        const inline = sticker || /^(image|video|audio)\//.test(file.mime);
        const options: Record<string, unknown> = { sendMediaAsDocument: !inline };
        if (caption && !sticker) options.caption = caption;
        if (sticker) options.sendMediaAsSticker = true;
        if (opts?.voice) options.sendAudioAsVoice = true;
        if (opts?.quotedMessageId) options.quotedMessageId = opts.quotedMessageId;
        const sent = await sendMessageWithRetry(client, chatId, media, options);
        return { id: idOf(sent) };
    },

    async setBlocked(chatId: string, blocked: boolean): Promise<void> {
        const contact = await client.getContactById(chatId);
        if (blocked) await contact.block();
        else await contact.unblock();
    },
});
