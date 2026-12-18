import type { Client } from "whatsapp-web.js";
import { getDb } from "../../../../lib/db";
import { log } from "../../../config/src/logger";
import { normalizePhone } from "./audiences";

// The default "General" audience: everyone on this WhatsApp, kept up to date without anyone adding them.
//
// It is made on every install the first time the app starts (whatsapp_audiences.is_default), and fills from
//   - the people in the phone's address book who use WhatsApp, when the number links and every 6 hours after;
//   - every person who has a chat (wa_conversations), at once when a new one starts;
//   - the Contacts page and every other contact audience, on start and every 15 minutes.
// It only adds people and fills in blanks (name, company, email): what the owner typed is never overwritten, and
// someone who unsubscribed from any audience comes in unsubscribed. It cannot be deleted; people in it can.

export const GENERAL_NAME = "General";
const GENERAL_DESCRIPTION = "Everyone on your WhatsApp: saved contacts, people you chat with and every other audience. Fills in by itself.";

export interface GeneralPerson {
    phone: string;
    name?: string | null;
    company?: string | null;
    email?: string | null;
    source: string;
}

type Row = Record<string, unknown>;
const CHUNK = 200;

let generalId: string | null = null;
let pending: Promise<string | null> | null = null;

const emailOf = (v: unknown): string | null => {
    const s = typeof v === "string" ? v.trim() : "";
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : null;
};
const textOf = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const fieldsOf = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** The General audience's id, made the first time it is needed. Null only when the database fails. */
export const ensureGeneralAudience = (): Promise<string | null> => {
    if (generalId) return Promise.resolve(generalId);
    pending ??= (async () => {
        const db = getDb();
        const { data, error } = await db.from("whatsapp_audiences").select("id").eq("is_default", true).order("created_at", { ascending: true }).limit(1);
        if (error) {
            log.warning(`[General] could not read audiences: ${error.message}`);
            return null;
        }
        const found = (data ?? []) as { id: string }[];
        if (found[0]) return (generalId = found[0].id);
        const made = await db
            .from("whatsapp_audiences")
            .insert({ name: GENERAL_NAME, description: GENERAL_DESCRIPTION, is_group: false, is_default: true })
            .select("id")
            .single();
        if (made.error || !made.data) {
            log.warning(`[General] could not create the General audience: ${made.error?.message ?? "no row"}`);
            return null;
        }
        log.success('Created the "General" audience');
        return (generalId = (made.data as { id: string }).id);
    })().finally(() => {
        pending = null;
    });
    return pending;
};

/** For tests: forget the cached id. */
export const resetGeneralCache = () => {
    generalId = null;
};

/** Is this the General audience? */
export const isGeneralAudience = async (id: string): Promise<boolean> => {
    const { data } = await getDb().from("whatsapp_audiences").select("is_default").eq("id", id).maybeSingle();
    return Boolean((data as { is_default?: unknown } | null)?.is_default);
};

/**
 * Adds people to General. New numbers are inserted; for numbers already there only empty name, company and email are
 * filled. Returns how many were added and how many got details.
 */
