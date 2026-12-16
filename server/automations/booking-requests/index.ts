import { db, log } from "../../config";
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
    /** when the question was asked (ms); older drafts are dropped, see DRAFT_TTL_MS */
    at?: number;
}

/** A "what date/time?" question left unanswered this long no longer owns the chat. */
export const DRAFT_TTL_MS = 24 * 3_600_000;

type Fields = Pick<Draft, "name" | "preferred_date" | "preferred_time" | "reason">;

/** "  " / null / numbers from the model -> null; text trimmed. */
const text = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

/** The same request (same date and time) still pending for this chat: don't file it twice. */
const hasSamePending = async (chatId: string, d: Fields): Promise<boolean> => {
    const { data } = await db
        .from("wa_booking_requests")
        .select("preferred_date, preferred_time")
        .eq("chat_id", chatId)
        .eq("status", "pending")
        .limit(50);
    const norm = (v: string | null) => (v ?? "").trim().toLowerCase();
    return ((data ?? []) as Array<{ preferred_date: string | null; preferred_time: string | null }>)
        .some((r) => norm(r.preferred_date) === norm(d.preferred_date) && norm(r.preferred_time) === norm(d.preferred_time));
};

const render = (template: string, d: { name?: string | null; preferred_date?: string | null; preferred_time?: string | null }, contactName?: string) =>
    template
        .replace(/\{\{name\}\}/g, d.name || contactName || "there")
        .replace(/\{\{date\}\}/g, d.preferred_date || "")
        .replace(/\{\{time\}\}/g, d.preferred_time || "");

const finalize = async (sender: ChatSender, chatId: string, contactName: string | undefined, config: BookingRequestsConfig, d: Fields) => {
    if (!(await hasSamePending(chatId, d))) {
        await insertBookingRequest({ chatId, contactName: contactName ?? null, name: d.name, preferredDate: d.preferred_date, preferredTime: d.preferred_time, reason: d.reason });
    }
    // clear the draft before sending: a failed send must not leave it open (the next message would file it again)
    await setAutomationState(BOOKING_REQUESTS_KEY, draftKey(chatId), {});
    const message = render(config.confirmation_message, d, contactName);
    await sender.sendText(chatId, message);
    await insertAutoReplyLog({ platform: "whatsapp", contact_identifier: chatId, reply_type: "command", trigger_text: null, reply_text: message });
};

/** Asks for whichever of date/time is still missing, or finalizes once both are known. */
const advance = async (sender: ChatSender, chatId: string, contactName: string | undefined, config: BookingRequestsConfig, d: Fields) => {
    const fields: Fields = { name: d.name, preferred_date: d.preferred_date, preferred_time: d.preferred_time, reason: d.reason };
    if (!d.preferred_date) {
        await setAutomationState(BOOKING_REQUESTS_KEY, draftKey(chatId), { ...fields, missing: "date", at: Date.now() } satisfies Draft);
        await sender.sendText(chatId, config.ask_date_message);
        await insertAutoReplyLog({ platform: "whatsapp", contact_identifier: chatId, reply_type: "command", trigger_text: null, reply_text: config.ask_date_message });
    } else if (!d.preferred_time) {
        await setAutomationState(BOOKING_REQUESTS_KEY, draftKey(chatId), { ...fields, missing: "time", at: Date.now() } satisfies Draft);
        await sender.sendText(chatId, config.ask_time_message);
        await insertAutoReplyLog({ platform: "whatsapp", contact_identifier: chatId, reply_type: "command", trigger_text: null, reply_text: config.ask_time_message });
    } else {
        await finalize(sender, chatId, contactName, config, fields);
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
    // a question asked long ago (they never answered) no longer owns the chat; drafts saved before `at` existed count as stale
    const live = !!draft?.missing && typeof draft.at === "number" && Date.now() - draft.at < DRAFT_TTL_MS;
    if (draft?.missing && !live) await setAutomationState(BOOKING_REQUESTS_KEY, draftKey(chatId), {});
    if (draft?.missing && live) {
        // Whichever field was pending is answered by this message's raw text, not re-extracted.
        const filled: Fields = draft.missing === "date" ? { ...draft, preferred_date: text(body) } : { ...draft, preferred_time: text(body) };
        await advance(sender, chatId, contactName, config, filled);
        log.info(`[BookingRequests] ${chatId}: draft continued`);
        return "handled";
    }

    if (!matchesTrigger(config, body)) return "not_handled";
    const intent: BookingIntent | null = await extractBookingIntent(config, body, chatId);
    if (intent?.is_booking_request !== true) return "not_handled";

    const base: Fields = { name: text(intent.name), preferred_date: text(intent.preferred_date), preferred_time: text(intent.preferred_time), reason: text(intent.reason) };
    await advance(sender, chatId, contactName, config, base);
    log.info(`[BookingRequests] ${chatId}: new booking intent`);
    return "handled";
};
