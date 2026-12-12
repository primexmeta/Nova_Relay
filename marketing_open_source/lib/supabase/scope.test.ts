import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// The web app and the worker pin queries to a workspace with the same wrapper. This keeps the two copies identical;
// the behaviour itself is tested (unit and against a real database) in apps/worker.
test("scope.ts matches the worker's copy", () => {
    const body = (p: string) => readFileSync(p, "utf8").replace(/\r\n/g, "\n").split("\n").filter((l) => !l.startsWith("// KEEP IN SYNC") && !l.startsWith("// every table query to one workspace")).join("\n");
    const web = body(join(import.meta.dir, "scope.ts"));
    const worker = body(join(import.meta.dir, "..", "..", "..", "worker", "src", "config", "src", "scope.ts"));
    expect(web).toBe(worker);
});
