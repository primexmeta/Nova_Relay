import { expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

// supabaseUnscoped ignores workspaces. It is for the few places that must work across them; everything else uses
// supabaseAdmin, which is pinned to the workspace in scope. Adding a file here is a deliberate, reviewed decision.
const ALLOWED = [
    "config/index.ts",
    "config/src/supabase.ts",
    "supabase/src/workspace/workspaces.ts",
    "supabase/src/workspace/connections.ts",
];

const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) return name === "node_modules" ? [] : walk(p);
        return p.endsWith(".ts") && !p.endsWith(".test.ts") ? [p] : [];
    });

test("only the cross-workspace modules touch the unscoped client", () => {
    const root = join(import.meta.dir, "..", "..");
    const offenders = walk(root)
        .filter((f) => /\bsupabaseUnscoped\b/.test(readFileSync(f, "utf8")))
        .map((f) => relative(root, f).replaceAll("\\", "/"))
        .filter((f) => !ALLOWED.includes(f));
    expect(offenders).toEqual([]);
});

test("no module reaches around the scoped client with its own service-role client", () => {
    const root = join(import.meta.dir, "..", "..");
    const offenders = walk(root)
        .filter((f) => /createClient\(/.test(readFileSync(f, "utf8")))
        .map((f) => relative(root, f).replaceAll("\\", "/"))
        .filter((f) => f !== "config/src/supabase.ts");
    expect(offenders).toEqual([]);
});
