// Feedback requests, drip campaigns, re-engagement and the weekly digest: the time-based cards, driven with a fixed `now`.
import { beforeEach, describe, expect, test, vi } from "vitest"
import { getDb } from "../../lib/db"
import { fakeSender, hoursAgo, inbound, optOut, rows, setCard } from "./helpers"

const h = vi.hoisted(() => ({ sender: null as import("../../server/channels/types").ChatSender | null }))
vi.mock("../../server/channels", async (orig) => ({ ...(await orig<object>()), senderForChannel: async () => h.sender }))

const { tickFeedbackRequests, handleFeedbackResponse, FEEDBACK_ANSWER_WINDOW_MS } = await import("../../server/automations/feedback-requests")
const { enrollInDripCampaign, tickDripCampaigns } = await import("../../server/automations/drip-campaigns")
const { tickReEngagement, reEngagementTiming, MAX_SENDS_PER_TICK } = await import("../../server/automations/re-engagement")
const { tickWeeklyDigest } = await import("../../server/automations/weekly-digest")
const { stopDripEnrollment } = await import("../../server/data/src/automation/lists")

reEngagementTiming.sleep = async () => {}

beforeEach(() => {
    h.sender = null
})

const insert = async (table: string, row: Record<string, unknown>) => {
    const { data, error } = await getDb().from(table).insert(row).select("*").single()
    if (error) throw new Error(error.message)
    return data as Record<string, unknown>
}

describe("feedback requests", () => {
    const now = new Date("2026-12-10T12:00:00Z")
    const CONFIG = { after_hours: 1, question_message: "Rate {{ref}} 1-5", thank_you_message: "Thanks!", excluded_numbers: ["971500000199"] }
    beforeEach(() => setCard("feedback_requests", CONFIG))
    const ticket = (ref: string, chat: string, status: string, updatedHoursAgo: number) =>
        insert("wa_support_tickets", { ref, chat_id: chat, status, updated_at: hoursAgo(now, updatedHoursAgo) })

    test("asks once per resolved ticket after the delay; waits while WhatsApp is down", async () => {
        await ticket("T-100", "971500000100@c.us", "resolved", 2)
        await ticket("T-101", "971500000101@c.us", "resolved", 0.5) // too recent
        await ticket("T-102", "971500000102@c.us", "open", 5) // not resolved
        await tickFeedbackRequests(now)
        expect(await rows("wa_feedback_requests")).toEqual([])

        const { sender, sent } = fakeSender()
        h.sender = sender
        await tickFeedbackRequests(now)
        await tickFeedbackRequests(new Date(now.getTime() + 60_000))
        expect(sent).toEqual([{ chatId: "971500000100@c.us", text: "Rate T-100 1-5" }])
    })

    test("a failed send releases the claim and is retried once", async () => {
        await ticket("T-103", "971500000103@c.us", "closed", 2)
        let down = true
        const { sender, sent } = fakeSender({ failFor: () => down })
        h.sender = sender
        await tickFeedbackRequests(now)
        expect(await rows("wa_feedback_requests", { chat_id: "971500000103@c.us" })).toEqual([])
        down = false
        await tickFeedbackRequests(now)
        await tickFeedbackRequests(now)
        expect(sent.filter((s) => s.chatId === "971500000103@c.us")).toHaveLength(1)
    })

    test("opted-out and excluded contacts are never asked, and are closed as skipped", async () => {
        await ticket("T-104", "971500000104@c.us", "resolved", 2)
        await optOut("971500000104@c.us")
        await ticket("T-199", "971500000199@c.us", "resolved", 2)
        const { sender, sent } = fakeSender()
        h.sender = sender
        await tickFeedbackRequests(now)
        expect(sent.map((s) => s.chatId)).not.toContain("971500000104@c.us")
        expect(sent.map((s) => s.chatId)).not.toContain("971500000199@c.us")
        const skipped = await rows<{ status: string }>("wa_feedback_requests", { status: "skipped" })
        expect(skipped.length).toBeGreaterThanOrEqual(2)
    })

    test("the answer is recorded once with rating and comment; later messages pass through", async () => {
        const { sender, sent } = fakeSender()
        expect(await handleFeedbackResponse(sender, "971500000100@c.us", "4 - quick and friendly")).toBe("handled")
        const [fb] = await rows<{ rating: number; comment: string; status: string }>("wa_feedback_requests", { chat_id: "971500000100@c.us" })
        expect(fb).toMatchObject({ rating: 4, comment: "- quick and friendly", status: "responded" })
        expect(sent.map((s) => s.text)).toEqual(["Thanks!"])
        expect(await handleFeedbackResponse(sender, "971500000100@c.us", "another question")).toBe("not_handled")
    })

    test("an unanswered question expires instead of eating a message weeks later", async () => {
        const t = await ticket("T-105", "971500000105@c.us", "resolved", 2)
        await insert("wa_feedback_requests", { chat_id: "971500000105@c.us", source_type: "ticket", source_id: t.id, created_at: new Date(Date.now() - FEEDBACK_ANSWER_WINDOW_MS - 60_000).toISOString() })
        const { sender, sent } = fakeSender()
        expect(await handleFeedbackResponse(sender, "971500000105@c.us", "I want to order 3 more")).toBe("not_handled")
        expect(sent).toEqual([])
        expect((await rows<{ status: string }>("wa_feedback_requests", { chat_id: "971500000105@c.us" }))[0]!.status).toBe("skipped")
    })

    test("disabled card neither asks nor reads answers", async () => {
        await setCard("feedback_requests", CONFIG, false)
        await ticket("T-106", "971500000106@c.us", "resolved", 2)
        const { sender, sent } = fakeSender()
        h.sender = sender
        await tickFeedbackRequests(now)
        expect(sent).toEqual([])
    })
})

