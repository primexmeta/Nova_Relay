import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { TABLES } from "./schema"

// A fresh SQLite database in a temporary folder, created exactly as a new install creates it.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mkt-db-"))
process.env.DATA_DIR = dir
delete process.env.DATABASE_URL

const load = async () => (await import("./index")).getDb()

describe("schema rules", () => {
    it("every table has a description", () => {
        for (const t of TABLES) expect(t.comment.length, t.name).toBeGreaterThan(20)
    })
    it("every foreign key is indexed (the first column of an index, primary key or unique)", () => {
        for (const t of TABLES) {
            const leading = new Set<string>([
                ...(t.indexes ?? []).map((i) => i.columns[0]!.split(" ")[0]!),
                ...(t.uniques ?? []).map((u) => u[0]!),
                ...(t.primaryKey ? [t.primaryKey[0]!] : []),
                ...Object.entries(t.columns).filter(([, c]) => c.unique || c.pk).map(([k]) => k),
            ])
            for (const [k, c] of Object.entries(t.columns)) if (c.references) expect(leading.has(k), `${t.name}.${k}`).toBe(true)
        }
    })
})

describe("database (SQLite)", () => {
    let db: Awaited<ReturnType<typeof load>>
    beforeAll(async () => { db = await load() })
    afterAll(async () => {
        const { getDriver } = await import("./index")
        await (await getDriver()).close()
        fs.rmSync(dir, { recursive: true, force: true })
    })

    it("creates the file and the starting rows", async () => {
        const { data, error } = await db.from("whatsapp_api_settings").select("phone_secret, cooldown_min_seconds").single()
        expect(fs.existsSync(path.join(dir, "marketing.db"))).toBe(true)
        expect(error).toBeNull()
        expect(data.phone_secret).toMatch(/^[0-9a-f]{32}$/)
        expect(data.cooldown_min_seconds).toBe(2)
        const { data: conn } = await db.from("whatsapp_connections").select("*").maybeSingle()
        expect(conn).toMatchObject({ id: 1, status: "off", desired: true })
    })

    it("inserts, converts types, filters and orders", async () => {
        const { data: conv, error } = await db.from("wa_conversations").insert({ chat_id: "111@c.us", name: "Asha", labels: ["vip"], business_profile: { a: 1 } }).select().single()
        expect(error).toBeNull()
        expect(conv.id).toMatch(/^[0-9a-f-]{36}$/)
        expect(conv.labels).toEqual(["vip"])
        expect(conv.business_profile).toEqual({ a: 1 })
        expect(conv.pinned).toBe(false)
        await db.from("wa_conversations").insert([{ chat_id: "222@c.us", pinned: true }, { chat_id: "333@g.us", is_group: true }])
        const { data: pinned } = await db.from("wa_conversations").select("chat_id").eq("pinned", true)
        expect(pinned).toEqual([{ chat_id: "222@c.us" }])
        const { data: some, count } = await db.from("wa_conversations").select("chat_id", { count: "exact" }).in("chat_id", ["111@c.us", "333@g.us"]).order("chat_id", { ascending: false })
        expect(count).toBe(2)
        expect(some.map((r: { chat_id: string }) => r.chat_id)).toEqual(["333@g.us", "111@c.us"])
        const { data: either } = await db.from("wa_conversations").select("chat_id").or("chat_id.eq.111@c.us,is_group.is.true").order("chat_id")
        expect(either).toHaveLength(2)
        const { data: lists } = await db.from("wa_conversations").select("chat_id").contains("labels", ["vip"])
        expect(lists).toEqual([{ chat_id: "111@c.us" }])
        const { data: none, error: e2 } = await db.from("wa_conversations").select("chat_id").ilike("name", "ASH%")
        expect(e2).toBeNull()
        expect(none).toHaveLength(1)
    })

    it("a new message updates its conversation like the old trigger did", async () => {
        const { data: conv } = await db.from("wa_conversations").select("id").eq("chat_id", "111@c.us").single()
        const { error } = await db.from("wa_messages").insert({ conversation_id: conv.id, chat_id: "111@c.us", direction: "in", type: "image", status: "received", wa_message_id: "w1" })
        expect(error).toBeNull()
        const { data: after } = await db.from("wa_conversations").select("last_message_text, unread_count, last_message_direction").eq("id", conv.id).single()
        expect(after).toEqual({ last_message_text: "📷 Photo", unread_count: 1, last_message_direction: "in" })
        // upsert of the same WhatsApp id is an update, not a second message
        await db.from("wa_messages").upsert({ wa_message_id: "w1", conversation_id: conv.id, chat_id: "111@c.us", direction: "in", body: "hi" }, { onConflict: "wa_message_id" })
        const { data: msgs } = await db.from("wa_messages").select("body").eq("conversation_id", conv.id)
        expect(msgs).toEqual([{ body: "hi" }])
        const { data: same } = await db.from("wa_conversations").select("unread_count").eq("id", conv.id).single()
        expect(same.unread_count).toBe(1)
    })

    it("errors come back, not thrown, with Postgres codes", async () => {
        const dup = await db.from("wa_conversations").insert({ chat_id: "111@c.us" })
        expect(dup.error?.code).toBe("23505")
        const bad = await db.from("wa_conversations").select("nope")
        expect(bad.error?.code).toBe("42703")
        const many = await db.from("wa_conversations").select("id").single()
        expect(many.error?.code).toBe("PGRST116")
    })

    it("updates and deletes return rows when asked, and set updated_at", async () => {
        const { data: before } = await db.from("wa_conversations").select("updated_at").eq("chat_id", "222@c.us").single()
        await new Promise((r) => setTimeout(r, 5))
        const { data: upd } = await db.from("wa_conversations").update({ favorite: true }).eq("chat_id", "222@c.us").select("favorite, updated_at")
        expect(upd[0].favorite).toBe(true)
        expect(upd[0].updated_at > before.updated_at).toBe(true)
        const { data: del } = await db.from("wa_conversations").delete().eq("chat_id", "333@g.us").select("chat_id")
        expect(del).toEqual([{ chat_id: "333@g.us" }])
    })

    it("views work", async () => {
        const { data, error } = await db.from("updates_stats").select("*").maybeSingle()
        expect(error).toBeNull()
        expect(data).toMatchObject({ updates_count: 0, is_limit_exceeded: false })
    })
})
