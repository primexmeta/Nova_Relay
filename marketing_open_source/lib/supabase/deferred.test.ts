import { describe, expect, test } from "bun:test"
import { deferredScope } from "./deferred"

// a stand-in for the PostgREST builder: records calls, and is thenable like the real one
function fakeClient() {
    const calls: Array<[string, unknown[]]> = []
    const builder: any = {}
    for (const m of ["select", "insert", "update", "delete", "upsert", "eq", "order", "limit", "single", "maybeSingle", "in"]) {
        builder[m] = (...a: unknown[]) => (calls.push([m, a]), builder)
    }
    builder.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: "rows", error: null }).then(ok)
    return { client: { from: (t: string) => (calls.push(["from", [t]]), builder), auth: { getUser: () => "auth-ok" } } as any, calls }
}

describe("deferredScope", () => {
    test("nothing runs until the query is awaited, then it is pinned to the resolved workspace", async () => {
        const { client, calls } = fakeClient()
        const db = deferredScope(client, async () => "ws-1")
        const q = db.from("contacts").select("*").order("created_at")
        expect(calls).toEqual([]) // nothing yet
        const result = await q
        expect(result).toEqual({ data: "rows", error: null })
        expect(calls).toEqual([
            ["from", ["contacts"]],
            ["select", ["*"]],
            ["eq", ["workspace_id", "ws-1"]],
            ["order", ["created_at"]],
        ])
    })

    test("inserts are stamped and updates and deletes are filtered", async () => {
        const { client, calls } = fakeClient()
        const db = deferredScope(client, async () => "ws-9")
        await db.from("contacts").insert({ email: "a@x" })
        await db.from("contacts").update({ name: "n" }).eq("id", 1)
        await db.from("contacts").delete().eq("id", 2)
        expect(calls.filter(([m]) => m === "insert")[0]![1][0]).toEqual({ email: "a@x", workspace_id: "ws-9" })
        expect(calls.filter(([m]) => m === "eq" && (m as string) === "eq").map(([, a]) => a)).toContainEqual(["workspace_id", "ws-9"])
        expect(calls.filter(([m]) => m === "eq").length).toBe(4) // update: filter + .eq(id); delete: filter + .eq(id)
    })

    test("a query with no signed-in member rejects and runs nothing", async () => {
        const { client, calls } = fakeClient()
        const db = deferredScope(client, async () => {
            throw new Error("No workspace in scope")
        })
        await expect((async () => await db.from("contacts").select("*"))()).rejects.toThrow("No workspace")
        expect(calls).toEqual([])
    })

    test("works with try/await/catch and .catch()", async () => {
        const { client } = fakeClient()
        const db = deferredScope(client, async () => {
            throw new Error("nope")
        })
        expect(await db.from("contacts").select("*").catch(() => "caught")).toBe("caught")
    })

    test("unscoped tables and non-table calls pass straight through", async () => {
        const { client, calls } = fakeClient()
        const db = deferredScope(client, async () => {
            throw new Error("must not be asked")
        })
        await db.from("workspaces").select("id")
        expect(calls).toEqual([["from", ["workspaces"]], ["select", ["id"]]])
        expect((db as any).auth.getUser()).toBe("auth-ok")
    })

    test("each await of a stored query re-resolves and re-runs", async () => {
        const { client } = fakeClient()
        let n = 0
        const db = deferredScope(client, async () => `ws-${++n}`)
        const q = db.from("contacts").select("*")
        await q
        await q
        expect(n).toBe(2)
    })
})