describe("drip campaigns", () => {
    const CONFIG = {
        trigger: "keywords", trigger_keywords: ["pricing"], excluded_numbers: [],
        steps: [{ id: "a", delay_hours: 0, message: "Step 1" }, { id: "b", delay_hours: 24, message: "Step 2" }],
    }
    beforeEach(() => setCard("drip_campaigns", CONFIG))
    const enrollment = async (chat: string) => (await rows<{ id: string; status: string; current_step: number }>("wa_drip_enrollments", { chat_id: chat }))

    test("enrols once, sends each step once at its time, then completes", async () => {
        const chat = "971500000200@c.us"
        const { sender, sent } = fakeSender()
        await enrollInDripCampaign(sender, chat, "hello", "A") // no keyword
        expect(await enrollment(chat)).toEqual([])
        await enrollInDripCampaign(sender, chat, "what's your PRICING?", "A")
        await enrollInDripCampaign(sender, chat, "pricing again", "A")
        expect(await enrollment(chat)).toHaveLength(1)

        const t0 = new Date(Date.now() + 1000)
        await tickDripCampaigns(t0) // WhatsApp down
        h.sender = sender
        await tickDripCampaigns(t0)
        await tickDripCampaigns(new Date(t0.getTime() + 60_000))
        expect(sent.map((s) => s.text)).toEqual(["Step 1"])
        await tickDripCampaigns(new Date(t0.getTime() + 23 * 3_600_000))
        expect(sent.map((s) => s.text)).toEqual(["Step 1"])
        await tickDripCampaigns(new Date(t0.getTime() + 24 * 3_600_000 + 60_000))
        await tickDripCampaigns(new Date(t0.getTime() + 48 * 3_600_000))
        expect(sent.map((s) => s.text)).toEqual(["Step 1", "Step 2"])
        expect((await enrollment(chat))[0]!.status).toBe("completed")
        // never re-enrolled
        await enrollInDripCampaign(sender, chat, "pricing", "A")
        expect(await enrollment(chat)).toHaveLength(1)
    })

    test("stopping and opting out end the sequence without sending", async () => {
        const { sender, sent } = fakeSender()
        h.sender = sender
        await enrollInDripCampaign(sender, "971500000201@c.us", "pricing", "B")
        await enrollInDripCampaign(sender, "971500000202@c.us", "pricing", "C")
        const [e1] = await enrollment("971500000201@c.us")
        expect((await stopDripEnrollment(e1!.id)).error).toBeUndefined()
        await optOut("971500000202@c.us")
        await tickDripCampaigns(new Date(Date.now() + 60_000))
        expect(sent).toEqual([])
        expect((await enrollment("971500000202@c.us"))[0]!.status).toBe("completed")
    })

    test("disabled card does not enrol or send", async () => {
        await setCard("drip_campaigns", CONFIG, false)
        const { sender, sent } = fakeSender()
        h.sender = sender
        await enrollInDripCampaign(sender, "971500000203@c.us", "pricing", "D")
        await tickDripCampaigns(new Date(Date.now() + 60_000))
        expect(await enrollment("971500000203@c.us")).toEqual([])
        expect(sent).toEqual([])
    })
})

