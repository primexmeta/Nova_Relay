import { beforeEach, expect, test } from "vitest"
import { START_INDEX, useInbox } from "../../components/inbox/store"
import type { Message } from "../../lib/inbox/types"

// The chat's virtual list keeps its place only if its first index drops exactly by the rows added above the top.

const msg = (id: string, at: string, extra: Partial<Message> = {}): Message =>
    ({ id, conversation_id: "c1", created_at: at, direction: "in", type: "text", body: id, status: "received", client_ref: null, wa_message_id: null, ...extra }) as Message

const t = (n: number) => new Date(Date.UTC(2026, 0, 1, 0, 0, n)).toISOString()
const state = () => useInbox.getState()

beforeEach(() => {
    useInbox.setState({ messages: {}, hasMore: {}, topIndex: {}, recent: [], selectedId: null })
})

test("a new message at the bottom does not move the top index; older pages do", () => {
    state().prependMessages("c1", [msg("m3", t(3)), msg("m4", t(4))], true)
    expect(state().topIndex.c1).toBe(START_INDEX)
    state().upsertMessage(msg("m5", t(5)))
    expect(state().topIndex.c1).toBe(START_INDEX)
    state().prependMessages("c1", [msg("m1", t(1)), msg("m2", t(2))], false)
    expect(state().topIndex.c1).toBe(START_INDEX - 2)
    expect(state().messages.c1!.map((m) => m.id)).toEqual(["m1", "m2", "m3", "m4", "m5"])
})

test("the server row replaces the optimistic bubble in place", () => {
    state().prependMessages("c1", [msg("m1", t(1))], false)
    state().upsertMessage(msg("tmp-a", t(2), { client_ref: "a", status: "pending" }))
    state().upsertMessage(msg("m2", t(2), { client_ref: "a", status: "sent" }))
    expect(state().messages.c1!.map((m) => m.id)).toEqual(["m1", "m2"])
    expect(state().topIndex.c1).toBe(START_INDEX)
})

test("reopening a chat merges what arrived and drops what was deleted meanwhile", () => {
    state().prependMessages("c1", [msg("m1", t(1)), msg("m2", t(2)), msg("m3", t(3))], false)
    // m2 was deleted, m4 arrived, m3 was edited
    state().refreshLatest("c1", [msg("m1", t(1)), msg("m3", t(3), { body: "edited" }), msg("m4", t(4))], false)
    const list = state().messages.c1!
    expect(list.map((m) => m.id)).toEqual(["m1", "m3", "m4"])
    expect(list[1]!.body).toBe("edited")
})

test("after more than a page of new messages the held list starts over", () => {
    state().prependMessages("c1", [msg("old", t(1))], false)
    state().refreshLatest("c1", [msg("n1", t(10)), msg("n2", t(11))], true)
    expect(state().messages.c1!.map((m) => m.id)).toEqual(["n1", "n2"])
    expect(state().hasMore.c1).toBe(true)
    expect(state().topIndex.c1).toBe(START_INDEX)
})

test("only the open chat and a few recent ones keep their messages", () => {
    for (let i = 0; i < 12; i++) {
        state().prependMessages(`c${i}`, [msg(`m${i}`, t(i), { conversation_id: `c${i}` })], false)
        state().select(`c${i}`)
    }
    const kept = Object.keys(state().messages)
    expect(kept).toContain("c11")
    expect(kept.length).toBeLessThanOrEqual(9)
    expect(kept).not.toContain("c0")
})
