import { db } from "../../../config";
import { log } from "../../../config";

export interface ConditionalFlowStep {
    id: string;
    message: string;
    options: Array<{
        match: string[];
        next_step: string | null;
    }>;
    fallback_step: string | null;
}

export interface ConditionalFlow {
    id: string;
    platform: "whatsapp";
    name: string;
    description: string | null;
    is_active: boolean;
    trigger_keywords: string[];
    steps: ConditionalFlowStep[];
    created_at: string;
    updated_at: string;
}

export const getConditionalFlows = async (
    platform: "whatsapp"
): Promise<ConditionalFlow[]> => {
    try {
        const { data, error } = await db
            .from("conditional_flows")
            .select("*")
            .eq("platform", platform)
            .order("created_at", { ascending: false });

        if (error) {
            log.error(`Error fetching conditional flows: ${error.message}`);
            return [];
        }
        return data ?? [];
    } catch (error) {
        log.error(`Unexpected error in getConditionalFlows: ${error instanceof Error ? error.message : String(error)}`);
        return [];
    }
};

export const upsertConditionalFlow = async (
    platform: "whatsapp",
    payload: Partial<Omit<ConditionalFlow, "id" | "created_at" | "updated_at">> & { id?: string }
): Promise<ConditionalFlow | null> => {
    try {
        const isUpdate = !!payload.id;
        const { data, error } = isUpdate
            ? await db
                .from("conditional_flows")
                .update({ ...payload, updated_at: new Date().toISOString() })
                .eq("id", payload.id!)
                .select()
                .single()
            : await db
                .from("conditional_flows")
                .insert({ platform, ...payload })
                .select()
                .single();

        if (error) {
            log.error(`Error upserting conditional flow: ${error.message}`);
            return null;
        }
        return data;
    } catch (error) {
        log.error(`Unexpected error in upsertConditionalFlow: ${error instanceof Error ? error.message : String(error)}`);
        return null;
    }
};

export const deleteConditionalFlow = async (id: string): Promise<boolean> => {
    try {
        const { error } = await db.from("conditional_flows").delete().eq("id", id);
        if (error) {
            log.error(`Error deleting conditional flow: ${error.message}`);
            return false;
        }
        return true;
    } catch (error) {
        log.error(`Unexpected error in deleteConditionalFlow: ${error instanceof Error ? error.message : String(error)}`);
        return false;
    }
};
