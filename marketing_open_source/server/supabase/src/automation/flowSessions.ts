import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

export interface ConditionalFlowSession {
    id: string;
    platform: "whatsapp" | "email";
    contact_number: string;
    flow_id: string;
    current_step_id: string;
    started_at: string;
    last_activity: string;
    is_active: boolean;
}

export const getActiveFlowSession = async (
    platform: "whatsapp" | "email",
    contactNumber: string
): Promise<ConditionalFlowSession | null> => {
    try {
        const { data, error } = await supabase
            .from("conditional_flow_sessions")
            .select("*")
            .eq("platform", platform)
            .eq("contact_number", contactNumber)
            .eq("is_active", true)
            .maybeSingle();

        if (error) {
            log.error(`Error fetching flow session: ${error.message}`);
            return null;
        }
        return data;
    } catch (error) {
        log.error(`Unexpected error in getActiveFlowSession: ${error instanceof Error ? error.message : String(error)}`);
        return null;
    }
};

export const upsertFlowSession = async (
    platform: "whatsapp" | "email",
    contactNumber: string,
    flowId: string,
    currentStepId: string
): Promise<boolean> => {
    try {
        const { error } = await supabase
            .from("conditional_flow_sessions")
            .upsert(
                {
                    platform,
                    contact_number: contactNumber,
                    flow_id: flowId,
                    current_step_id: currentStepId,
                    last_activity: new Date().toISOString(),
                    is_active: true,
                },
                { onConflict: "platform,contact_number" }
            );

        if (error) {
            log.error(`Error upserting flow session: ${error.message}`);
            return false;
        }
        return true;
    } catch (error) {
        log.error(`Unexpected error in upsertFlowSession: ${error instanceof Error ? error.message : String(error)}`);
        return false;
    }
};

export const endFlowSession = async (
    platform: "whatsapp" | "email",
    contactNumber: string
): Promise<boolean> => {
    try {
        const { error } = await supabase
            .from("conditional_flow_sessions")
            .update({ is_active: false })
            .eq("platform", platform)
            .eq("contact_number", contactNumber);

        if (error) {
            log.error(`Error ending flow session: ${error.message}`);
            return false;
        }
        return true;
    } catch (error) {
        log.error(`Unexpected error in endFlowSession: ${error instanceof Error ? error.message : String(error)}`);
        return false;
    }
};
