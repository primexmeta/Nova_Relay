import { beforeEach, describe, expect, test, vi } from "vitest"
import { getDb } from "../../lib/db"
import { fakeSender, hoursAgo, inbound, optOut, rows, setCard } from "./helpers"

const h = vi.hoisted(() => ({
    sender: null as import("../../server/channels/types").ChatSender | null,
    ai: null as null | ((o: { feature: string; message: string }) => Promise<{ input: unknown } | null>),
}))
vi.mock("../../server/channels", async (orig) => ({ ...(await orig<object>()), senderForChannel: async () => h.sender }))
vi.mock("../../server/automations/lib/aiCall", async (orig) => {
    const real = await orig<typeof import("../../server/automations/lib/aiCall")>()
    return { callAiTool: (o: Parameters<typeof real.callAiTool>[0]) => (h.ai ? h.ai(o) : real.callAiTool(o)) }
})

const { captureLead, tickLeadFollowUp, loadLeadCaptureAutomation } = await import("../../server/automations/lead-capture")

type Lead = { chat_id: string; name: string | null; email: string | null; need: string | null; followup_sent_at: string | null }
const leads = (chatId: string) => rows<Lead>("wa_leads", { chat_id: chatId })

const CONFIG = { trigger: "always", trigger_keywords: [], business_context: "", excluded_numbers: ["971500000099"], followup: { enabled: true, after_hours: 24, message: "Hi {{name}}, still keen on {{need}}?" } }

beforeEach(async () => {
    h.ai = null
    h.sender = null
    await setCard("lead_capture", CONFIG)
})

describe("capture", () => {
    test("no AI configured: no crash, no lead", async () => {
        const { sender } = fakeSender()
        await captureLead(sender, "971500000001@c.us", "how much is the pro plan?", "Ann")
        expect(await leads("971500000001@c.us")).toEqual([])
    })

    test("AI error: swallowed, no lead", async () => {
        h.ai = async () => { throw new Error("401 invalid key") }
        const { sender } = fakeSender()
        await expect(captureLead(sender, "971500000002@c.us", "price?", "Bo")).resolves.toBeUndefined()
        expect(await leads("971500000002@c.us")).toEqual([])
    })

    test("one lead per chat, fields fill in across messages, never sends", async () => {
        const answers = [
            { is_buying_signal: true, need: "pro plan" },
            { is_buying_signal: true, email: "c@x.io", need: "" },
        ]
        h.ai = async () => ({ input: answers.shift() })
        const { sender, sent } = fakeSender()
        await captureLead(sender, "971500000003@c.us", "price of pro plan?", "Cy")
        await captureLead(sender, "971500000003@c.us", "mail me at c@x.io", "Cy")
        const list = await leads("971500000003@c.us")
        expect(list).toHaveLength(1)
        expect(list[0]).toMatchObject({ need: "pro plan", email: "c@x.io" })
        expect(sent).toEqual([])
    })

    test("junk from the model (not a buying signal, extra keys, non-strings) makes no lead", async () => {
        const { sender } = fakeSender()
        h.ai = async () => ({ input: { is_buying_signal: true, name: 42, foo: "bar", email: null } })
        await captureLead(sender, "971500000004@c.us", "hello", "D")
        h.ai = async () => ({ input: { is_buying_signal: "yes", need: "x" } })
        await captureLead(sender, "971500000004@c.us", "hello", "D")
        h.ai = async () => ({ input: { is_buying_signal: false, need: "x" } })
        await captureLead(sender, "971500000004@c.us", "hello", "D")
        expect(await leads("971500000004@c.us")).toEqual([])
    })

    test("disabled card, excluded number, keyword trigger and empty body are respected", async () => {
        const calls: string[] = []
        h.ai = async (o) => { calls.push(o.message); return { input: { is_buying_signal: true, need: "x" } } }
        const { sender } = fakeSender()
        await captureLead(sender, "971500000099@c.us", "price", "Ex") // excluded
        await captureLead(sender, "971500000005@c.us", "   ", "E") // empty
        await setCard("lead_capture", { ...CONFIG, trigger: "keywords", trigger_keywords: ["quote"] })
        await captureLead(sender, "971500000006@c.us", "hello there", "F")
        await captureLead(sender, "971500000006@c.us", "Can I get a QUOTE", "F")
        await setCard("lead_capture", CONFIG, false)
        await captureLead(sender, "971500000007@c.us", "price", "G")
        expect(calls).toEqual(["Can I get a QUOTE"])
    })

    test("editor config round-trips through the worker normaliser", async () => {
        await setCard("lead_capture", { ...CONFIG, followup: { enabled: true, after_hours: 6, message: "m" } })
        const { config } = await loadLeadCaptureAutomation()
        expect(config).toMatchObject({ trigger: "always", excluded_numbers: ["971500000099"], followup: { enabled: true, after_hours: 6, message: "m" } })
    })
})

