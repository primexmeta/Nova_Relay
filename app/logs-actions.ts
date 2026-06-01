"use server";

import { createClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";

const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
);

// ─── WhatsApp Sending Log ──────────────────────────────────────────────────

export async function getWhatsAppSendingLog(page = 1, pageSize = 50) {
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
 
    const { data, error, count } = await supabase
        .from("whatsapp_sending_log")
        .select(
            `id, status, sent_at, delivered_at, read_at, error_message, message_id, created_at,
             campaign:campaign_id(id, name),
             contact:contact_id(id, phone_number, name)`,
            { count: "exact" }
        )
        .order("created_at", { ascending: false })
        .range(from, to);
 
    if (error) throw new Error(error.message);
    return { rows: data ?? [], total: count ?? 0 };
}

// ─── WhatsApp Automation Log ───────────────────────────────────────────────

export async function getWhatsAppAutomationLog(page = 1, pageSize = 50) {
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    const { data, error, count } = await supabase
        .from("auto_reply_log")
        .select("*", { count: "exact" })
        .eq("platform", "whatsapp")
        .order("sent_at", { ascending: false })
        .range(from, to);

    if (error) throw new Error(error.message);
    return { rows: data ?? [], total: count ?? 0 };
}

// ─── Email Sending Log ─────────────────────────────────────────────────────

export async function getEmailSendingLog(page = 1, pageSize = 50) {
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    const { data, error, count } = await supabase
        .from("email_sending_log")
        .select(
            `id, status, sent_at, error_message, created_at,
             campaign:campaign_id(id, subject),
             contact:contact_id(id, email, company_name)`,
            { count: "exact" }
        )
        .order("created_at", { ascending: false })
        .range(from, to);

    if (error) throw new Error(error.message);
    return { rows: data ?? [], total: count ?? 0 };
}

// ─── Email Automation Log ──────────────────────────────────────────────────

export async function getEmailAutomationLog(page = 1, pageSize = 50) {
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    const { data, error, count } = await supabase
        .from("auto_reply_log")
        .select("*", { count: "exact" })
        .eq("platform", "email")
        .order("sent_at", { ascending: false })
        .range(from, to);

    if (error) throw new Error(error.message);
    return { rows: data ?? [], total: count ?? 0 };
}

// ─── SMS Sending Log ───────────────────────────────────────────────────────

export async function getSmsSendingLog(page = 1, pageSize = 50) {
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
 
    const { data, error, count } = await supabase
        .from("sms_sending_log")
        .select(
            `id, status, sent_at, delivered_at, error_message, message_sid, created_at,
             campaign:campaign_id(id, name),
             contact:contact_id(id, phone_number, company_name)`,
            { count: "exact" }
        )
        .order("created_at", { ascending: false })
        .range(from, to);
 
    if (error) throw new Error(error.message);
    return { rows: data ?? [], total: count ?? 0 };
}

// ─── AI Interaction Log ────────────────────────────────────────────────────

export async function getAiInteractionLog(
    platform: "whatsapp" | "email",
    page = 1,
    pageSize = 50
) {
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    const { data, error, count } = await supabase
        .from("ai_interaction_log")
        .select("*", { count: "exact" })
        .eq("platform", platform)
        .order("created_at", { ascending: false })
        .range(from, to);

    if (error) throw new Error(error.message);
    return { rows: data ?? [], total: count ?? 0 };
}
