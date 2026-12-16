import { startWhatsAppClient, disconnectWhatsApp, getSessionStatus, getIsClientReady, getCurrentQR, log } from "../../../config";
import { okResult, type ServiceResult } from "../../../config/src/apiResult";
import { readConnection, updateConnection } from "./connection";

// The QR-linked WhatsApp session: status, connect, disconnect. Shared by /v1/whatsapp/* and wa_connect / wa_disconnect.
// "Forget the login" (delete the saved WhatsApp login) is not here: it stays in the dashboard (D11).

export type WhatsAppStatus = {
    status: string;
    ready: boolean;
    has_qr: boolean;
    phone_number: string | null;
    detail: string | null;
    /** the owner wants it connected (it comes back after a restart) */
    desired: boolean | null;
    last_ready_at: string | null;
};

/** Session and connection state. Reads only. */
export const getWhatsAppStatus = async (): Promise<ServiceResult<WhatsAppStatus>> => {
    const connection = await readConnection();
    return okResult({
        status: getSessionStatus(),
        ready: getIsClientReady(),
        has_qr: getCurrentQR() !== null,
        phone_number: connection?.phone_number ?? null,
        detail: connection?.status_detail ?? null,
        desired: connection?.desired ?? null,
        last_ready_at: connection?.last_ready_at ?? null,
    });
};

/** Start the session (a QR code appears when there is no saved login). Answers at once. */
export const connectWhatsApp = async (): Promise<ServiceResult<{ started: true; status: string }>> => {
    // remembered so the session comes back after a restart
    await updateConnection({ desired: true });
    startWhatsAppClient().catch((e) => log.error(`WhatsApp connect failed: ${e instanceof Error ? e.message : String(e)}`));
    return okResult({ started: true, status: getSessionStatus() });
};

/** Log the session out, keeping the saved login so connecting again needs no QR scan. */
export const disconnectWhatsAppSession = async (opts: { forgetLogin?: boolean } = {}): Promise<ServiceResult<{ disconnected: true }>> => {
    await disconnectWhatsApp({ deleteLogin: opts.forgetLogin === true });
    return okResult({ disconnected: true });
};