describe("follow-up", () => {
    const now = new Date("2026-12-10T12:00:00Z")
    const addLead = async (chatId: string, updatedHoursAgo: number) => {
        const { error } = await getDb().from("wa_leads").insert({ chat_id: chatId, contact_name: "Pat", name: "Pat", need: "a demo", updated_at: hoursAgo(now, updatedHoursAgo) })
        if (error) throw new Error(error.message)
    }

    test("fires once after after_hours, never again, waits while WhatsApp is down", async () => {
        await addLead("971500000010@c.us", 30)
        await addLead("971500000011@c.us", 10) // not due yet
        await tickLeadFollowUp(now) // not connected
        expect((await leads("971500000010@c.us"))[0]!.followup_sent_at).toBeNull()

        const { sender, sent } = fakeSender()
        h.sender = sender
        await tickLeadFollowUp(now)
        await tickLeadFollowUp(new Date(now.getTime() + 60_000))
        expect(sent).toEqual([{ chatId: "971500000010@c.us", text: "Hi Pat, still keen on a demo?" }])
        expect((await leads("971500000010@c.us"))[0]!.followup_sent_at).not.toBeNull()
    })

    test("a failed send is retried on the next tick, once", async () => {
        await addLead("971500000012@c.us", 30)
        let down = true
        const { sender, sent } = fakeSender({ failFor: () => down })
        h.sender = sender
        await tickLeadFollowUp(now)
        down = false
        await tickLeadFollowUp(now)
        await tickLeadFollowUp(now)
        expect(sent.filter((s) => s.chatId === "971500000012@c.us")).toHaveLength(1)
    })

    test("opted-out, excluded, disabled and still-chatting leads are not nudged", async () => {
        await addLead("971500000013@c.us", 30)
        await optOut("971500000013@c.us")
        await addLead("971500000099@c.us", 30) // excluded
        await addLead("971500000014@c.us", 30)
        await inbound("971500000014@c.us", hoursAgo(now, 1)) // wrote an hour ago
        const { sender, sent } = fakeSender()
        h.sender = sender
        await tickLeadFollowUp(now)
        expect(sent.map((s) => s.chatId)).not.toContain("971500000013@c.us")
        expect(sent.map((s) => s.chatId)).not.toContain("971500000099@c.us")
        expect(sent.map((s) => s.chatId)).not.toContain("971500000014@c.us")
        // the still-chatting lead stays open and is nudged once they go quiet
        await tickLeadFollowUp(new Date(now.getTime() + 24 * 3_600_000))
        expect(sent.filter((s) => s.chatId === "971500000014@c.us")).toHaveLength(1)

        await addLead("971500000015@c.us", 30)
        await setCard("lead_capture", CONFIG, false)
        await tickLeadFollowUp(now)
        await setCard("lead_capture", { ...CONFIG, followup: { ...CONFIG.followup, enabled: false } })
        await tickLeadFollowUp(now)
        expect(sent.map((s) => s.chatId)).not.toContain("971500000015@c.us")
    })
})
