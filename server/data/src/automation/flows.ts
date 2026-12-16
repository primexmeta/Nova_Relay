// Conditional flows (the "Conditions based" card): list, create, edit, delete.
// Shared by the dashboard, /v1/flows and the automation MCP server.

import { getDb } from "../../../../lib/db";
import { okResult, errResult, type ServiceResult } from "../../../config/src/apiResult";

export type FlowStep = {
    id: string;
    message: string;
    options: Array<{ match: string[]; next_step: string | null }>;
    fallback_step: string | null;
};

export type Flow = {
    id: string;
    platform: "whatsapp";
    name: string;
    description: string | null;
    is_active: boolean;
    trigger_keywords: string[];
    steps: FlowStep[];
    created_at: string;
    updated_at: string;
};

export type FlowInput = {
    name?: string;
    description?: string | null;
    is_active?: boolean;
    trigger_keywords?: string[];
    steps?: FlowStep[];
};

const MAX_STEPS = 100;

/** Check and tidy the fields given. Returns the problem, or the values to write. */
const clean = (input: FlowInput, creating: boolean): { values: Record<string, unknown> } | { problem: string } => {
    const values: Record<string, unknown> = {};
    if (input.name !== undefined || creating) {
        const name = typeof input.name === "string" ? input.name.trim() : "";
        if (!name) return { problem: "name is required" };
        if (name.length > 200) return { problem: "name is longer than 200 characters" };
        values.name = name;
    }
    if (input.description !== undefined) {
        if (input.description !== null && typeof input.description !== "string") return { problem: "description must be text or null" };
        values.description = input.description?.trim() || null;
    }
    if (input.is_active !== undefined) {
        if (typeof input.is_active !== "boolean") return { problem: "is_active must be true or false" };
        values.is_active = input.is_active;
    }
    if (input.trigger_keywords !== undefined) {
        if (!Array.isArray(input.trigger_keywords)) return { problem: "trigger_keywords must be a list of words" };
        values.trigger_keywords = Array.from(new Set(input.trigger_keywords.map((k) => String(k).trim()).filter(Boolean))).slice(0, 200);
    }
    if (input.steps !== undefined) {
        if (!Array.isArray(input.steps)) return { problem: "steps must be a list" };
        if (input.steps.length > MAX_STEPS) return { problem: `max ${MAX_STEPS} steps` };
        const ids = new Set<string>();
        for (const [i, s] of input.steps.entries()) {
            if (!s || typeof s !== "object" || typeof s.id !== "string" || !s.id.trim()) return { problem: `step ${i + 1} needs an id` };
            if (ids.has(s.id)) return { problem: `step id "${s.id}" is used twice` };
            ids.add(s.id);
            if (typeof s.message !== "string") return { problem: `step "${s.id}" needs a message` };
            if (s.options !== undefined && !Array.isArray(s.options)) return { problem: `step "${s.id}": options must be a list` };
        }
        values.steps = input.steps.map((s) => ({
            id: s.id,
            message: s.message,
            options: (s.options ?? []).map((o) => ({
                match: Array.isArray(o?.match) ? o.match.map((m) => String(m)) : [],
                next_step: typeof o?.next_step === "string" ? o.next_step : null,
            })),
            fallback_step: typeof s.fallback_step === "string" ? s.fallback_step : null,
        }));
    }
    return { values };
};

export const listFlows = async (): Promise<ServiceResult<Flow[]>> => {
    const { data, error } = await getDb()
        .from("conditional_flows")
        .select("*")
        .eq("platform", "whatsapp")
        .order("created_at", { ascending: false });
    if (error) return errResult("internal", error.message);
    return okResult((data ?? []) as Flow[]);
};

export const getFlow = async (id: string): Promise<ServiceResult<Flow>> => {
    const { data, error } = await getDb().from("conditional_flows").select("*").eq("id", id).maybeSingle();
    if (error) return errResult("internal", error.message);
    if (!data) return errResult("not_found", `No flow with id ${id}`);
    return okResult(data as Flow);
};

/** New flow. Only `name` is required; it starts active with no steps unless given. */
export const createFlow = async (input: FlowInput): Promise<ServiceResult<Flow>> => {
    const c = clean(input, true);
    if ("problem" in c) return errResult("invalid_input", c.problem);
    const { data, error } = await getDb()
        .from("conditional_flows")
        .insert({ platform: "whatsapp", trigger_keywords: [], steps: [], is_active: true, description: null, ...c.values })
        .select("*")
        .single();
    if (error) return errResult("internal", error.message);
    return okResult(data as Flow);
};

/** Change only the fields given. */
export const updateFlow = async (id: string, input: FlowInput): Promise<ServiceResult<Flow>> => {
    const c = clean(input, false);
    if ("problem" in c) return errResult("invalid_input", c.problem);
    if (!Object.keys(c.values).length) return errResult("invalid_input", "Nothing to change: give name, description, is_active, trigger_keywords or steps");
    const { data, error } = await getDb()
        .from("conditional_flows")
        .update({ ...c.values, updated_at: new Date().toISOString() })
        .eq("id", id)
        .select("*");
    if (error) return errResult("internal", error.message);
    const row = (data ?? [])[0];
    if (!row) return errResult("not_found", `No flow with id ${id}`);
    return okResult(row as Flow);
};

export const deleteFlow = async (id: string): Promise<ServiceResult<{ id: string; deleted: true }>> => {
    const { data, error } = await getDb().from("conditional_flows").delete().eq("id", id).select("id");
    if (error) return errResult("internal", error.message);
    if (!(data ?? []).length) return errResult("not_found", `No flow with id ${id}`);
    return okResult({ id, deleted: true });
};
