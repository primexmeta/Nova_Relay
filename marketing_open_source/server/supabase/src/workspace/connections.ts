import { supabaseUnscoped, log } from "../../../config";

// whatsapp_connections: one row per workspace (primary key) and one workspace per phone number (unique). The
// worker writes it; the dashboard only reads it. These run before/outside a request context, hence unscoped.

export interface ConnectionRow {
    workspace_id: string;
    auth_client_id: string;
    phone_number: string | null;
    status: string;
    status_detail: string | null;
    desired: boolean;
}

const COLUMNS = "workspace_id, auth_client_id, phone_number, status, status_detail, desired";

/** The workspace's connection row, created on first use. The saved-login name defaults to ws-<id>. */
export const ensureConnection = async (workspaceId: string): Promise<ConnectionRow> => {
    const found = await supabaseUnscoped.from("whatsapp_connections").select(COLUMNS).eq("workspace_id", workspaceId).maybeSingle();
    if (found.data) return found.data as ConnectionRow;

    const created = await supabaseUnscoped
        .from("whatsapp_connections")
        .insert({ workspace_id: workspaceId, auth_client_id: `ws-${workspaceId}` })
        .select(COLUMNS)
        .single();
    if (created.error || !created.data) throw new Error(`Could not create the WhatsApp connection: ${created.error?.message}`);
    return created.data as ConnectionRow;
};

export const updateConnection = async (
    workspaceId: string,
    patch: Partial<Pick<ConnectionRow, "status" | "status_detail" | "desired" | "phone_number">> & { last_ready_at?: string },
): Promise<void> => {
    const clean = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
    if (!Object.keys(clean).length) return;
    const { error } = await supabaseUnscoped.from("whatsapp_connections").update(clean).eq("workspace_id", workspaceId);
    if (error) log.warning(`Could not update the WhatsApp connection: ${error.message}`);
};

/**
 * Record that this workspace is logged in as `phoneNumber`. The unique constraint on phone_number means a number
 * already held by another workspace is refused (Postgres error 23505), and that is the answer here.
 */
export const claimPhoneNumber = async (workspaceId: string, phoneNumber: string): Promise<{ ok: true } | { ok: false }> => {
    const { error } = await supabaseUnscoped.from("whatsapp_connections").update({ phone_number: phoneNumber }).eq("workspace_id", workspaceId);
    if (!error) return { ok: true };
    if (error.code === "23505") return { ok: false };
    // Anything else is a database hiccup, not a conflict: do not log the user out over it.
    log.warning(`Could not record the connected number: ${error.message}`);
    return { ok: true };
};

export const listDesiredConnections = async (): Promise<ConnectionRow[]> => {
    const { data, error } = await supabaseUnscoped.from("whatsapp_connections").select(COLUMNS).eq("desired", true);
    if (error) {
        log.error(`Could not list WhatsApp connections: ${error.message}`);
        return [];
    }
    return (data ?? []) as ConnectionRow[];
};
