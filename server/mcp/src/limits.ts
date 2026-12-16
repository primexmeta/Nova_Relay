// Owner-set daily limits for AI apps on MCP, and the 2-minute repeat guard for creates.
// Reads are never limited. Create, edit and delete count as changes; a delete also counts as a delete.
// The day is a UTC day. Only OAuth callers are limited (stdio and in-process tests are not).
// Imports only lib/db and the catalogue, so the MCP page (Next) can use it too.

import { createHash } from "node:crypto";
import { getDb } from "../../../lib/db";
import type { McpLevel } from "../../../lib/mcp/catalogue";

export type McpLimits = { changes: number; perApp: number; deletes: number };

/** What an owner has not set: enough for real work, low enough that a runaway loop stops the same day. */
export const DEFAULT_LIMITS: McpLimits = { changes: 500, perApp: 200, deletes: 20 };
export const LIMIT_MAX = 100_000;

/** A create sent again with the same details inside this long is a repeat, not a second request. */
export const REPEAT_WINDOW_SECONDS = 120;

export const REPEAT_MESSAGE =
    "That looks like a repeat: the same thing, with the same details, was done a moment ago, so it was not done a second time. If you do want another, change something in it or wait a couple of minutes.";

const COUNT_FAILED = "Could not check the daily limit just now, so nothing was changed. Try again in a moment.";
const ALL = "*";

const dayOf = (d: Date): string => d.toISOString().slice(0, 10);

const nextMidnight = (now: Date): Date => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));

/** "5 h 12 min", "40 min", "1 min" */
const waitText = (now: Date): string => {
    const mins = Math.max(1, Math.ceil((nextMidnight(now).getTime() - now.getTime()) / 60_000));
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (!h) return `${m} min`;
    return m ? `${h} h ${m} min` : `${h} h`;
};

