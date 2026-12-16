import { expect, test } from "vitest"
import { getDb } from "../../lib/db"
import { listCampaignsWithStats } from "../../server/data/src/campaigns/campaigns"

// WhatsApp's acks move a message from "sent" to "delivered" and then "read": all of them count as sent.
test("campaign stats count delivered and read messages as sent", async () => {
    const db = getDb()
    const { data: audience } = await db.from("whatsapp_audiences").insert({ name: "Stats" }).select("id").single()
    const { data: campaign } = await db.from("whatsapp_campaigns").insert({ name: "Stats campaign", audience_id: audience!.id }).select("id").single()
    const statuses = ["sent", "delivered", "read", "failed", "pending"]
    const { data: contacts } = await db
        .from("whatsapp_audience_contacts")
        .insert(statuses.map((_, i) => ({ audience_id: audience!.id, phone_number: `1555000${i}` })))
        .select("id")
    const now = new Date().toISOString()
    await db.from("whatsapp_sending_log").insert(
        statuses.map((status, i) => ({
            campaign_id: campaign!.id,
            contact_id: (contacts as { id: string }[])[i].id,
            status,
            delivered_at: status === "delivered" || status === "read" ? now : null,
            read_at: status === "read" ? now : null,
        })),
    )
    const result = await listCampaignsWithStats()
    expect(result.error).toBeUndefined()
    const stats = result.data?.find((c) => c.id === campaign!.id)?.stats
    expect(stats).toMatchObject({ total: 5, sent: 3, delivered: 2, read: 1, failed: 1, pending: 1 })
})
