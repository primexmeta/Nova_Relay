import { expect, test } from "vitest"
import { getDb } from "../../lib/db"

// Queued sends are spaced by the cooldown, also within one insert of several rows; received messages and sends
// scheduled for later are left alone.

const times = async (ids: string[]) => {
    const { data } = await getDb().from("whatsapp_inbox_messages").select("id, execution_time").in("id", ids)
    const byId = new Map((data ?? []).map((r: { id: string; execution_time: string }) => [r.id, new Date(r.execution_time).getTime()]))
    return ids.map((id) => byId.get(id)!)
}

test("rows of one batch are spaced from each other", async () => {
    const { data, error } = await getDb().from("whatsapp_inbox_messages")
        .insert([1, 2, 3].map((n) => ({ to_number: `9715000000${n}`, message_body: "hi", status: "pending" }))).select("id")
    if (error) throw new Error(error.message)
    const [a, b, c] = await times((data as { id: string }[]).map((r) => r.id))
    expect(b! - a!).toBeGreaterThanOrEqual(2000)
    expect(c! - b!).toBeGreaterThanOrEqual(2000)
})

test("a received message does not push back the queue, and a scheduled send keeps its time", async () => {
    const later = new Date(Date.now() + 3_600_000).toISOString()
    const { data } = await getDb().from("whatsapp_inbox_messages").insert([
        { to_number: "971500000010", message_body: "in", status: "received" },
        { to_number: "971500000011", message_body: "later", status: "pending", execution_time: later },
    ]).select("id, execution_time, status")
    const rows = data as { execution_time: string | null; status: string }[]
    expect(rows[0]!.execution_time).toBeNull()
    expect(new Date(rows[1]!.execution_time!).toISOString()).toBe(later)
})
