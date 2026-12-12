import { supabaseUnscoped, log, runInWorkspace } from "../../../config";

// Cross-workspace lookups. These run before any workspace is known (which workspace does this API key belong
// to?) or across all of them (the scheduler's loop), so they use the unscoped client on purpose.

/** The workspace whose API credentials these are, or null. The secret is compared in the database. */
export const findWorkspaceByApiCredentials = async (phoneNumber: string, phoneSecret: string): Promise<string | null> => {
    const { data, error } = await supabaseUnscoped
        .from("whatsapp_api_settings")
        .select("workspace_id")
        .eq("phone_number", phoneNumber)
        .eq("phone_secret", phoneSecret)
        .limit(1);
    if (error) {
        log.error("Error resolving workspace from API credentials");
        return null;
    }
    return data?.[0]?.workspace_id ?? null;
};

export const listWorkspaceIds = async (): Promise<string[]> => {
    const { data, error } = await supabaseUnscoped.from("workspaces").select("id").order("created_at", { ascending: true });
    if (error) {
        log.error(`Error listing workspaces: ${error.message}`);
        return [];
    }
    return (data ?? []).map((w) => w.id as string);
};

export const workspaceExists = async (id: string): Promise<boolean> => {
    const { data } = await supabaseUnscoped.from("workspaces").select("id").eq("id", id).limit(1);
    return Boolean(data?.length);
};

/** The workspace's id when the install has exactly one (the self-hosted shape), otherwise null. */
export const soleWorkspaceId = async (): Promise<string | null> => {
    const { data } = await supabaseUnscoped.from("workspaces").select("id").limit(2);
    return data?.length === 1 ? (data[0]!.id as string) : null;
};

/** Meta's Cloud API connection is saved per workspace in automations (key 'meta_api'). */
export const findWorkspaceByMetaPhoneNumberId = async (phoneNumberId: string): Promise<string | null> => {
    if (!phoneNumberId) return null;
    const { data } = await supabaseUnscoped
        .from("automations")
        .select("workspace_id")
        .eq("key", "meta_api")
        .eq("config->>phone_number_id", phoneNumberId)
        .limit(1);
    return data?.[0]?.workspace_id ?? null;
};

export const findWorkspaceByMetaVerifyToken = async (verifyToken: string): Promise<string | null> => {
    if (!verifyToken) return null;
    const { data } = await supabaseUnscoped
        .from("automations")
        .select("workspace_id")
        .eq("key", "meta_api")
        .eq("config->>verify_token", verifyToken)
        .limit(1);
    return data?.[0]?.workspace_id ?? null;
};

/**
 * Which workspace owns the mailbox an inbound email was sent to. Matches the sender address a workspace saved
 * in its email settings (email_user @ email_domain); on a single-workspace install an unmatched address still
 * belongs to that one workspace.
 */
export const findWorkspaceByInboundAddress = async (toAddress: string | null | undefined): Promise<string | null> => {
    const to = String(toAddress ?? "").trim().toLowerCase().replace(/^.*<(.+)>$/, "$1");
    if (to) {
        const { data } = await supabaseUnscoped.from("settings").select("workspace_id, key, email_user, email_domain");
        const hit = (data ?? []).find((r) => r.email_user && r.email_domain && `${r.email_user}@${r.email_domain}`.toLowerCase() === to);
        if (hit) return hit.workspace_id as string;
    }
    return soleWorkspaceId();
};

/** Run `fn` once for every workspace, one after another, each inside its own workspace context. One failing workspace never stops the rest. */
export const forEachWorkspace = async (fn: (workspaceId: string) => Promise<unknown>): Promise<void> => {
    for (const id of await listWorkspaceIds()) {
        try {
            await runInWorkspace(id, () => fn(id));
        } catch (error) {
            log.error(`[workspace ${id.slice(0, 8)}] ${error instanceof Error ? error.message : String(error)}`);
        }
    }
};
