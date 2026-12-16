import type { Client } from "whatsapp-web.js";
import { groupInfo } from "../lib/group-admins";

// WhatsApp now addresses many group members by a private "@lid" id instead of their
// phone ("@c.us"). The same person can show up as either, depending on the group and
// the event (message author, participant list, join notification). These helpers give
// every known form of an id, so admin, whitelist and excluded-number checks work for both.

const cache = new Map<string, string[]>();
const MAX_CACHE = 5000;

/** The id plus its other form (@lid ↔ @c.us) when WhatsApp knows it. Never throws. */
export const idFormsOf = async (client: Client, id: string): Promise<string[]> => {
    if (!id || !/@(c\.us|lid)$/.test(id)) return id ? [id] : [];
    const hit = cache.get(id);
    if (hit) return hit;
    let forms = [id];
    try {
        const lookup = (client as Partial<Pick<Client, "getContactLidAndPhone">>).getContactLidAndPhone;
        if (typeof lookup === "function") {
            const [r] = await lookup.call(client, [id]);
            forms = Array.from(new Set([id, r?.lid, r?.pn].filter((x): x is string => typeof x === "string" && !!x)));
        }
    } catch {
        // not resolvable right now: only the id itself; not cached, so it is tried again later
        return forms;
    }
    if (cache.size >= MAX_CACHE) cache.clear();
    for (const f of forms) cache.set(f, forms);
    return forms;
};

/** The phone-number form ("91987…") of an id when known, else null. */
export const phoneFormOf = (forms: string[]): string | null => {
    const pn = forms.find((f) => f.endsWith("@c.us"));
    return pn ? pn.split("@")[0]! : null;
};

/** Is any form of `id` in `set`? */
export const hasAnyForm = async (client: Client, set: Set<string>, id: string): Promise<boolean> => {
    if (set.has(id)) return true;
    if (!set.size) return false;
    return (await idFormsOf(client, id)).some((f) => set.has(f));
};

/** Every form of the linked number's own id. */
export const botIdForms = async (client: Client): Promise<string[]> => {
    const own = client.info?.wid?._serialized;
    return own ? idFormsOf(client, own) : [];
};

/** Test hook. */
export const clearIdFormCache = () => cache.clear();

/** Is the linked number an admin of the group (in either id form)? */
export const isBotAdmin = async (client: Client, info: { admins: Set<string>; botIsAdmin: boolean }): Promise<boolean> =>
    info.botIsAdmin || (await botIdForms(client)).some((f) => info.admins.has(f));

/**
 * Whether the linked number can delete / remove in each group. Like botAdminStatus in
 * lib/group-admins.ts, but also matches the number's "@lid" form in groups that use it.
 */
export const botAdminStatusAnyForm = async (client: Client | null, groups: Array<{ id: string; name: string }>) =>
    Promise.all(groups.map(async (g) => {
        if (!client) return { id: g.id, name: g.name, bot_is_admin: null as boolean | null };
        const info = await groupInfo(client, g.id, true).catch(() => null);
        return { id: g.id, name: info?.name ?? g.name, bot_is_admin: info ? await isBotAdmin(client, info) : null };
    }));