export const addToGeneral = async (people: GeneralPerson[]): Promise<{ added: number; updated: number }> => {
    const result = { added: 0, updated: 0 };
    const audienceId = await ensureGeneralAudience();
    if (!audienceId || !people.length) return result;

    // one entry per number, details merged
    const byPhone = new Map<string, GeneralPerson>();
    for (const p of people) {
        const phone = normalizePhone(p.phone);
        if (!phone) continue;
        const had = byPhone.get(phone);
        byPhone.set(phone, {
            phone,
            source: had?.source ?? p.source,
            name: had?.name || textOf(p.name),
            company: had?.company || textOf(p.company),
            email: had?.email || emailOf(p.email),
        });
    }
    const db = getDb();
    // never your own number
    const { data: conn } = await db.from("whatsapp_connections").select("phone_number").eq("id", 1).maybeSingle();
    const mine = normalizePhone(String((conn as { phone_number?: string } | null)?.phone_number ?? ""));
    if (mine) byPhone.delete(mine);
    const phones = [...byPhone.keys()];

    for (let i = 0; i < phones.length; i += CHUNK) {
        const chunk = phones.slice(i, i + CHUNK);
        const [{ data: inGeneral, error }, { data: unsubscribed }] = await Promise.all([
            db.from("whatsapp_audience_contacts").select("id, phone_number, name, company_name, custom_fields").eq("audience_id", audienceId).in("phone_number", chunk),
            db.from("whatsapp_audience_contacts").select("phone_number").in("phone_number", chunk).eq("subscription_status", "unsubscribed"),
        ]);
        if (error) {
            log.warning(`[General] could not read its contacts: ${error.message}`);
            return result;
        }
        const existing = new Map(((inGeneral ?? []) as Row[]).map((r) => [String(r.phone_number), r]));
        const stopped = new Set(((unsubscribed ?? []) as Row[]).map((r) => String(r.phone_number)));

        const fresh = chunk
            .filter((phone) => !existing.has(phone))
            .map((phone) => {
                const p = byPhone.get(phone)!;
                return {
                    audience_id: audienceId,
                    phone_number: phone,
                    name: p.name ?? null,
                    company_name: p.company ?? null,
                    source: p.source,
                    subscription_status: stopped.has(phone) ? "unsubscribed" : "subscribed",
                    custom_fields: p.email ? { email: p.email } : null,
                };
            });
        if (fresh.length) {
            const { data: inserted, error: insertError } = await db
                .from("whatsapp_audience_contacts")
                .upsert(fresh, { onConflict: "audience_id,phone_number", ignoreDuplicates: true })
                .select("id");
            if (insertError) {
                if (/foreign key|FOREIGN KEY/.test(insertError.message)) generalId = null; // the row went away; make it again next time
                log.warning(`[General] could not add contacts: ${insertError.message}`);
                return result;
            }
            result.added += (inserted ?? []).length;
        }

        // fill blanks on people already there
        for (const [phone, row] of existing) {
            const p = byPhone.get(phone)!;
            const fields = fieldsOf(row.custom_fields);
            const patch: Row = {};
            if (!textOf(row.name) && p.name) patch.name = p.name;
            if (!textOf(row.company_name) && p.company) patch.company_name = p.company;
            if (!emailOf(fields.email) && p.email) patch.custom_fields = { ...fields, email: p.email };
            if (!Object.keys(patch).length) continue;
            const { error: updateError } = await db.from("whatsapp_audience_contacts").update(patch).eq("id", String(row.id));
            if (!updateError) result.updated++;
        }
    }
    return result;
};

/** Everyone the database already knows: chats, the Contacts page and every other contact audience. */
export const peopleFromDatabase = async (): Promise<GeneralPerson[]> => {
    const db = getDb();
    const audienceId = await ensureGeneralAudience();
    const people: GeneralPerson[] = [];
    const page = 1000;

    for (let from = 0; ; from += page) {
        const { data, error } = await db.from("wa_conversations")
            .select("phone, name, custom_name, push_name, business_profile")
            .eq("is_group", false).eq("is_self", false).not("phone", "is", null)
            .order("id", { ascending: true }).range(from, from + page - 1);
        if (error) break;
        const rows = (data ?? []) as Row[];
        for (const r of rows) {
            people.push({
                phone: String(r.phone),
                name: textOf(r.custom_name) || textOf(r.name) || textOf(r.push_name),
                email: emailOf(fieldsOf(r.business_profile).email),
                source: "whatsapp_chat",
            });
        }
        if (rows.length < page) break;
    }

    for (let from = 0; ; from += page) {
        const { data, error } = await db.from("whatsapp_contacts").select("phone_number, name, custom_fields").order("id", { ascending: true }).range(from, from + page - 1);
        if (error) break;
        const rows = (data ?? []) as Row[];
        for (const r of rows) {
            people.push({ phone: String(r.phone_number), name: textOf(r.name), email: emailOf(fieldsOf(r.custom_fields).email), source: "contacts_page" });
        }
        if (rows.length < page) break;
    }

    for (let from = 0; ; from += page) {
        let q = db.from("whatsapp_audience_contacts").select("phone_number, name, company_name, custom_fields");
        if (audienceId) q = q.neq("audience_id", audienceId);
        const { data, error } = await q.order("id", { ascending: true }).range(from, from + page - 1);
        if (error) break;
        const rows = (data ?? []) as Row[];
        for (const r of rows) {
            people.push({
                phone: String(r.phone_number),
                name: textOf(r.name),
                company: textOf(r.company_name),
                email: emailOf(fieldsOf(r.custom_fields).email),
                source: "audience",
            });
        }
        if (rows.length < page) break;
    }
    return people;
};

