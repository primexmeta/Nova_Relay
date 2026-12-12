// Real-database check of the workspace-scoped client: the production wrapper (scope.ts) driving a real PostgREST
// in front of a Postgres built from the live schema + migrations. Skipped unless PGRST_URL is set:
//
//   docker run -d --name pgrst --link pgt:db -p 54398:3000 -e PGRST_DB_URI=postgres://postgres:pw@db:5432/t \
//     -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=anon -e PGRST_JWT_SECRET=<32+ chars> postgrest/postgrest
//   PGRST_URL=http://127.0.0.1:54398 PGRST_JWT_SECRET=<same> bun test src/config/src/scoped.integration.test.ts
import { beforeAll, describe, expect, test } from "bun:test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import jwt from "jsonwebtoken";
import { scopeClient } from "./scope";
import { currentWorkspaceId, NoWorkspaceError, requireWorkspaceId, runInWorkspace } from "./workspace";

const url = process.env.PGRST_URL;
const secret = process.env.PGRST_JWT_SECRET ?? "";
const A = "10000000-0000-0000-0000-00000000000a";
const B = "10000000-0000-0000-0000-00000000000b";

describe.skipIf(!url)("scoped client against a real PostgREST", () => {
    let raw: SupabaseClient<any>;
    let db: typeof raw;

    beforeAll(async () => {
        const token = jwt.sign({ role: "service_role" }, secret);
        // supabase-js talks to <url>/rest/v1; a bare PostgREST serves the same API at the root
        const rewrite = ((input: any, init: any) => fetch(String(input).replace("/rest/v1/", "/"), init)) as typeof fetch;
        raw = createClient<any>(url!, token, { auth: { persistSession: false }, global: { fetch: rewrite } });
        db = scopeClient(raw, requireWorkspaceId);
        // two workspaces exist (the SQL suite created A and B; make sure when run on its own)
        await raw.from("workspaces").upsert([{ id: A, name: "A" }, { id: B, name: "B" }]);
        await raw.from("settings").delete().in("workspace_id", [A, B]);
        await raw.from("contacts").delete().in("workspace_id", [A, B]);
    });

    test("outside a workspace a scoped table throws instead of guessing", () => {
        expect(currentWorkspaceId()).toBeNull();
        expect(() => db.from("contacts")).toThrow(NoWorkspaceError);
    });

    test("unscoped tables work without a workspace", async () => {
        const { error } = await db.from("workspaces").select("id").limit(1);
        expect(error).toBeNull();
    });

    test("insert stamps the workspace; select sees only its own", async () => {
        await runInWorkspace(A, async () => {
            const { error } = await db.from("contacts").insert({ email: "one@x.test" });
            expect(error).toBeNull();
        });
        await runInWorkspace(B, async () => {
            const { data } = await db.from("contacts").select("email");
            expect(data).toEqual([]);
        });
        const { data } = await runInWorkspace(A, () => db.from("contacts").select("email, workspace_id"));
        expect(data).toEqual([{ email: "one@x.test", workspace_id: A }]);
    });

    test("the same unique value can exist in two workspaces", async () => {
        const a = await runInWorkspace(A, () => db.from("contacts").insert({ email: "same@x.test" }));
        const b = await runInWorkspace(B, () => db.from("contacts").insert({ email: "same@x.test" }));
        expect(a.error).toBeNull();
        expect(b.error).toBeNull();
        // ...but not twice inside one
        const dup = await runInWorkspace(A, () => db.from("contacts").insert({ email: "same@x.test" }));
        expect(dup.error?.code).toBe("23505");
    });

    test("upsert with onConflict hits the right row in each workspace", async () => {
        await runInWorkspace(A, () => db.from("settings").upsert({ key: "k", value: "a1" }, { onConflict: "key" }));
        await runInWorkspace(B, () => db.from("settings").upsert({ key: "k", value: "b1" }, { onConflict: "key" }));
        await runInWorkspace(A, () => db.from("settings").upsert({ key: "k", value: "a2" }, { onConflict: "key" }));
        const rows = (await raw.from("settings").select("workspace_id, value").eq("key", "k").in("workspace_id", [A, B])).data ?? [];
        expect(rows.sort((x: any, y: any) => x.workspace_id.localeCompare(y.workspace_id))).toEqual([
            { workspace_id: A, value: "a2" },
            { workspace_id: B, value: "b1" },
        ]);
    });

    test("update and delete only touch the caller's rows", async () => {
        await runInWorkspace(A, () => db.from("settings").update({ value: "changed" }).eq("key", "k"));
        const afterUpdate = (await raw.from("settings").select("workspace_id, value").eq("key", "k").in("workspace_id", [A, B])).data ?? [];
        expect(afterUpdate.find((r: any) => r.workspace_id === B)?.value).toBe("b1");
        expect(afterUpdate.find((r: any) => r.workspace_id === A)?.value).toBe("changed");

        await runInWorkspace(A, () => db.from("settings").delete().eq("key", "k"));
        const afterDelete = (await raw.from("settings").select("workspace_id").eq("key", "k").in("workspace_id", [A, B])).data ?? [];
        expect(afterDelete).toEqual([{ workspace_id: B }]);
    });

    test("an update cannot move a row to another workspace", async () => {
        await runInWorkspace(B, () => db.from("settings").update({ value: "moved", workspace_id: A }).eq("key", "k"));
        const row = (await raw.from("settings").select("workspace_id, value").eq("key", "k").in("workspace_id", [A, B])).data ?? [];
        expect(row).toEqual([{ workspace_id: B, value: "moved" }]);
    });

    test("concurrent requests for different workspaces do not mix", async () => {
        await Promise.all(
            [A, B].flatMap((ws) =>
                Array.from({ length: 5 }, (_, i) =>
                    runInWorkspace(ws, async () => {
                        await new Promise((r) => setTimeout(r, Math.random() * 20));
                        await db.from("contacts").insert({ email: `c${i}-${ws.slice(-1)}@race.test` });
                    }),
                ),
            ),
        );
        const a = (await raw.from("contacts").select("email").eq("workspace_id", A).like("email", "%@race.test")).data ?? [];
        const b = (await raw.from("contacts").select("email").eq("workspace_id", B).like("email", "%@race.test")).data ?? [];
        expect(a.length).toBe(5);
        expect(b.length).toBe(5);
        expect(a.every((r: any) => r.email.endsWith("a@race.test") || r.email.includes("-a@"))).toBe(true);
    });

    test("natural-key tables: the same card in two workspaces, state follows its own card", async () => {
        for (const ws of [A, B]) {
            await runInWorkspace(ws, async () => {
                await db.from("automations").upsert({ key: "faq", enabled: ws === A, config: { n: ws.slice(-1) } });
                await db.from("automation_state").upsert({ automation_key: "faq", state_key: "s", data: { owner: ws.slice(-1) } }, { onConflict: "automation_key,state_key" });
            });
        }
        const a = await runInWorkspace(A, () => db.from("automation_state").select("data").eq("automation_key", "faq").maybeSingle());
        const b = await runInWorkspace(B, () => db.from("automation_state").select("data").eq("automation_key", "faq").maybeSingle());
        expect(a.data?.data).toEqual({ owner: "a" });
        expect(b.data?.data).toEqual({ owner: "b" });
    });
});
