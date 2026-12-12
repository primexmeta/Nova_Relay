import { AsyncLocalStorage } from "node:async_hooks";

// Which workspace the current piece of work belongs to. Set once at the edge (an authenticated request, an
// inbound message on a workspace's WhatsApp session, a scheduler tick for one workspace) and read by the
// database client, so no query has to remember to filter. Work that runs with no workspace and touches a
// workspace-scoped table throws instead of guessing.
const store = new AsyncLocalStorage<{ workspaceId: string }>();

export class NoWorkspaceError extends Error {
    constructor(what = "this operation") {
        super(`No workspace in scope for ${what}. Wrap it in runInWorkspace(), or use the unscoped client on purpose.`);
        this.name = "NoWorkspaceError";
    }
}

export const runInWorkspace = <T>(workspaceId: string, fn: () => T): T => store.run({ workspaceId }, fn);

export const currentWorkspaceId = (): string | null => store.getStore()?.workspaceId ?? null;

export const requireWorkspaceId = (what?: string): string => {
    const id = currentWorkspaceId();
    if (!id) throw new NoWorkspaceError(what);
    return id;
};

/**
 * State that must not leak between workspaces (timers, caches, "busy" flags). Returns an accessor that gives
 * the current workspace its own value, created on first use.
 *
 *   const state = perWorkspace(() => ({ pausedUntil: null as Date | null }));
 *   state().pausedUntil = new Date();
 */
export const perWorkspace = <T>(init: () => T): (() => T) => {
    const byWorkspace = new Map<string, T>();
    return () => {
        const id = requireWorkspaceId("per-workspace state");
        let value = byWorkspace.get(id);
        if (value === undefined) {
            value = init();
            byWorkspace.set(id, value);
        }
        return value;
    };
};

/** Same, but for code that already knows the id (the scheduler loop) rather than reading the context. */
export const perWorkspaceById = <T>(init: () => T) => {
    const byWorkspace = new Map<string, T>();
    return {
        get(id: string): T {
            let value = byWorkspace.get(id);
            if (value === undefined) {
                value = init();
                byWorkspace.set(id, value);
            }
            return value;
        },
        delete: (id: string) => byWorkspace.delete(id),
        ids: () => [...byWorkspace.keys()],
    };
};