describe("re-engagement", () => {
    const CONFIG = { inactive_after_days: 14, cooldown_days: 90, message: "Miss you!", excluded_numbers: ["971500000399"] }
    const day = 86_400_000
    const base = new Date("2026-11-01T10:00:00Z")

    test("one message per dormant 1:1 contact per cooldown; groups, broadcasts, opted-out and excluded skipped; rounds resume", async () => {
        await setCard("re_engagement", CONFIG)
        await inbound("120363000000000001@g.us", new Date(base.getTime() - 30 * day).toISOString())
        await inbound("status@broadcast", new Date(base.getTime() - 30 * day).toISOString())
        await inbound("971500000399@c.us", new Date(base.getTime() - 30 * day).toISOString())
        await inbound("971500000398@c.us", new Date(base.getTime() - 30 * day).toISOString())
        await optOut("971500000398@c.us")
        await inbound("971500000397@c.us", new Date(base.getTime() - 2 * day).toISOString()) // active
        const dormant = Array.from({ length: MAX_SENDS_PER_TICK + 3 }, (_, i) => `9715000003${String(i).padStart(2, "0")}@${i % 2 ? "lid" : "c.us"}`)
        for (const [i, chat] of dormant.entries()) await inbound(chat, new Date(base.getTime() - (20 + i) * day).toISOString())

        // WhatsApp down: nothing consumed
        await tickReEngagement(base)
        const { sender, sent } = fakeSender()
        h.sender = sender
        await tickReEngagement(base)
        expect(sent).toHaveLength(MAX_SENDS_PER_TICK) // budget per tick
        await tickReEngagement(new Date(base.getTime() + 60_000)) // round continues
        expect(sent.map((s) => s.chatId).sort()).toEqual([...dormant].sort())
        expect(new Set(sent.map((s) => s.chatId)).size).toBe(sent.length)

        // later rounds inside the cooldown send nothing
        await tickReEngagement(new Date(base.getTime() + 2 * day))
        await tickReEngagement(new Date(base.getTime() + 2 * day + 60_000))
        expect(sent).toHaveLength(dormant.length)
        // the next round's scan does not repeat within the same day
        await tickReEngagement(new Date(base.getTime() + 2 * day + 120_000))
        expect(sent).toHaveLength(dormant.length)
    })

    test("contacts in cooldown don't hide the ones behind them", async () => {
        // all earlier contacts are in cooldown now; a newly dormant contact still gets its message
        await inbound("971500000390@c.us", new Date(base.getTime() - 15 * day).toISOString())
        const { sender, sent } = fakeSender()
        h.sender = sender
        await tickReEngagement(new Date(base.getTime() + 4 * day))
        await tickReEngagement(new Date(base.getTime() + 4 * day + 60_000))
        expect(sent.map((s) => s.chatId)).toEqual(["971500000390@c.us"])
    })

    test("disabled: nothing", async () => {
        await setCard("re_engagement", CONFIG, false)
        const { sender, sent } = fakeSender()
        h.sender = sender
        await tickReEngagement(new Date(base.getTime() + 300 * day))
        expect(sent).toEqual([])
    })
})

