import { scopeBuilder, UNSCOPED_TABLES } from "./scope"

// Existing server actions build a service-role client synchronously (`const supabase = createSupabaseAdminClient()`),
// but who is calling, and so which workspace they act on, can only be found asynchronously (cookies, then the
// database). This wrapper bridges the two: `.from(table)` returns a recorder that remembers the chained calls
// (`.select().eq().order()...`) and replays them on a workspace-pinned builder at the moment the query is awaited.
// If no signed-in member can be found, the awaited query rejects and nothing runs.

type Resolve = (what: string) => Promise<string>

function recorder(make: () => Promise<{ builder: any }>) {
    const calls: Array<[PropertyKey, unknown[]]> = [];
    const run = async () => {
        // wrapped in an object so awaiting it can never run the query by accident (a builder is a thenable)
        let { builder } = await make();
        for (const [method, args] of calls) builder = builder[method](...args);
        return builder; // a thenable: awaiting the async function executes the query
    };
    const proxy: any = new Proxy(function () {}, {
        get(_target, prop) {
            if (prop === "then") return (onFulfilled?: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) => run().then(onFulfilled, onRejected);
            if (prop === "catch") return (onRejected?: (e: unknown) => unknown) => run().catch(onRejected);
            if (prop === "finally") return (onFinally?: () => void) => run().finally(onFinally);
            return (...args: unknown[]) => {
                calls.push([prop, args]);
                return proxy;
            };
        },
    });
    return proxy;
}

export function deferredScope<C extends object>(raw: C, resolve: Resolve): C {
    return new Proxy(raw, {
        get(target, prop) {
            const t = target as any;
            if (prop === "from") {
                return (table: string) => {
                    if (UNSCOPED_TABLES.has(table)) return t.from(table);
                    return recorder(async () => {
                        const workspaceId = await resolve(`table "${table}"`); // first: with nobody signed in, nothing is built
                        return { builder: scopeBuilder(t.from(table), workspaceId) };
                    });
                };
            }
            const value = t[prop as string];
            return typeof value === "function" ? value.bind(target) : value;
        },
    });
}
