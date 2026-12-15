import { getDb } from "../../../../lib/db";
import { okResult, errResult, type ServiceResult } from "../../../config/src/apiResult";

// One opt-out rule (F25, D16). A number is opted out when it replied STOP (opted_out_contacts) or was unsubscribed
// in an audience (whatsapp_audience_contacts.subscription_status). Groups are exempt.

/** "+91 98765-43210", "919876543210@c.us" -> "919876543210"; "" when there are no digits. Group ids return "". */
export const phoneDigits = (value: string): string => {
    const raw = String(value ?? "").trim();
    if (!raw) return "";
    // only phone JIDs carry a phone number (@lid, @g.us and others do not)
    if (raw.includes("@") && !/@(c\.us|s\.whatsapp\.net)$/.test(raw)) return "";
    const local = raw.includes("@") ? raw.split("@")[0]! : raw;
    return local.replace(/\D/g, "");
};

/** The form opt-outs are stored in: "<digits>@c.us". A @lid or other JID is kept as given. */
export const optOutKey = (value: string): string => {
    const raw = String(value ?? "").trim();
    if (raw.includes("@") && !raw.endsWith("@c.us")) return raw;
    const digits = phoneDigits(raw);
    return digits ? `${digits}@c.us` : raw;
};

const isGroupId = (value: string): boolean => String(value ?? "").trim().endsWith("@g.us");

export interface OptOutStatus {
    contact: string;
    opted_out: boolean;
    /** why: "stop_reply" (opted_out_contacts) or "unsubscribed" (an audience contact) */
    reasons: string[];
}

/** Is this number opted out on either list. Never throws; a read error counts as not opted out but is returned. */
export const checkOptOut = async (contact: string): Promise<ServiceResult<OptOutStatus>> => {
    const raw = String(contact ?? "").trim();
    if (!raw) return errResult("invalid_input", "contact is required");
    if (isGroupId(raw)) return okResult({ contact: raw, opted_out: false, reasons: [] });

    const db = getDb();
    const digits = phoneDigits(raw);
    const keys = [...new Set([raw, optOutKey(raw)])];
    const reasons: string[] = [];

    const stop = await db.from("opted_out_contacts").select("id").eq("platform", "whatsapp").in("contact_identifier", keys).limit(1);
    if (stop.error) return errResult("internal", stop.error.message);
    if ((stop.data ?? []).length) reasons.push("stop_reply");

    if (digits) {
        const unsub = await db
            .from("whatsapp_audience_contacts")
            .select("id")
            .in("phone_number", [digits, `+${digits}`])
            .eq("subscription_status", "unsubscribed")
            .limit(1);
        if (unsub.error) return errResult("internal", unsub.error.message);
        if ((unsub.data ?? []).length) reasons.push("unsubscribed");
    }
    return okResult({ contact: optOutKey(raw), opted_out: reasons.length > 0, reasons });
};

/** true when the number must not get one-to-one messages. Read errors count as not opted out. */
export const isOptedOut = async (contact: string): Promise<boolean> => {
    const result = await checkOptOut(contact);
    return Boolean(result.data?.opted_out);
};

/** Add a number to the STOP list (opted_out_contacts), stored as "<digits>@c.us". */
export const markOptedOut = async (contact: string): Promise<ServiceResult<{ contact: string; opted_out: true }>> => {
    const raw = String(contact ?? "").trim();
    if (!raw) return errResult("invalid_input", "contact is required");
    if (isGroupId(raw)) return errResult("invalid_input", "Groups cannot be opted out; opt-out is for one-to-one numbers");
    const key = optOutKey(raw);
    if (!key.includes("@") && !phoneDigits(key)) return errResult("invalid_input", "contact must be a phone number or a WhatsApp id");
    const { error } = await getDb()
        .from("opted_out_contacts")
        .upsert({ platform: "whatsapp", contact_identifier: key }, { onConflict: "platform,contact_identifier" });
    if (error) return errResult("internal", error.message);
    return okResult({ contact: key, opted_out: true });
};

/** Digits of every number on the STOP list, for filtering many contacts at once. */
export const optedOutDigits = async (): Promise<ServiceResult<Set<string>>> => {
    const { data, error } = await getDb().from("opted_out_contacts").select("contact_identifier").eq("platform", "whatsapp");
    if (error) return errResult("internal", error.message);
    const set = new Set<string>();
    for (const row of (data ?? []) as { contact_identifier: string }[]) {
        const d = phoneDigits(row.contact_identifier);
        if (d) set.add(d);
    }
    return okResult(set);
};
