import { describe, expect, test } from "bun:test";
import { scopeBuilder } from "./scope";
import { currentWorkspaceId, NoWorkspaceError, perWorkspace, requireWorkspaceId, runInWorkspace } from "./workspace";

// A stand-in for a PostgREST builder that records what was asked of it.
function fakeBuilder() {
    const calls: Array<[string, unknown[]]> = [];
    const chain: any = {
        eq: (...a: unknown[]) => (calls.push(["eq", a]), chain),
        select: (...a: unknown[]) => (calls.push(["select", a]), chain),
        insert: (...a: unknown[]) => (calls.push(["insert", a]), chain),
        upsert: (...a: unknown[]) => (calls.push(["upsert", a]), chain),
        update: (...a: unknown[]) => (calls.push(["update", a]), chain),
        delete: (...a: unknown[]) => (calls.push(["delete", a]), chain),
        single: () => (calls.push(["single", []]), chain),
    };
    return { builder: chain, calls };
}
const WS = "ws-1";

describe("scopeBuilder", () => {
    test("select is filtered to the workspace", () => {
        const { builder, calls } = fakeBuilder();
        scopeBuilder(builder, WS).select("*", { count: "exact" });
        expect(calls).toEqual([["select", ["*", { count: "exact" }]], ["eq", ["workspace_id", WS]]]);
    });

    test("insert stamps the workspace on one row and on many", () => {
        const one = fakeBuilder();
        scopeBuilder(one.builder, WS).insert({ email: "a@x" });
        expect(one.calls[0]).toEqual(["insert", [{ email: "a@x", workspace_id: WS }, undefined]]);
        const many = fakeBuilder();
        scopeBuilder(many.builder, WS).insert([{ n: 1 }, { n: 2 }]);
        expect(many.calls[0]![1][0]).toEqual([{ n: 1, workspace_id: WS }, { n: 2, workspace_id: WS }]);
    });

    test("insert cannot be pointed at another workspace by the caller", () => {
        const { builder, calls } = fakeBuilder();
        scopeBuilder(builder, WS).insert({ email: "a@x", workspace_id: "someone-else" });
        expect((calls[0]![1][0] as any).workspace_id).toBe(WS);
    });

    test("update is filtered and cannot move a row to another workspace", () => {
        const { builder, calls } = fakeBuilder();
        scopeBuilder(builder, WS).update({ name: "x", workspace_id: "someone-else" });
        expect(calls[0]).toEqual(["update", [{ name: "x" }, undefined]]);
        expect(calls[1]).toEqual(["eq", ["workspace_id", WS]]);
    });

    test("delete is filtered to the workspace", () => {
        const { builder, calls } = fakeBuilder();
        scopeBuilder(builder, WS).delete();
        expect(calls).toEqual([["delete", [undefined]], ["eq", ["workspace_id", WS]]]);
    });

    test("upsert conflict target gets workspace_id prefixed, once", () => {
        const a = fakeBuilder();
        scopeBuilder(a.builder, WS).upsert({ chat_id: "c" }, { onConflict: "chat_id" });
        expect((a.calls[0]![1][1] as any).onConflict).toBe("workspace_id,chat_id");
        const b = fakeBuilder();
        scopeBuilder(b.builder, WS).upsert({ platform: "p", contact_number: "n" }, { onConflict: "platform, contact_number" });
        expect((b.calls[0]![1][1] as any).onConflict).toBe("workspace_id,platform,contact_number");
        const c = fakeBuilder();
        scopeBuilder(c.builder, WS).upsert({ chat_id: "c" }, { onConflict: "workspace_id,chat_id" });
        expect((c.calls[0]![1][1] as any).onConflict).toBe("workspace_id,chat_id");
        expect((c.calls[0]![1][0] as any).workspace_id).toBe(WS);
    });

    test("chained calls after the first one still work", () => {
        const { builder } = fakeBuilder();
        expect(() => scopeBuilder(builder, WS).select("*").eq("id", 1).single()).not.toThrow();
    });
});

describe("workspace context", () => {
    test("no workspace outside runInWorkspace, and requireWorkspaceId throws", () => {
        expect(currentWorkspaceId()).toBeNull();
        expect(() => requireWorkspaceId("x")).toThrow(NoWorkspaceError);
    });

    test("survives awaits and does not leak between concurrent runs", async () => {
        const seen: string[] = [];
        await Promise.all(
            ["a", "b", "c"].map((id) =>
                runInWorkspace(id, async () => {
                    await new Promise((r) => setTimeout(r, Math.random() * 10));
                    seen.push(`${id}:${currentWorkspaceId()}`);
                }),
            ),
        );
        expect(seen.sort()).toEqual(["a:a", "b:b", "c:c"]);
        expect(currentWorkspaceId()).toBeNull();
    });

    test("perWorkspace gives each workspace its own state", () => {
        const state = perWorkspace(() => ({ n: 0 }));
        runInWorkspace("a", () => { state().n += 1; });
        runInWorkspace("a", () => { state().n += 1; });
        runInWorkspace("b", () => { state().n += 5; });
        expect(runInWorkspace("a", () => state().n)).toBe(2);
        expect(runInWorkspace("b", () => state().n)).toBe(5);
        expect(() => state()).toThrow(NoWorkspaceError);
    });
});
