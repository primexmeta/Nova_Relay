import { Location, Poll, ScheduledEvent, type Client, type Message, type MessageContent, type MessageSendOptions } from "whatsapp-web.js";
import { automatedSend, mediaFromUrl, sendMessageWithRetry } from "../../config";
import {
    contactVCard,
    fillPayload,
    type ContactPayload,
    type EventPayload,
    type LocationPayload,
    type PollPayload,
    type TemplatePayload,
    type TemplateType,
} from "../../../lib/templates/message-types";

// Sends one campaign template to one chat. A plain template is its text, with the attachment if it has one. A poll,
// event, location or contact card sends the body first (when there is one), then the poll / event / card itself.

export interface SendableTemplate {
    message_body: string | null;
    media_url: string | null;
    message_type?: TemplateType | string | null;
    payload?: TemplatePayload | null | unknown;
}

interface Part {
    content: MessageContent;
    options: MessageSendOptions;
    /** what shows up as the message text, so the automated-send registry knows it is not a person */
    text: string;
}

/** The messages a template turns into, in order. `fill` puts in {{placeholders}} for one recipient. */
export async function templateParts(template: SendableTemplate, fill: (s: string) => string = (s) => s): Promise<Part[]> {
    const type = (template.message_type || "text") as TemplateType;
    const body = fill(template.message_body || "");
    const base: MessageSendOptions = { sendSeen: false };

    if (type === "text") {
        if (template.media_url) {
            const media = await mediaFromUrl(template.media_url);
            return [{ content: media, options: { ...base, caption: body || undefined }, text: body }];
        }
        return [{ content: body, options: base, text: body }];
    }

    const payload = fillPayload(type, (template.payload ?? null) as TemplatePayload | null, fill);
    if (!payload) throw new Error(`This ${type} template has no ${type} details`);
    const parts: Part[] = body ? [{ content: body, options: base, text: body }] : [];

    if (type === "poll") {
        const p = payload as PollPayload;
        parts.push({ content: new Poll(p.question, p.options, { allowMultipleAnswers: p.allow_multiple, messageSecret: undefined }), options: base, text: p.question });
    } else if (type === "event") {
        const e = payload as EventPayload;
        const event = new ScheduledEvent(e.name, new Date(e.start), {
            description: e.description ?? undefined,
            endTime: e.end ? new Date(e.end) : undefined,
            location: e.location ?? undefined,
            callType: e.call === "none" ? undefined : e.call,
            messageSecret: undefined,
        });
        parts.push({ content: event, options: base, text: e.name });
    } else if (type === "location") {
        const l = payload as LocationPayload;
        const loc = new Location(l.latitude, l.longitude, { name: l.name ?? undefined, address: l.address ?? undefined, url: l.url ?? undefined });
        parts.push({ content: loc, options: base, text: l.name ?? "" });
    } else if (type === "contact") {
        const vcard = contactVCard(payload as ContactPayload);
        parts.push({ content: vcard, options: { ...base, parseVCards: true }, text: vcard });
    } else {
        throw new Error(`Unknown template type: ${type}`);
    }
    return parts;
}

/**
 * Sends the template; returns the main message (the poll, event, card, or the text / media itself), whose id the
 * sending log keeps for delivery ticks and poll votes. Marked as automated, so it does not pause the bots in that chat.
 */
export async function sendTemplate(client: Client, chatId: string, template: SendableTemplate, fill?: (s: string) => string): Promise<Message> {
    const parts = await templateParts(template, fill);
    let last: Message | undefined;
    for (const part of parts) {
        last = await automatedSend(part.text, () => sendMessageWithRetry(client, chatId, part.content, part.options));
    }
    if (!last) throw new Error("The template has nothing to send");
    return last;
}
