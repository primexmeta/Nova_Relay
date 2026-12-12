// KEEP IN SYNC with apps/worker/src/config/src/scope.ts (same wrapper, same tests). The web app and the worker both pin
// every table query to one workspace through this file.
// Pure helpers that make a PostgREST query builder workspace-scoped. Kept free of any client import so they
// can be unit-tested against a fake builder.

/** Tables that do not belong to one workspace. Everything else is scoped, so a new table fails closed. */
export const UNSCOPED_TABLES = new Set(["users_profile", "project_logs", "workspaces", "workspace_members"]);

const withWorkspace = <T>(value: T, workspaceId: string): T =>
    (Array.isArray(value)
        ? value.map((row) => ({ ...row, workspace_id: workspaceId }))
        : { ...(value as object), workspace_id: workspaceId }) as T;

/** An update may never move a row to another workspace. */
const withoutWorkspace = <T>(value: T): T => {
    if (!value || typeof value !== "object") return value;
    const { workspace_id: _ignored, ...rest } = value as Record<string, unknown>;
    return rest as T;
};

/** The unique keys are (workspace_id, ...), so an upsert's conflict target has to say so. */
const scopeConflictTarget = (onConflict: string): string => {
    const cols = onConflict.split(",").map((c) => c.trim()).filter(Boolean);
    return cols.includes("workspace_id") ? cols.join(",") : ["workspace_id", ...cols].join(",");
};

export function scopeBuilder<Q extends object>(builder: Q, workspaceId: string): Q {
    return new Proxy(builder, {
        get(target, prop) {
            const b = target as any;
            switch (prop) {
                case "select":
                    return (...args: unknown[]) => b.select(...args).eq("workspace_id", workspaceId);
                case "insert":
                    return (values: unknown, options?: unknown) => b.insert(withWorkspace(values, workspaceId), options);
                case "upsert":
                    return (values: unknown, options?: { onConflict?: string }) =>
                        b.upsert(
                            withWorkspace(values, workspaceId),
                            options?.onConflict ? { ...options, onConflict: scopeConflictTarget(options.onConflict) } : options,
                        );
                case "update":
                    return (values: unknown, options?: unknown) => b.update(withoutWorkspace(values), options).eq("workspace_id", workspaceId);
                case "delete":
                    return (options?: unknown) => b.delete(options).eq("workspace_id", workspaceId);
                default: {
                    const value = b[prop as string];
                    return typeof value === "function" ? value.bind(target) : value;
                }
            }
        },
    });
}

/**
 * Wrap a Supabase client so every table query is pinned to a workspace. `workspaceId(what)` is asked at the moment of
 * the query (not when the client is made), so one client serves every workspace; it should throw when there is none.
 * Everything that is not `.from()` (auth, storage, rpc) passes straight through.
 */
export function scopeClient<C extends object>(raw: C, workspaceId: (what: string) => string): C {
    return new Proxy(raw, {
        get(target, prop) {
            const t = target as any;
            if (prop === "from") {
                return (table: string) => {
                    const query = t.from(table);
                    return UNSCOPED_TABLES.has(table) ? query : scopeBuilder(query, workspaceId(`table "${table}"`));
                };
            }
            const value = t[prop as string];
            return typeof value === "function" ? value.bind(target) : value;
        },
    });
}
