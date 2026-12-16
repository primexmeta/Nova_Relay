// Conversation tags, booking requests and support tickets: the per-message cards.
import { beforeEach, describe, expect, test, vi } from "vitest"
import { getDb } from "../../lib/db"
import { fakeSender, rows, setCard } from "./helpers"

const h = vi.hoisted(() => ({
    ai: null as null | ((o: { feature: string; message: string }) => Promise<{ input: unknown } | null>),
    calls: [] as string[],
}))
vi.mock("../../server/automations/lib/aiCall", async (orig) => {
    const real = await orig<typeof import("../../server/automations/lib/aiCall")>()
    return {
        callAiTool: (o: Parameters<typeof real.callAiTool>[0]) => {
            h.calls.push(`${o.feature}:${o.message}`)
            return h.ai ? h.ai(o) : real.callAiTool(o)
        },
    }
})

const { tagConversation } = await import("../../server/automations/conversation-tags")
const { handleBookingRequest, DRAFT_TTL_MS } = await import("../../server/automations/booking-requests")
const { handleSupportTicket } = await import("../../server/automations/support-tickets")
const { setAutomationState } = await import("../../server/automations/store")

beforeEach(() => {
    h.ai = null
    h.calls = []
})

describe("conversation tags", () => {
    beforeEach(() => setCard("conversation_tags", { business_context: "", excluded_numbers: ["971500000099"] }))

    test("no AI key: nothing stored, no throw", async () => {
        await tagConversation(fakeSender().sender, "971500000001@c.us", "this is great")
        expect(await rows("wa_conversation_tags", { chat_id: "971500000001@c.us" })).toEqual([])
    })

    test("one row per chat, latest classification wins, count goes up", async () => {
        const answers = [{ sentiment: "positive", intent: "sales" }, { sentiment: "negative", intent: "complaint" }]
        h.ai = async () => ({ input: answers.shift() })
        await tagConversation(fakeSender().sender, "971500000002@lid", "love it")
        await tagConversation(fakeSender().sender, "971500000002@lid", "it broke")
        const list = await rows<{ sentiment: string; intent: string; message_count: number }>("wa_conversation_tags", { chat_id: "971500000002@lid" })
        expect(list).toHaveLength(1)
        expect(list[0]).toMatchObject({ sentiment: "negative", intent: "complaint", message_count: 2 })
    })

    test("values outside the enums are dropped, excluded and disabled are respected", async () => {
        h.ai = async () => ({ input: { sentiment: "angry", intent: "sales" } })
        await tagConversation(fakeSender().sender, "971500000003@c.us", "grr")
        h.ai = async () => ({ input: { sentiment: "neutral", intent: "other" } })
        await tagConversation(fakeSender().sender, "971500000099@c.us", "hi")
        await setCard("conversation_tags", {}, false)
        await tagConversation(fakeSender().sender, "971500000004@c.us", "hi")
        expect(await rows("wa_conversation_tags", { chat_id: "971500000003@c.us" })).toEqual([])
        expect(await rows("wa_conversation_tags", { chat_id: "971500000099@c.us" })).toEqual([])
        expect(await rows("wa_conversation_tags", { chat_id: "971500000004@c.us" })).toEqual([])
    })
})

