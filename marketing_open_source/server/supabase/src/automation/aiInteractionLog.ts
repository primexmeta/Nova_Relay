import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

export interface InsertAiInteractionLog {
    platform: "whatsapp" | "email";
    contact_identifier: string;
    model: string;
    status: "success" | "error";
    final_prompt?: string | null;
    system_prompt?: string | null;
    user_input?: string | null;
    request_messages?: unknown;
    response_text?: string | null;
    raw_response?: unknown;
    error_message?: string | null;
    latency_ms?: number | null;
    feature?: string | null;
    input_tokens?: number | null;
    output_tokens?: number | null;
    cost_usd?: number | null;
}

export const insertAiInteractionLog = async (payload: InsertAiInteractionLog): Promise<void> => {
    try {
        const { error } = await supabase.from("ai_interaction_log").insert({
            platform: payload.platform,
            contact_identifier: payload.contact_identifier,
            model: payload.model,
            status: payload.status,
            final_prompt: payload.final_prompt ?? null,
            system_prompt: payload.system_prompt ?? null,
            user_input: payload.user_input ?? null,
            request_messages: payload.request_messages ?? [],
            response_text: payload.response_text ?? null,
            raw_response: payload.raw_response ?? null,
            error_message: payload.error_message ?? null,
            latency_ms: payload.latency_ms ?? null,
            feature: payload.feature ?? null,
            input_tokens: payload.input_tokens ?? null,
            output_tokens: payload.output_tokens ?? null,
            cost_usd: payload.cost_usd ?? null,
        });

        if (error) {
            log.error(`Failed to insert ai_interaction_log: ${error.message}`);
        }
    } catch (err) {
        log.error(`Unexpected error in insertAiInteractionLog: ${err instanceof Error ? err.message : String(err)}`);
    }
};
