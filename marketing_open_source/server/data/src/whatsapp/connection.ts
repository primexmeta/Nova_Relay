import { db, log } from "../../../config";

// whatsapp_connections: always one row (id = 1), the state of the QR-linked WhatsApp Web session. The server writes
// it; the dashboard reads it to show the connect / reconnect screen.

export interface ConnectionRow {
    phone_number: string | null;
    status: string;
    status_detail: string | null;
    desired: boolean;
    last_ready_at: string | null;
}

const COLUMNS = "phone_number, status, status_detail, desired, last_ready_at";

/** The connection row (the baseline migration seeds it; it is recreated if someone deleted it). */
export const getConnection = async (): Promise<ConnectionRow | null> => {
    const found = await db.from("whatsapp_connections").select(COLUMNS).eq("id", 1).maybeSingle();
    if (found.error) {
        log.warning(`Could not read the WhatsApp connection: ${found.error.message}`);
        return null;
    }
    if (found.data) return found.data as ConnectionRow;

    const created = await db.from("whatsapp_connections").upsert({ id: 1 }, { onConflict: "id" }).select(COLUMNS).single();
    if (created.error) {
        log.warning(`Could not create the WhatsApp connection: ${created.error.message}`);
        return null;
    }
    return created.data as ConnectionRow;
};

/** The connection row, read only: never creates it (status endpoints must not write, F16). Null when missing or unreadable. */
export const readConnection = async (): Promise<ConnectionRow | null> => {
    const { data, error } = await db.from("whatsapp_connections").select(COLUMNS).eq("id", 1).maybeSingle();
    if (error) {
        log.warning(`Could not read the WhatsApp connection: ${error.message}`);
        return null;
    }
    return (data as ConnectionRow | null) ?? null;
};

export const updateConnection = async (
    patch: Partial<Pick<ConnectionRow, "status" | "status_detail" | "desired" | "phone_number" | "last_ready_at">>,
): Promise<void> => {
    const clean = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
    if (!Object.keys(clean).length) return;
    const { error } = await db.from("whatsapp_connections").upsert({ id: 1, ...clean }, { onConflict: "id" });
    if (error) log.warning(`Could not update the WhatsApp connection: ${error.message}`);
};
