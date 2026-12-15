/**
 * D15: whatsapp_audience_contacts.phone_number is unique per audience, not across all audiences.
 * Builds a database the way an older install had it (phone_number UNIQUE), opens it with lib/db so the start-up
 * migration runs, and checks the rows and the campaign sending log survive the table rebuild.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, expect, test } from "vitest";
import { schemaStatements } from "../../lib/db/ddl";
import { loadSqlite } from "../../lib/db/driver";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mkt-d15-"));
process.env.DATA_DIR = dir;
delete process.env.DATABASE_URL;

const NEW_INDEXES = ["whatsapp_audience_contacts_audience_phone_key", "whatsapp_audience_contacts_phone_idx", "whatsapp_audience_contacts_unsub_idx"];

// the old schema: today's statements with the old column constraint put back and the new indexes left out
const legacy = new (loadSqlite().DatabaseSync)(path.join(dir, "marketing.db"));
for (const s of schemaStatements("sqlite")) {
    if (NEW_INDEXES.some((n) => s.includes(`"${n}"`))) continue;
    legacy.exec(s.includes('CREATE TABLE IF NOT EXISTS "whatsapp_audience_contacts"') ? s.replace('"phone_number" TEXT NOT NULL,', '"phone_number" TEXT NOT NULL UNIQUE,') : s);
}
legacy.exec(`
    INSERT INTO whatsapp_audiences (id, name) VALUES ('a1', 'One'), ('a2', 'Two');
    INSERT INTO whatsapp_audience_contacts (id, audience_id, phone_number, name) VALUES ('c1', 'a1', '+919800000001', 'Asha');
    INSERT INTO whatsapp_templates (id, name, message_body) VALUES ('t1', 'Hello', 'Hi');
    INSERT INTO whatsapp_campaigns (id, name, status, audience_id, template_id) VALUES ('k1', 'Camp', 'completed', 'a1', 't1');
    INSERT INTO whatsapp_sending_log (id, campaign_id, contact_id, status) VALUES ('s1', 'k1', 'c1', 'sent');
`);
const before = String((legacy.prepare("SELECT sql FROM sqlite_master WHERE name = 'whatsapp_audience_contacts'").get() as { sql: string }).sql);
legacy.close();

afterAll(async () => {
    const { getDriver } = await import("../../lib/db");
    await (await getDriver()).close();
    fs.rmSync(dir, { recursive: true, force: true });
});

test("an old database is migrated: same number allowed in two audiences, never twice in one", async () => {
    expect(before).toMatch(/"phone_number" TEXT NOT NULL UNIQUE/);
    const { getDb, getDriver } = await import("../../lib/db");
    const db = getDb();

    // the migration ran on open; the constraint is gone and the rows (and the sending log) are kept
    const d = await getDriver();
    const [after] = await d.all("SELECT sql FROM sqlite_master WHERE name = 'whatsapp_audience_contacts'");
    expect(String(after!.sql)).not.toMatch(/UNIQUE/);
    const { data: contacts } = await db.from("whatsapp_audience_contacts").select("id, audience_id, phone_number, name");
    expect(contacts).toEqual([{ id: "c1", audience_id: "a1", phone_number: "+919800000001", name: "Asha" }]);
    const { data: log } = await db.from("whatsapp_sending_log").select("id, contact_id, status");
    expect(log).toEqual([{ id: "s1", contact_id: "c1", status: "sent" }]);
    const [fk] = await d.all("PRAGMA foreign_key_check");
    expect(fk).toBeUndefined();

    // same number, other audience: fine
    const other = await db.from("whatsapp_audience_contacts").insert({ audience_id: "a2", phone_number: "+919800000001" }).select().single();
    expect(other.error).toBeNull();
    // same number, same audience: refused
    const dup = await db.from("whatsapp_audience_contacts").insert({ audience_id: "a1", phone_number: "+919800000001" });
    expect(dup.error?.code).toBe("23505");
    // the CSV import upsert targets (audience_id, phone_number)
    const up = await db.from("whatsapp_audience_contacts").upsert({ audience_id: "a1", phone_number: "+919800000001", name: "Asha K" }, { onConflict: "audience_id,phone_number" }).select();
    expect(up.error).toBeNull();
    const { data: a1 } = await db.from("whatsapp_audience_contacts").select("name").eq("audience_id", "a1");
    expect(a1).toEqual([{ name: "Asha K" }]);

    // deleting the contact still cascades to its sending log (foreign keys back on)
    await db.from("whatsapp_audience_contacts").delete().eq("id", "c1");
    const { data: logAfter } = await db.from("whatsapp_sending_log").select("id");
    expect(logAfter).toEqual([]);
});
