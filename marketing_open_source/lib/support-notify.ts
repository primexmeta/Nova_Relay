// Tells the staff side that something happened on a ticket, so it can email the people who asked to hear about it.
// The staff console and its recipient list live in the admin panel, so this is a plain HTTP call to admin-worker.
// Best effort: a ticket must never fail to be created because an email could not be sent.

export async function notifyStaff(event: { kind: "created" | "replied"; ticketId: string; ref: string; subject: string; workspaceName: string; category: string | null }) {
    const base = process.env.ADMIN_WORKER_URL
    const secret = process.env.SUPPORT_WEBHOOK_SECRET
    if (!base || !secret) return
    try {
        await fetch(`${base.replace(/\/+$/, "")}/support/notify`, {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-support-secret": secret },
            body: JSON.stringify(event),
            cache: "no-store",
            signal: AbortSignal.timeout(5000),
        })
    } catch (error) {
        console.warn("Could not notify support staff:", error instanceof Error ? error.message : error)
    }
}
