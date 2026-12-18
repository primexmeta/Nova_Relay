/** The default "General" audience: made once, filled from chats, the Contacts page, other audiences and the phone. */
import { expect, test } from "vitest";
import type { Client } from "whatsapp-web.js";
import { getDb } from "../../lib/db";
import { createAudience, deleteAudience, listAudiences } from "../../server/data/src/audiences/audiences";
import {
    addToGeneral, ensureGeneralAudience, peopleFromPhone, syncGeneralFromDatabase, syncGeneralFromPhone,
} from "../../server/data/src/audiences/general";

const db = () => getDb();
const generalRows = async () => {
    const id = await ensureGeneralAudience();
    const { data } = await db().from("whatsapp_audience_contacts").select("phone_number, name, company_name, subscription_status, source, custom_fields").eq("audience_id", id!);
    return new Map(((data ?? []) as Record<string, unknown>[]).map((r) => [String(r.phone_number), r]));
};

test("General is made once, listed first and cannot be deleted", async () => {
    await createAudience({ name: "Older list" });
    const [a, b] = await Promise.all([ensureGeneralAudience(), ensureGeneralAudience()]);
    expect(a).toBeTruthy();
    expect(a).toBe(b);
    const { data } = await db().from("whatsapp_audiences").select("id").eq("is_default", true);
    expect((data ?? []).length).toBe(1);
    const list = await listAudiences();
    expect(list.error).toBeUndefined();
    expect(list.data![0]).toMatchObject({ id: a, name: "General", is_default: true });
    const del = await deleteAudience(a!);
    expect(del.error).toBe("invalid_input");
});

test("fills from chats, the Contacts page and other audiences; keeps unsubscribes and your own number out", async () => {
    const general = await ensureGeneralAudience();
    await db().from("whatsapp_connections").upsert({ id: 1, phone_number: "+919800000099" }, { onConflict: "id" });
    await db().from("wa_conversations").insert([
        { channel: "web", chat_id: "919800000011@c.us", phone: "919800000011", push_name: "Riya", business_profile: { email: "riya@shop.example" } },
        { channel: "web", chat_id: "120363000000000001@g.us", is_group: true, name: "Team" },
        { channel: "web", chat_id: "919800000099@c.us", phone: "919800000099", is_self: true },
    ]);
    const other = await createAudience({ name: "VIP" });
    await db().from("whatsapp_audience_contacts").insert([
        { audience_id: other.data!.id, phone_number: "919800000012", name: "Arjun", company_name: "Bloom", subscription_status: "unsubscribed" },
        { audience_id: other.data!.id, phone_number: "919800000011", name: "Riya S", company_name: "Riya's Shop" },
    ]);
    await db().from("whatsapp_contacts").insert({ audience_id: other.data!.id, phone_number: "919800000013", name: "Neha", custom_fields: { email: "neha@mail.example" } });

    await syncGeneralFromDatabase();
    const rows = await generalRows();
    expect(rows.get("919800000011")).toMatchObject({ name: "Riya", company_name: "Riya's Shop", subscription_status: "subscribed", custom_fields: { email: "riya@shop.example" } });
    expect(rows.get("919800000012")).toMatchObject({ name: "Arjun", subscription_status: "unsubscribed" });
    expect(rows.get("919800000013")).toMatchObject({ name: "Neha", custom_fields: { email: "neha@mail.example" } });
    expect(rows.has("919800000099")).toBe(false);
    expect([...rows.keys()].some((p) => p.startsWith("120363"))).toBe(false);

    // a second run adds nothing and never overwrites what is there
    await db().from("whatsapp_audience_contacts").update({ name: "Riya (edited)" }).eq("audience_id", general!).eq("phone_number", "919800000011");
    const again = await syncGeneralFromDatabase();
    expect(again.added).toBe(0);
    expect((await generalRows()).get("919800000011")).toMatchObject({ name: "Riya (edited)" });
});

test("adds the phone's saved WhatsApp contacts, @lid ones by their number, and skips the rest", async () => {
    const contact = (id: string, extra: Record<string, unknown> = {}) => ({ id: { _serialized: id }, number: id.replace(/@.*/, ""), isMyContact: true, isGroup: false, isMe: false, isWAContact: true, ...extra });
    const client = {
        getContacts: async () => [
            contact("919800000021@c.us", { name: "Kabir" }),
            contact("55512345@lid", { pushname: "Meera" }),
            contact("919800000022@c.us", { isMyContact: false, name: "Stranger" }),
            contact("120363000000000002@g.us", { isGroup: true, name: "A group" }),
        ],
        getContactLidAndPhone: async () => [{ lid: "55512345@lid", pn: "919800000023@c.us" }],
    } as unknown as Client;
    const people = await peopleFromPhone(client);
    expect(people.map((p) => [p.phone, p.name])).toEqual([["919800000021", "Kabir"], ["919800000023", "Meera"]]);
    await syncGeneralFromPhone(client);
    const rows = await generalRows();
    expect(rows.get("919800000021")).toMatchObject({ name: "Kabir", source: "whatsapp_contacts" });
    expect(rows.get("919800000023")).toMatchObject({ name: "Meera" });
    expect(rows.has("919800000022")).toBe(false);
});

test("bad numbers are ignored", async () => {
    const r = await addToGeneral([{ phone: "12", source: "test" }, { phone: "not a number", source: "test" }]);
    expect(r).toEqual({ added: 0, updated: 0 });
});
