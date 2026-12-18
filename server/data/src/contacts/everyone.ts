import { getDb } from "../../../../lib/db";
import { normalizePhone } from "../audiences/audiences";
import { getChatAiMany } from "../chatAi/chatAi";

// The Contacts page: everyone this app knows by phone number. The saved contacts (whatsapp_contacts, with their AI
// reply switch) and every person in every phone-contact audience (General, imports, lists made on Contacts),
// merged into one row per number with the audiences that person is in.

export interface PersonRow {
    /** the saved contact's id, or "p:<digits>" for someone only in audiences */
    id: string;
    /** whatsapp_contacts id, when this number is a saved contact */
    contact_id: string | null;
    phone_number: string;
    name: string | null;
    email: string | null;
    company_name: string | null;
    audiences: { id: string; name: string; is_default: boolean }[];
    /** bot replies (AI, FAQ, flows) answer this person: on unless turned off for them (ai_chat_settings) */
    ai_auto_reply: boolean;
    /** bots are paused for this person because someone replied, until this time */
    ai_paused_until: string | null;
    /** unsubscribed in any audience */
    unsubscribed: boolean;
    created_at: string | null;
}

type Row = Record<string, unknown>;
const PAGE = 1000;
const text = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const fields = (v: unknown): Row => {
    if (v && typeof v === "object" && !Array.isArray(v)) return v as Row;
    if (typeof v === "string") {
        try {
            const parsed = JSON.parse(v);
            return parsed && typeof parsed === "object" ? (parsed as Row) : {};
        } catch {
            return {};
        }
    }
    return {};
};
const keyOf = (phone: unknown): string => {
    const raw = String(phone ?? "");
    return normalizePhone(raw) ?? raw.replace(/\D/g, "");
};
const earlier = (a: string | null, b: string | null) => (!a ? b : !b ? a : a < b ? a : b);

async function readAll(table: string, columns: string): Promise<Row[]> {
    const out: Row[] = [];
    for (let from = 0; ; from += PAGE) {
        const { data, error } = await getDb().from(table).select(columns).order("id", { ascending: true }).range(from, from + PAGE - 1);
        if (error) throw new Error(error.message);
        const rows = (data ?? []) as Row[];
        out.push(...rows);
        if (rows.length < PAGE) break;
    }
    return out;
}

/** Everyone, newest first. */
export async function listEveryone(): Promise<PersonRow[]> {
    const audiences = await readAll("whatsapp_audiences", "id, name, is_group, is_default");
    const contactAudiences = new Map<string, { id: string; name: string; is_default: boolean }>();
    for (const a of audiences) {
        if (a.is_group === true || a.is_group === 1) continue;
        contactAudiences.set(String(a.id), { id: String(a.id), name: text(a.name) ?? "Audience", is_default: a.is_default === true || a.is_default === 1 });
    }

    const people = new Map<string, PersonRow>();
    const person = (phone: unknown): PersonRow | null => {
        const key = keyOf(phone);
        if (!key) return null;
        let p = people.get(key);
        if (!p) {
            p = { id: `p:${key}`, contact_id: null, phone_number: key, name: null, email: null, company_name: null, audiences: [], ai_auto_reply: true, ai_paused_until: null, unsubscribed: false, created_at: null };
            people.set(key, p);
        }
        return p;
    };

    // saved contacts first: their names and AI switch win
    for (const r of await readAll("whatsapp_contacts", "id, phone_number, name, ai_auto_reply, custom_fields, created_at")) {
        const p = person(r.phone_number);
        if (!p) continue;
        if (!p.contact_id) {
            p.contact_id = String(r.id);
            p.id = String(r.id);
        }
        p.name ??= text(r.name);
        p.email ??= text(fields(r.custom_fields).email);
        p.created_at = earlier(p.created_at, text(r.created_at));
    }

    if (contactAudiences.size) {
        const rows = await readAll(
            "whatsapp_audience_contacts",
            "audience_id, phone_number, name, company_name, subscription_status, custom_fields, created_at",
        );
        for (const r of rows) {
            const audience = contactAudiences.get(String(r.audience_id));
            if (!audience) continue;
            const p = person(r.phone_number);
            if (!p) continue;
            if (!p.audiences.some((a) => a.id === audience.id)) p.audiences.push(audience);
            p.name ??= text(r.name);
            p.company_name ??= text(r.company_name);
            p.email ??= text(fields(r.custom_fields).email);
            if (r.subscription_status === "unsubscribed") p.unsubscribed = true;
            p.created_at = earlier(p.created_at, text(r.created_at));
        }
    }

    const list = [...people.values()];
    const ai = await getChatAiMany(list.map((p) => p.phone_number));
    for (const p of list) {
        const state = ai.get(p.phone_number);
        p.ai_auto_reply = state?.state !== "off";
        p.ai_paused_until = state?.paused_until ?? null;
    }
    for (const p of list) p.audiences.sort((a, b) => Number(b.is_default) - Number(a.is_default) || a.name.localeCompare(b.name));
    return list.sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""));
}