/** JSON with the keys in a fixed order, so the same details always give the same text. */
export const stableStringify = (value: unknown): string => {
    if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
    if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
    const entries = Object.entries(value as Record<string, unknown>)
        .filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(",")}}`;
};

/** The same tool with the same details gives the same fingerprint, whatever order the details came in. */
export const fingerprint = (tool: string, args: unknown): string =>
    createHash("sha256").update(`${tool}\n${stableStringify(args ?? {})}`).digest("hex");

/** Why a change was held back, in words an AI app can pass on. */
export const limitMessage = (kind: "all" | "app" | "deletes", limits: McpLimits, now: Date = new Date()): string => {
    const reset = `It starts again at midnight UTC (in ${waitText(now)}). The owner can change it on the MCP page.`;
    const n = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
    if (kind === "all") return `The limit of ${n(limits.changes, "change")} a day through AI apps has been reached. ${reset}`;
    if (kind === "app") return `This app has made its ${n(limits.perApp, "change")} for today. ${reset}`;
    return `The limit of ${n(limits.deletes, "delete")} a day through AI apps has been reached. ${reset}`;
};

export const getMcpLimits = async (): Promise<McpLimits> => {
    const { data } = await getDb()
        .from("mcp_settings")
        .select("daily_changes_limit, daily_changes_per_app_limit, daily_deletes_limit")
        .limit(1)
        .maybeSingle();
    return {
        changes: data?.daily_changes_limit ?? DEFAULT_LIMITS.changes,
        perApp: data?.daily_changes_per_app_limit ?? DEFAULT_LIMITS.perApp,
        deletes: data?.daily_deletes_limit ?? DEFAULT_LIMITS.deletes,
    };
};

const isLimit = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= LIMIT_MAX;

export const saveMcpLimits = async (input: unknown): Promise<{ data: McpLimits } | { error: string }> => {
    const i = (input ?? {}) as Partial<Record<keyof McpLimits, unknown>>;
    if (!isLimit(i.changes) || !isLimit(i.perApp) || !isLimit(i.deletes)) {
        return { error: "Each limit must be a whole number from 0 to 100,000." };
    }
    const limits: McpLimits = { changes: i.changes, perApp: i.perApp, deletes: i.deletes };
    const row = {
        daily_changes_limit: limits.changes,
        daily_changes_per_app_limit: limits.perApp,
        daily_deletes_limit: limits.deletes,
        updated_at: new Date().toISOString(),
    };
    const db = getDb();
    const { data: existing, error: readError } = await db.from("mcp_settings").select("id").limit(1).maybeSingle();
    if (readError) return { error: readError.message };
    const { error } = existing
        ? await db.from("mcp_settings").update(row).eq("id", existing.id)
        : await db.from("mcp_settings").insert(row);
    if (error) return { error: error.message };
    return { data: limits };
};

type UsageRow = { connection_key: string; changes: number; deletes: number };

export const getMcpUsageToday = async (): Promise<{ changes: number; deletes: number; perApp: Record<string, number>; resetsAt: string }> => {
    const now = new Date();
    const { data } = await getDb().from("mcp_usage").select("connection_key, changes, deletes").eq("day", dayOf(now));
    const rows = (data ?? []) as UsageRow[];
    const all = rows.find((r) => r.connection_key === ALL);
    const perApp: Record<string, number> = {};
    for (const r of rows) if (r.connection_key !== ALL) perApp[r.connection_key] = r.changes;
    return { changes: all?.changes ?? 0, deletes: all?.deletes ?? 0, perApp, resetsAt: nextMidnight(now).toISOString() };
};

// Check-and-count runs one at a time in this process, so many calls at once cannot all pass a limit with room
// for one. HTTP MCP runs in the one app process; stdio is not limited.
let lock: Promise<unknown> = Promise.resolve();
const serial = <T>(fn: () => Promise<T>): Promise<T> => {
    const next = lock.then(fn, fn);
    lock = next.catch(() => undefined);
    return next;
};

const must = <T>(r: { data: T; error: { message: string } | null }): T => {
    if (r.error) throw new Error(r.error.message);
    return r.data;
};

const readUsage = async (day: string, key: string): Promise<UsageRow | null> =>
    must(await getDb().from("mcp_usage").select("connection_key, changes, deletes").eq("day", day).eq("connection_key", key).maybeSingle()) as UsageRow | null;

const bump = async (day: string, key: string, current: UsageRow | null, isDelete: boolean): Promise<void> => {
    const db = getDb();
    const updated_at = new Date().toISOString();
    if (current) {
        must(await db.from("mcp_usage")
            .update({ changes: current.changes + 1, deletes: current.deletes + (isDelete ? 1 : 0), updated_at })
            .eq("day", day)
            .eq("connection_key", key));
    } else {
        must(await db.from("mcp_usage").insert({ day, connection_key: key, changes: 1, deletes: isDelete ? 1 : 0, updated_at }));
    }
};

/**
 * Whether a change may go ahead (null), or the plain reason it may not. Reads always go ahead.
 * Order: all apps, this app, deletes; then the repeat guard for creates. Counted before the tool runs.
 * `tool` is the permission name (alias resolved), so an alias and its target share counts and fingerprints.
 * If the count cannot be taken the change waits: not knowing is not a reason to let it through.
 */
export const gateChange = (i: { tool: string; level: McpLevel; args: unknown; grantId: string }): Promise<string | null> => {
    if (i.level === "read") return Promise.resolve(null);
    return serial(async () => {
        try {
            const now = new Date();
            const day = dayOf(now);
            const isDelete = i.level === "delete";
            const limits = await getMcpLimits();
            const all = await readUsage(day, ALL);
            const app = await readUsage(day, i.grantId);
            if ((all?.changes ?? 0) >= limits.changes) return limitMessage("all", limits, now);
            if ((app?.changes ?? 0) >= limits.perApp) return limitMessage("app", limits, now);
            if (isDelete && (all?.deletes ?? 0) >= limits.deletes) return limitMessage("deletes", limits, now);
            await bump(day, ALL, all, isDelete);
            await bump(day, i.grantId, app, isDelete);

            // Only a create can be done twice by mistake: a second edit sets the same thing, a second delete finds nothing.
            if (i.level === "create") {
                const db = getDb();
                const fp = fingerprint(i.tool, i.args);
                const mark = must(await db.from("mcp_repeat_guard").select("at").eq("fingerprint", fp).maybeSingle()) as { at: string | Date } | null;
                if (mark && new Date(mark.at).getTime() > now.getTime() - REPEAT_WINDOW_SECONDS * 1000) return REPEAT_MESSAGE;
                const at = now.toISOString();
                if (mark) must(await db.from("mcp_repeat_guard").update({ at, tool: i.tool }).eq("fingerprint", fp));
                else must(await db.from("mcp_repeat_guard").insert({ fingerprint: fp, tool: i.tool, at }));
            }
            return null;
        } catch {
            return COUNT_FAILED;
        }
    });
};

/** A create that failed did not happen: take its repeat mark off so a fixed retry goes through at once. */
export const releaseClaim = async (i: { tool: string; level: McpLevel; args: unknown }): Promise<void> => {
    if (i.level !== "create") return;
    await getDb().from("mcp_repeat_guard").delete().eq("fingerprint", fingerprint(i.tool, i.args)).then(undefined, () => undefined);
};
