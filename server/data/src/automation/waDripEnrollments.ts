import { db } from "../../../config";
import { log } from "../../../config";

export interface WaDripEnrollment {
    id: string;
    chat_id: string;
    contact_name: string | null;
    current_step: number;
    next_send_at: string;
    status: "active" | "completed" | "stopped";
    enrolled_at: string;
    updated_at: string;
}

export const getDripEnrollment = async (chatId: string): Promise<WaDripEnrollment | null> => {
    const { data, error } = await db.from("wa_drip_enrollments").select("*").eq("chat_id", chatId).maybeSingle();
    if (error) {
        log.error(`Failed to fetch drip enrollment for ${chatId}: ${error.message}`);
        return null;
    }
    return data as WaDripEnrollment | null;
};

export const enrollInDrip = async (chatId: string, contactName: string | null, firstStepDelayHours: number): Promise<void> => {
    const { error } = await db.from("wa_drip_enrollments").insert({
        chat_id: chatId,
        contact_name: contactName,
        current_step: 0,
        next_send_at: new Date(Date.now() + firstStepDelayHours * 3_600_000).toISOString(),
        status: "active",
    });
    if (error) log.error(`Failed to enroll ${chatId} in drip: ${error.message}`);
};

export const getDueDripEnrollments = async (now: string): Promise<WaDripEnrollment[]> => {
    const { data, error } = await db.from("wa_drip_enrollments").select("*").eq("status", "active").lte("next_send_at", now).order("next_send_at").limit(50);
    if (error) {
        log.error(`Failed to fetch due drip enrollments: ${error.message}`);
        return [];
    }
    return (data ?? []) as WaDripEnrollment[];
};

export const advanceDripEnrollment = async (id: string, nextStep: number, nextSendAt: string | null): Promise<void> => {
    const { error } = await db.from("wa_drip_enrollments").update({
        current_step: nextStep,
        next_send_at: nextSendAt ?? new Date("2999-01-01").toISOString(), // a sent-but-not-completed row still needs a value; completed rows are filtered by status anyway
        status: nextSendAt ? "active" : "completed",
        updated_at: new Date().toISOString(),
    }).eq("id", id);
    if (error) log.error(`Failed to advance drip enrollment ${id}: ${error.message}`);
};

export const stopDripEnrollment = async (chatId: string): Promise<void> => {
    const { error } = await db.from("wa_drip_enrollments").update({ status: "stopped", updated_at: new Date().toISOString() }).eq("chat_id", chatId);
    if (error) log.error(`Failed to stop drip enrollment for ${chatId}: ${error.message}`);
};

export const getDripEnrollments = async (limit = 50): Promise<WaDripEnrollment[]> => {
    const { data, error } = await db.from("wa_drip_enrollments").select("*").order("enrolled_at", { ascending: false }).limit(limit);
    if (error) {
        log.error(`Failed to fetch wa_drip_enrollments: ${error.message}`);
        return [];
    }
    return (data ?? []) as WaDripEnrollment[];
};