describe("weekly digest", () => {
    const CONFIG = {
        recipient: "+91 98765 43210", timezone: "Asia/Kolkata",
        schedule: { repeat: "weekly", time: "09:00", date: "", days: ["mon"], day_of_month: 1 },
        sections: { leads: true, bookings: true, tickets: true, sentiment: true },
    }
    // Monday 2026-12-14 09:00 IST = 03:30 UTC
    const slot = new Date("2026-12-14T03:30:00Z")

    test("sends once at the local slot to the recipient, with the last 7 days' numbers", async () => {
        await setCard("weekly_digest", CONFIG)
        // only this test's rows count (other tests in this file made tickets "now")
        for (const t of ["wa_support_tickets", "wa_leads", "wa_booking_requests", "wa_conversation_tags"]) await getDb().from(t).delete().neq("chat_id", "")
        const recent = new Date(slot.getTime() - 2 * 86_400_000).toISOString()
        const old = new Date(slot.getTime() - 10 * 86_400_000).toISOString()
        await insert("wa_leads", { chat_id: "971500000400@c.us", created_at: recent })
        await insert("wa_leads", { chat_id: "971500000401@c.us", created_at: old })
        await insert("wa_booking_requests", { chat_id: "971500000402@c.us", created_at: recent })
        await insert("wa_support_tickets", { ref: "D-1", chat_id: "971500000403@c.us", created_at: recent, updated_at: recent, status: "resolved" })
        await insert("wa_conversation_tags", { chat_id: "971500000404@c.us", sentiment: "positive", created_at: recent })

        const { sender, sent } = fakeSender()
        await tickWeeklyDigest(new Date(slot.getTime() - 60_000)) // 08:59: not yet
        h.sender = null
        await tickWeeklyDigest(slot) // due but WhatsApp down
        h.sender = sender
        await tickWeeklyDigest(new Date(slot.getTime() + 5 * 60_000)) // caught up
        await tickWeeklyDigest(new Date(slot.getTime() + 6 * 60_000))
        await tickWeeklyDigest(new Date(slot.getTime() + 2 * 3_600_000))
        expect(sent).toHaveLength(1)
        expect(sent[0]!.chatId).toBe("919876543210@c.us")
        expect(sent[0]!.text).toContain("Leads: *1*")
        expect(sent[0]!.text).toContain("Booking requests: *1*")
        expect(sent[0]!.text).toContain("*1* opened, *1* resolved")
        expect(sent[0]!.text).toContain("1 positive, 0 neutral, 0 negative")

        // next Monday fires again; Tuesday doesn't
        await tickWeeklyDigest(new Date(slot.getTime() + 86_400_000))
        await tickWeeklyDigest(new Date(slot.getTime() + 7 * 86_400_000))
        expect(sent).toHaveLength(2)
    })

    test("sections switched off are left out; disabled or short recipient sends nothing", async () => {
        await getDb().from("automation_state").delete().eq("automation_key", "weekly_digest")
        await setCard("weekly_digest", { ...CONFIG, sections: { leads: true, bookings: false, tickets: false, sentiment: false } })
        const { sender, sent } = fakeSender()
        h.sender = sender
        await tickWeeklyDigest(slot)
        expect(sent).toHaveLength(1)
        expect(sent[0]!.text).not.toContain("Booking")
        expect(sent[0]!.text).not.toContain("Sentiment")

        await getDb().from("automation_state").delete().eq("automation_key", "weekly_digest")
        await setCard("weekly_digest", CONFIG, false)
        await tickWeeklyDigest(slot)
        await setCard("weekly_digest", { ...CONFIG, recipient: "123" })
        await tickWeeklyDigest(slot)
        expect(sent).toHaveLength(1)
    })
})

describe("saving through the card service (same path as the editor)", async () => {
    const { saveAutomationCard } = await import("../../server/data/src/automation/cards")
    const { loadFeedbackRequestsAutomation } = await import("../../server/automations/feedback-requests")
    const { loadWeeklyDigestAutomation } = await import("../../server/automations/weekly-digest")

    test("feedback delay 0 (allowed by the editor) is kept as 0 by both sides", async () => {
        const r = await saveAutomationCard("feedback_requests", { after_hours: 0, question_message: "q {{ref}}", thank_you_message: "t", excluded_numbers: [] }, true)
        expect(r.error).toBeUndefined()
        expect((await loadFeedbackRequestsAutomation()).config.after_hours).toBe(0)
    })

    test("weekly digest: a number the worker would ignore, a bad timezone or a dateless one-off is refused", async () => {
        const ok = { recipient: "919876543210", timezone: "Asia/Kolkata", schedule: { repeat: "weekly", time: "08:30", date: "", days: ["fri"], day_of_month: 1 }, sections: { leads: true, bookings: false, tickets: true, sentiment: false } }
        expect((await saveAutomationCard("weekly_digest", { ...ok, recipient: "12345" }, true)).error).toBeDefined()
        expect((await saveAutomationCard("weekly_digest", { ...ok, timezone: "Mars/Base" }, true)).error).toBeDefined()
        expect((await saveAutomationCard("weekly_digest", { ...ok, schedule: { ...ok.schedule, repeat: "once", date: "" } }, true)).error).toBeDefined()
        expect((await saveAutomationCard("weekly_digest", ok, true)).error).toBeUndefined()
        const { enabled, config } = await loadWeeklyDigestAutomation()
        expect(enabled).toBe(true)
        expect(config).toMatchObject({ recipient: "919876543210", schedule: { repeat: "weekly", time: "08:30", days: ["fri"] }, sections: { bookings: false, tickets: true } })
    })
})