describe("booking requests", () => {
    const CONFIG = {
        trigger: "keywords", trigger_keywords: ["book"],
        ask_date_message: "Which date?", ask_time_message: "Which time?",
        confirmation_message: "Booked {{date}} at {{time}}, {{name}}", business_context: "", excluded_numbers: [],
    }
    beforeEach(() => setCard("booking_requests", CONFIG))
    const bookings = (chatId: string) => rows<{ preferred_date: string; preferred_time: string; name: string | null }>("wa_booking_requests", { chat_id: chatId })

    test("no AI key: not handled, nothing stored", async () => {
        const { sender, sent } = fakeSender()
        expect(await handleBookingRequest(sender, "971500000010@c.us", "can I book a demo?", "Al")).toBe("not_handled")
        expect(sent).toEqual([])
        expect(await bookings("971500000010@c.us")).toEqual([])
    })

    test("asks date, then time, then files one booking and confirms", async () => {
        h.ai = async () => ({ input: { is_booking_request: true, reason: "demo" } })
        const { sender, sent } = fakeSender()
        const chat = "971500000011@c.us"
        expect(await handleBookingRequest(sender, chat, "I'd like to book a demo", "Bea")).toBe("handled")
        expect(await handleBookingRequest(sender, chat, "next Monday", "Bea")).toBe("handled")
        expect(await handleBookingRequest(sender, chat, "3pm", "Bea")).toBe("handled")
        expect(sent.map((s) => s.text)).toEqual(["Which date?", "Which time?", "Booked next Monday at 3pm, Bea"])
        expect(await bookings(chat)).toHaveLength(1)
        // draft is closed: the next message is an ordinary message again (no AI answer -> not handled)
        h.ai = null
        expect(await handleBookingRequest(sender, chat, "thanks!", "Bea")).toBe("not_handled")
        expect(h.calls.filter((c) => c.startsWith("booking_requests"))).toHaveLength(1)
    })

    test("the same request twice files one booking", async () => {
        h.ai = async () => ({ input: { is_booking_request: true, preferred_date: "Friday", preferred_time: "10am" } })
        const { sender, sent } = fakeSender()
        await handleBookingRequest(sender, "971500000012@c.us", "book Friday 10am", "C")
        await handleBookingRequest(sender, "971500000012@c.us", "book Friday 10am please", "C")
        expect(await bookings("971500000012@c.us")).toHaveLength(1)
        expect(sent).toHaveLength(2)
    })

    test("a question left unanswered for a day no longer swallows the next message", async () => {
        await setAutomationState("booking_requests", "draft:971500000013@c.us", { name: null, preferred_date: null, preferred_time: null, reason: null, missing: "date", at: Date.now() - DRAFT_TTL_MS - 1000 })
        const { sender, sent } = fakeSender()
        expect(await handleBookingRequest(sender, "971500000013@c.us", "what are your prices?", "D")).toBe("not_handled")
        expect(sent).toEqual([])
        expect(await bookings("971500000013@c.us")).toEqual([])
    })

    test("non-string fields from the model are ignored", async () => {
        h.ai = async () => ({ input: { is_booking_request: true, preferred_date: 12, preferred_time: "  " } })
        const { sender, sent } = fakeSender()
        expect(await handleBookingRequest(sender, "971500000014@c.us", "book", "E")).toBe("handled")
        expect(sent.map((s) => s.text)).toEqual(["Which date?"])
    })
})

describe("support tickets", () => {
    const CONFIG = {
        trigger: "keywords", trigger_keywords: ["broken"],
        ask_details_message: "Tell me more", confirmation_message: "Ticket {{ref}} for {{name}}", business_context: "", excluded_numbers: [],
    }
    beforeEach(() => setCard("support_tickets", CONFIG))
    const tickets = (chatId: string) => rows<{ issue_summary: string; status: string; ref: string }>("wa_support_tickets", { chat_id: chatId })

    test("no AI key: not handled, no ticket", async () => {
        const { sender, sent } = fakeSender()
        expect(await handleSupportTicket(sender, "971500000020@c.us", "it's broken", "A")).toBe("not_handled")
        expect(sent).toEqual([])
        expect(await tickets("971500000020@c.us")).toEqual([])
    })

    test("vague report: asks once, files the next message; later complaints don't open duplicates", async () => {
        h.ai = async () => ({ input: { is_issue: true, is_detailed_enough: false } })
        const { sender, sent } = fakeSender()
        const chat = "971500000021@c.us"
        expect(await handleSupportTicket(sender, chat, "it's broken", "Bo")).toBe("handled")
        expect(await handleSupportTicket(sender, chat, "the lid snapped off on day 2", "Bo")).toBe("handled")
        const list = await tickets(chat)
        expect(list).toHaveLength(1)
        expect(list[0]!.issue_summary).toBe("the lid snapped off on day 2")
        expect(sent.map((s) => s.text)).toEqual(["Tell me more", `Ticket ${list[0]!.ref} for Bo`])

        expect(await handleSupportTicket(sender, chat, "still broken, any update?", "Bo")).toBe("not_handled")
        expect(await tickets(chat)).toHaveLength(1)

        // once it is resolved, a new problem opens a new ticket
        await getDb().from("wa_support_tickets").update({ status: "resolved" }).eq("chat_id", chat)
        h.ai = async () => ({ input: { is_issue: true, is_detailed_enough: true, issue_summary: "charger broken" } })
        expect(await handleSupportTicket(sender, chat, "now the charger is broken", "Bo")).toBe("handled")
        expect(await tickets(chat)).toHaveLength(2)
    })

    test("a stale 'tell me more' question is dropped", async () => {
        await setAutomationState("support_tickets", "awaiting_details:971500000022@c.us", { awaiting: true, at: Date.now() - 25 * 3_600_000 })
        const { sender, sent } = fakeSender()
        expect(await handleSupportTicket(sender, "971500000022@c.us", "do you deliver on Sundays?", "C")).toBe("not_handled")
        expect(sent).toEqual([])
        expect(await tickets("971500000022@c.us")).toEqual([])
    })

    test("disabled card does nothing", async () => {
        await setCard("support_tickets", CONFIG, false)
        h.ai = async () => ({ input: { is_issue: true, is_detailed_enough: true, issue_summary: "x" } })
        const { sender } = fakeSender()
        expect(await handleSupportTicket(sender, "971500000023@c.us", "broken", "D")).toBe("not_handled")
        expect(h.calls).toEqual([])
    })
})
