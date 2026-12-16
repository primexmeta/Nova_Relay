import type { AiTool } from "../../../lib/ai/providers";
import { callAiTool } from "../lib/aiCall";
import { log } from "../../config";
import { loadPromptAutomation } from "../prompt-based";
import type { BookingRequestsConfig } from "./config";

const BOOKING_TOOL: AiTool = {
    name: "record_booking_intent",
    description: "Decide whether this message is someone asking to book an appointment, demo, call, or visit (not an existing booking's question, not unrelated) and record whatever details it contains.",
    input_schema: {
        type: "object",
        properties: {
            is_booking_request: { type: "boolean", description: "True only if they're asking to schedule something new." },
            name: { type: "string", description: "The person's name, if they gave one" },
            preferred_date: { type: "string", description: "Their preferred date, in their own words (e.g. 'tomorrow', 'next Monday', '25th Oct') -- leave out if not mentioned" },
            preferred_time: { type: "string", description: "Their preferred time, in their own words (e.g. '3pm', 'morning') -- leave out if not mentioned" },
            reason: { type: "string", description: "What the appointment/demo is for, if clear" },
        },
        required: ["is_booking_request"],
    },
};

export interface BookingIntent {
    is_booking_request: boolean;
    name?: string;
    preferred_date?: string;
    preferred_time?: string;
    reason?: string;
}

const businessProfile = async (): Promise<string> => {
    const { config } = await loadPromptAutomation();
    return [
        config.business_name && `Business: ${config.business_name}${config.business_type ? ` (${config.business_type})` : ""}`,
        config.system_prompt,
    ].filter(Boolean).join("\n\n");
};

/** One Claude call: is this a booking request, and if so what do we already know? Never throws. */
export const extractBookingIntent = async (config: BookingRequestsConfig, message: string, contact?: string): Promise<BookingIntent | null> => {
    if (!message.trim()) return null;
    try {
        const profile = await businessProfile();
        const system = [
            "You read one incoming WhatsApp message and decide if it's a request to book an appointment, demo, call, or visit. Call record_booking_intent.",
            profile || "No business profile is configured yet -- judge from the message alone.",
            config.business_context ? `Additional notes: ${config.business_context}` : "",
        ].filter(Boolean).join("\n\n");

        const toolUse = await callAiTool({ feature: "booking_requests", system: system, message, tool: BOOKING_TOOL, contact });
        if (!toolUse) return null;
        return toolUse.input as BookingIntent;
    } catch (err) {
        log.error(`[BookingRequests] extraction failed: ${err instanceof Error ? err.message : String(err)}`);
        return null;
    }
};
