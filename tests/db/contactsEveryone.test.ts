/** The Contacts page lists everyone: saved contacts and every phone-contact audience, one row per number. */
import { expect, test } from "vitest";
import { getDb } from "../../lib/db";
import { createAudience } from "../../server/data/src/audiences/audiences";
import { listEveryone } from "../../server/data/src/contacts/everyone";

const db = () => getDb();

test("merges saved contacts and audiences by number, with the audiences each person is in", async () => {
    const aic = await createAudience({ name: "AIC" });
    const test1 = await createAudience({ name: "Test" });
    const groups = await createAudience({ name: "Groups list", is_group: true } as never);
    const aicId = aic.data!.id, testId = test1.data!.id;
    await db().from("whatsapp_contacts").insert({ audience_id: aicId, phone_number: "919811100001", name: "Saved Sam", ai_auto_reply: true });
    await db().from("whatsapp_audience_contacts").insert([
        { audience_id: aicId, phone_number: "919811100001", name: "Sam from AIC" },
        { audience_id: aicId, phone_number: "919811100002", name: "Asha", custom_fields: { email: "asha@aic.example" } },
        { audience_id: testId, phone_number: "+91 98111 00002", name: "Asha T" },
        { audience_id: testId, phone_number: "919811100003", subscription_status: "unsubscribed" },
    ]);
    if (groups.data?.id) await db().from("whatsapp_audience_contacts").insert({ audience_id: groups.data.id, phone_number: "120363000000000009" });

    const everyone = await listEveryone();
    const byPhone = new Map(everyone.map((p) => [p.phone_number, p]));

    const sam = byPhone.get("919811100001")!;
    expect(sam).toMatchObject({ name: "Saved Sam", ai_auto_reply: true });
    expect(sam.contact_id).toBe(sam.id);
    expect(sam.audiences.map((a) => a.name)).toEqual(["AIC"]);

    const asha = byPhone.get("919811100002")!;
    expect(asha.id).toBe("p:919811100002");
    expect(asha.contact_id).toBeNull();
    expect(asha.email).toBe("asha@aic.example");
    expect(asha.audiences.map((a) => a.name).sort()).toEqual(["AIC", "Test"]);

    expect(byPhone.get("919811100003")?.unsubscribed).toBe(true);
    // one row per number
    expect(everyone.filter((p) => p.phone_number === "919811100002")).toHaveLength(1);
});