/** Saved contacts on the linked phone that use WhatsApp (not groups, not you, not businesses you never saved). */
export const peopleFromPhone = async (client: Client): Promise<GeneralPerson[]> => {
    const contacts = await client.getContacts();
    const saved = contacts.filter((c) => c.isMyContact && !c.isGroup && !c.isMe && c.isWAContact !== false);
    // numbers for contacts WhatsApp only knows by a private @lid id
    const phoneOf = new Map<string, string>();
    const lids = saved.map((c) => c.id._serialized).filter((id) => id.endsWith("@lid"));
    for (let i = 0; i < lids.length; i += 100) {
        try {
            const pairs = await client.getContactLidAndPhone(lids.slice(i, i + 100));
            for (const p of pairs) if (p?.lid && p?.pn) phoneOf.set(p.lid, p.pn);
        } catch {
            /* those contacts are skipped */
        }
    }
    const people: GeneralPerson[] = [];
    for (const c of saved) {
        const id = c.id._serialized;
        const phone = id.endsWith("@c.us") ? c.number || id.replace(/@.*/, "") : phoneOf.get(id)?.replace(/@.*/, "");
        if (!phone) continue;
        people.push({ phone, name: textOf(c.name) || textOf(c.pushname) || textOf(c.shortName), source: "whatsapp_contacts" });
    }
    return people;
};

/** Fill General from the database. */
export const syncGeneralFromDatabase = async (): Promise<{ added: number; updated: number }> => {
    const r = await addToGeneral(await peopleFromDatabase());
    if (r.added || r.updated) log.info(`[General] ${r.added} added, ${r.updated} updated from chats, contacts and audiences`);
    return r;
};

/** Fill General from the phone's address book and then the database. */
export const syncGeneralFromPhone = async (client: Client): Promise<{ added: number; updated: number }> => {
    const people = await peopleFromPhone(client).catch((e) => {
        log.warning(`[General] could not read the phone's contacts: ${e instanceof Error ? e.message : e}`);
        return [] as GeneralPerson[];
    });
    const phone = await addToGeneral(people);
    if (phone.added || phone.updated) log.info(`[General] ${phone.added} added, ${phone.updated} updated from the phone's contacts`);
    const fromDb = await syncGeneralFromDatabase();
    return { added: phone.added + fromDb.added, updated: phone.updated + fromDb.updated };
};

/** A new chat: add the person at once, once per number while the app runs. */
const seen = new Set<string>();
export const addChatToGeneral = (phone: string | null | undefined, name?: string | null): void => {
    const digits = phone ? normalizePhone(phone) : null;
    if (!digits || seen.has(digits)) return;
    seen.add(digits);
    void addToGeneral([{ phone: digits, name, source: "whatsapp_chat" }]).catch(() => seen.delete(digits));
};

let timers: NodeJS.Timeout[] = [];
/**
 * Makes General and keeps it filled: from the database now and every 15 minutes, and from the phone's address
 * book every 6 hours while WhatsApp is linked (the WhatsApp "ready" handler also runs it right after linking).
 */
export const startGeneralSync = (getClient: () => Client | null): void => {
    for (const t of timers) clearInterval(t);
    void syncGeneralFromDatabase().catch(() => undefined);
    timers = [
        setInterval(() => void syncGeneralFromDatabase().catch(() => undefined), 15 * 60_000),
        setInterval(() => {
            const client = getClient();
            if (client) void syncGeneralFromPhone(client).catch(() => undefined);
        }, 6 * 60 * 60_000),
    ];
    for (const t of timers) t.unref?.();
};
