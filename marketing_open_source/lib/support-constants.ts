// Shared by the customer pages (apps/web) and, mirrored in apps/admin/lib/support-roles.ts, the staff console.
// No server-only imports: client components use the same lists and limits the server enforces.

/** The kinds of problem worth telling apart when triaging. Keep in step with apps/admin/lib/support-roles.ts. */
export const SUPPORT_CATEGORIES = {
    billing: "Billing and plans",
    whatsapp: "WhatsApp connection",
    email: "Email",
    automations: "Automations not working",
    account: "Account and access",
    bug: "Something looks broken",
    other: "Something else",
} as const
export type SupportCategory = keyof typeof SUPPORT_CATEGORIES
export const isSupportCategory = (v: unknown): v is SupportCategory => typeof v === "string" && Object.hasOwn(SUPPORT_CATEGORIES, v)

export const TICKET_STATUS = {
    open: "Open",
    in_progress: "In progress",
    resolved: "Resolved",
    closed: "Closed",
} as const
export type TicketStatus = keyof typeof TICKET_STATUS

export const TICKET_PRIORITY = { low: "Low", normal: "Normal", high: "High", urgent: "Urgent" } as const
export type TicketPriority = keyof typeof TICKET_PRIORITY

export const SUBJECT_LIMITS = { min: 4, max: 140 }
export const DESCRIPTION_LIMITS = { min: 10, max: 5000 }
export const REPLY_LIMITS = { min: 1, max: 5000 }

export const SUPPORT_BUCKET = "support-attachments"
export const MAX_FILES_PER_MESSAGE = 5
export const MAX_FILE_BYTES = 10 * 1024 * 1024
export const ALLOWED_MIME = [
    "image/png", "image/jpeg", "image/gif", "image/webp", "image/heic", "application/pdf", "text/plain", "text/csv",
    "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]

export interface UploadedFile {
    path: string
    name: string
    size: number
    type: string
}

const safeName = (name: string) => name.replace(/[^\w.\-]+/g, "_").replace(/\.{2,}/g, ".").replace(/^\.+/, "").slice(-80) || "file"

/** Where a file goes in the bucket: the first segment is the ticket, which names the workspace that may read it. */
export const uploadPath = (ticketId: string, fileName: string) => `${ticketId}/${crypto.randomUUID()}-${safeName(fileName)}`

/**
 * What the server will accept from the browser's "I uploaded these" list: at most 5, each a path inside this ticket's
 * folder (no `..`, no other ticket's folder), each within the size and type limits.
 */
export function uploadsFor(ticketId: string, uploads: unknown): { ok: true; files: UploadedFile[] } | { ok: false; error: string } {
    if (uploads === undefined || uploads === null || uploads === "") return { ok: true, files: [] }
    if (!Array.isArray(uploads)) return { ok: false, error: "The attachment list is not valid" }
    if (uploads.length > MAX_FILES_PER_MESSAGE) return { ok: false, error: `Attach at most ${MAX_FILES_PER_MESSAGE} files` }
    const files: UploadedFile[] = []
    for (const u of uploads) {
        const path = typeof u?.path === "string" ? u.path : ""
        const name = typeof u?.name === "string" ? u.name : ""
        const size = Number(u?.size)
        const type = typeof u?.type === "string" ? u.type : ""
        if (!path.startsWith(`${ticketId}/`) || path.includes("..") || path.slice(ticketId.length + 1).includes("/")) return { ok: false, error: "An attachment is not valid" }
        if (!name || !Number.isFinite(size) || size <= 0 || size > MAX_FILE_BYTES) return { ok: false, error: `Each file must be under ${MAX_FILE_BYTES / 1024 / 1024} MB` }
        if (!ALLOWED_MIME.includes(type)) return { ok: false, error: `${name}: this file type is not allowed` }
        files.push({ path, name, size, type })
    }
    return { ok: true, files }
}
