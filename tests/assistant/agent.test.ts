import { beforeEach, describe, expect, test, vi } from "vitest"
import type { AgentRequest, AgentResult, Provider } from "../../lib/ai/providers"
import { levelOf } from "../../lib/mcp/catalogue"

// A scripted model: each converse() call returns the next step and keeps the request it was given
const script: Partial<AgentResult>[] = []
const seen: AgentRequest[] = []
const fake: Provider = {
    chat: async () => { throw new Error("not used") },
    listModels: async () => [],
    converse: async (r) => {
        seen.push(structuredClone(r))
        const next = script.shift() ?? { text: "Done." }
        return { text: "", calls: [], usage: { input_tokens: 10, output_tokens: 5 }, refused: false, stopReason: "end_turn", raw: undefined, ...next }
    },
}
let aiOn = true
vi.mock("../../lib/ai/config", () => ({
    getAiFor: async () => (aiOn ? { provider: fake, model: "test-model", connection: { id: "c1", name: "Test", type: "anthropic" } } : null),
}))

const { ASSISTANT_TOOLS, askAssistant, decideActions } = await import("../../server/assistant/agent")
const { getDb } = await import("../../lib/db")

beforeEach(() => { script.length = 0; seen.length = 0; aiOn = true })

describe("AI assistant", () => {
    test("offers no tool that deletes, and every tool it names exists", async () => {
        for (const t of ASSISTANT_TOOLS) {
            expect(levelOf(t), t).toBeDefined()
            expect(levelOf(t), t).not.toBe("delete")
        }
        script.push({ text: "Hi" })
        await askAssistant(undefined, "hello")
        const names = seen[0]!.tools.map((t) => t.name)
        expect(names).toContain("get_overview")
        expect(names.length).toBe(ASSISTANT_TOOLS.length + 1)
    })

    test("reads run at once and the answer follows", async () => {
        script.push({ calls: [{ id: "t1", name: "crm_list_campaigns", input: {} }], stopReason: "tool_use" }, { text: "You have no campaigns yet." })
        const r = await askAssistant(undefined, "How are my campaigns doing?")
        expect(r.error).toBeUndefined()
        expect(r.pending).toEqual([])
        expect(r.items).toEqual([
            { kind: "tool", name: "crm_list_campaigns", title: "List campaigns", status: "done" },
            { kind: "text", text: "You have no campaigns yet." },
        ])
        const last = seen[1]!.messages.at(-1)!
        expect(last.role).toBe("tool")
        expect(last.role === "tool" && last.results[0]!.id).toBe("t1")
    })

    test("a send waits for the owner; declined, nothing is queued", async () => {
        script.push({ calls: [{ id: "s1", name: "wa_send_text", input: { phoneNumber: "+15550001111", message: "Hello!" } }], stopReason: "tool_use" })
        const r = await askAssistant(undefined, "Say hello to +1 555 000 1111")
        expect(r.pending).toEqual([{ id: "s1", name: "wa_send_text", title: "Send WhatsApp text", level: "create", input: { phoneNumber: "+15550001111", message: "Hello!" } }])
        expect(seen.length).toBe(1)

        script.push({ text: "OK, I won't send it." })
        const d = await decideActions(r.conversationId, [])
        expect(d.items[0]).toMatchObject({ kind: "tool", status: "declined" })
        const result = seen[1]!.messages.at(-1)!
        expect(result.role === "tool" && result.results[0]!.content).toMatch(/declined/)
        const { count } = await getDb().from("whatsapp_inbox_messages").select("*", { count: "exact", head: true }).eq("message_body", "Hello!")
        expect(count ?? 0).toBe(0)
    })

    test("approved, the message is queued", async () => {
        script.push({ calls: [{ id: "s2", name: "wa_send_text", input: { phoneNumber: "+15550002222", message: "Your order is ready" } }], stopReason: "tool_use" })
        const r = await askAssistant(undefined, "Tell +1 555 000 2222 their order is ready")
        script.push({ text: "Queued." })
        const d = await decideActions(r.conversationId, ["s2"])
        expect(d.items[0]).toMatchObject({ kind: "tool", name: "wa_send_text", status: "done" })
        const result = seen[1]!.messages.at(-1)!
        expect(result.role === "tool" && result.results[0]!.content).toMatch(/queued/i)
    })

    test("a new message while an action waits declines it", async () => {
        script.push({ calls: [{ id: "s3", name: "wa_send_text", input: { phoneNumber: "+15550003333", message: "x" } }], stopReason: "tool_use" })
        const r = await askAssistant(undefined, "send x")
        script.push({ text: "Sure." })
        await askAssistant(r.conversationId, "never mind")
        const msgs = seen[1]!.messages
        expect(msgs.at(-2)!.role).toBe("tool")
        expect(msgs.at(-1)).toEqual({ role: "user", text: "never mind" })
    })

    test("without an AI model it says where to add one", async () => {
        aiOn = false
        const r = await askAssistant(undefined, "hi")
        expect(r.error?.code).toBe("no_ai")
    })
})
