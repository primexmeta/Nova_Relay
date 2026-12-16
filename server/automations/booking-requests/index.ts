import { log } from "../../config";
import { insertAutoReplyLog, insertBookingRequest } from "../../data";
import type { Channel, ChatSender } from "../../channels/types";
import { getAutomation, getAutomationState, setAutomationState } from "../store";
import { isExcludedNumber } from "../prompt-based/decide";
import { extractBookingIntent, type BookingIntent } from "./extractor";
import { normalizeBookingRequestsConfig, type BookingRequestsConfig } from "./config";

export * from "./config";

export const BOOKING_REQUESTS_KEY = "booking_requests";

export interface BookingRequestsAutomation { enabled: boolean; channel: Channel; config: BookingRequestsConfig }

export const loadBookingRequestsAutomation = async (): Promise<BookingRequestsAutomation> => {
    const row = await getAutomation(BOOKING_REQUESTS_KEY);
    return { enabled: !!row?.enabled, channel: row?.channel ?? "web", config: normalizeBookingRequestsConfig(row?.config) };
};

const activeOn = (a: BookingRequestsAutomation, sender: ChatSender) => a.enabled && a.channel === sender.channel;
const draftKey = (chatId: string) => `draft:${chatId}`;

const matchesTrigger = (config: BookingRequestsConfig, body: string): boolean => {
    if (config.trigger === "always") return true;
    const lower = body.toLowerCase();
    return config.trigger_keywords.some((k) => k.trim() && lower.includes(k.trim().toLowerCase()));
};

interface Draft {
    name: string | null;
    preferred_date: string | null;
    preferred_time: string | null;
    reason: string | null;
    missing: "date" | "time";
}

const render = (template: string, d: { name?: string | null; preferred_date?: string | null; preferred_time?: string | null }, contactName?: string) =>
    template
        .replace(/\{\{name\}\}/g, d.name || contactName || "there")
        .replace(/\{\{date\}\}/g, d.preferred_date || "")
        .replace(/\{\{time\}\}/g, d.preferred_time || "");

const finalize = async (sender: ChatSender, chatId: string, contactName: string | undefined, config: BookingRequestsConfig, d: Omit<Draft, "missing">) => {
    await insertBookingRequest({ chatId, contactName: contactName ?? null, name: d.name, preferredDate: d.preferred_date, preferredTime: d.preferred_time, reason: d.reason });
    const message = render(config.confirmation_message, d, contactName);
    await sender.sendText(chatId, message);
    await insertAutoReplyLog({ platform: "whatsapp", contact_identifier: chatId, reply_type: "command", trigger_text: null, reply_text: message });
    await setAutomationState(BOOKING_REQUESTS_KEY, draftKey(chatId), {});
};

/** Asks for whichever of date/time is still missing, or finalizes once both are known. */
const advance = async (sender: ChatSender, chatId: string, contactName: string | undefined, config: BookingRequestsConfig, d: Omit<Draft, "missing">) => {
    if (!d.preferred_date) {
        await setAutomationState(BOOKING_REQUESTS_KEY, draftKey(chatId), { ...d, missing: "date" });
        await sender.sendText(chatId, config.ask_date_message);
    } else if (!d.preferred_time) {
        await setAutomationState(BOOKING_REQUESTS_KEY, draftKey(chatId), { ...d, missing: "time" });
        await sender.sendText(chatId, config.ask_time_message);
    } else {
        await finalize(sender, chatId, contactName, config, d);
    }
};

export type BookingOutcome = "handled" | "not_handled";

/**
 * Up to one follow-up round-trip: if the intent is missing a date or time, asks for it and
 * remembers the draft; the next message from that chat is read as the answer, not re-extracted.
 */
export const handleBookingRequest = async (
    sender: ChatSender,
    chatId: string,
    body: string,
    contactName?: string,
    preloaded?: BookingRequestsAutomation
): Promise<BookingOutcome> => {
    const automation = preloaded ?? (await loadBookingRequestsAutomation());
    const { config } = automation;
    if (!activeOn(automation, sender) || isExcludedNumber(chatId, config.excluded_numbers)) return "not_handled";

    const draft = await getAutomationState<Draft>(BOOKING_REQUESTS_KEY, draftKey(chatId));
    if (draft?.missing) {
        // Whichever field was pending is answered by this message's raw text, not re-extracted.
        const filled: Omit<Draft, "missing"> = draft.missing === "date" ? { ...draft, preferred_date: body.trim() } : { ...draft, preferred_time: body.trim() };
        await advance(sender, chatId, contactName, config, filled);
        log.info(`[BookingRequests] ${chatId}: draft continued`);
        return "handled";
    }

    if (!matchesTrigger(config, body)) return "not_handled";
    const intent: BookingIntent | null = await extractBookingIntent(config, body, chatId);
    if (!intent?.is_booking_request) return "not_handled";

    const base = { name: intent.name ?? null, preferred_date: intent.preferred_date ?? null, preferred_time: intent.preferred_time ?? null, reason: intent.reason ?? null };
    await advance(sender, chatId, contactName, config, base);
    log.info(`[BookingRequests] ${chatId}: new booking intent`);
    return "handled";
};
