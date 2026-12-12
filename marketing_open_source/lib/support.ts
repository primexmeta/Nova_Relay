import { rawAdmin, workspaceAdmin } from "@/lib/supabase/admin"
import {
    ALLOWED_MIME, MAX_FILE_BYTES, SUPPORT_BUCKET, uploadPath, type SupportCategory, type TicketPriority, type TicketStatus, type UploadedFile,
} from "@/lib/support-constants"

// The customer side of support. Every query goes through workspaceAdmin(), pinned to the signed-in member's workspace, so a
// ticket id from another workspace is simply not found. Staff work on the same rows from the admin panel.

export interface Ticket {
    id: string
    ref: string
    subject: string
    description: string
    category: SupportCategory | null
    status: TicketStatus
    priority: TicketPriority
    created_by_email: string | null
    created_at: string
    last_activity_at: string
}

export interface TicketAttachment {
    id: string
    message_id: string | null
    file_name: string
    mime_type: string | null
    size_bytes: number | null
    url: string | null
}

export interface TicketMessage {
    id: string
    author_kind: "customer" | "staff"
    author_label: string | null
    body: string
    created_at: string
    attachments: TicketAttachment[]
}

const TICKET_COLS = "id, ref, subject, description, category, status, priority, created_by_email, created_at, last_activity_at"

export async function createTicket(input: { userId: string; email: string | null; subject: string; description: string; category: SupportCategory | null }) {
    const { data, error } = await workspaceAdmin()
        .from("support_tickets")
        .insert({
            created_by: input.userId,
            created_by_email: input.email,
            subject: input.subject.trim(),
            description: input.description.trim(),
            category: input.category,
        })
        .select("id, ref, subject, category")
        .single()
    if (error || !data) throw new Error(error?.message ?? "Could not create the ticket")

    // the description is the first message of the thread, so the conversation reads in one place
    const { error: messageError } = await workspaceAdmin().from("support_ticket_messages").insert({
        ticket_id: data.id,
        author_kind: "customer",
        author_user: input.userId,
        author_label: input.email,
        body: input.description.trim(),
    })
    if (messageError) throw new Error(messageError.message)
    return data as { id: string; ref: string; subject: string; category: SupportCategory | null }
}

export async function listTickets(): Promise<Ticket[]> {
    const { data, error } = await workspaceAdmin().from("support_tickets").select(TICKET_COLS).order("last_activity_at", { ascending: false }).limit(100)
    if (error) throw new Error(error.message)
    return (data ?? []) as Ticket[]
}

/** The ticket and its conversation as the customer sees it: no internal notes, attachments as one-hour links. */
export async function readTicket(id: string): Promise<{ ticket: Ticket; messages: TicketMessage[] } | null> {
    const db = workspaceAdmin()
    const { data: ticket } = await db.from("support_tickets").select(TICKET_COLS).eq("id", id).maybeSingle()
    if (!ticket) return null

    const [{ data: messages }, { data: attachments }] = await Promise.all([
        db.from("support_ticket_messages").select("id, author_kind, author_label, body, created_at").eq("ticket_id", id).eq("is_internal", false).order("created_at"),
        db.from("support_ticket_attachments").select("id, message_id, file_name, mime_type, size_bytes, storage_path").eq("ticket_id", id).order("created_at"),
    ])

    const storage = rawAdmin().storage.from(SUPPORT_BUCKET)
    const withUrls: Array<TicketAttachment & { storage_path: string }> = await Promise.all(
        (attachments ?? []).map(async (a: any) => {
            const { data } = await storage.createSignedUrl(a.storage_path, 3600)
            return { id: a.id, message_id: a.message_id, file_name: a.file_name, mime_type: a.mime_type, size_bytes: a.size_bytes, url: data?.signedUrl ?? null, storage_path: a.storage_path }
        }),
    )

    // an attachment recorded against the ticket with no message belongs to its first message (the description)
    const first = messages?.[0]?.id
    return {
        ticket: ticket as Ticket,
        messages: (messages ?? []).map((m: any) => ({
            id: m.id,
            author_kind: m.author_kind,
            // customers see "PrimeX Support", never a staff member's email
            author_label: m.author_kind === "staff" ? "PrimeX Support" : m.author_label,
            body: m.body,
            created_at: m.created_at,
            attachments: withUrls.filter((a) => a.message_id === m.id || (!a.message_id && m.id === first)).map(({ storage_path: _p, ...a }) => a),
        })),
    }
}

export async function replyAsCustomer(input: { userId: string; email: string | null; ticketId: string; body: string }) {
    const db = workspaceAdmin()
    const { data: ticket } = await db.from("support_tickets").select("id, status").eq("id", input.ticketId).maybeSingle()
    if (!ticket) throw new Error("Ticket not found")

    const { data: message, error } = await db
        .from("support_ticket_messages")
        .insert({ ticket_id: input.ticketId, author_kind: "customer", author_user: input.userId, author_label: input.email, body: input.body.trim() })
        .select("id")
        .single()
    if (error || !message) throw new Error(error?.message ?? "Could not send the reply")

    // a reply on a finished ticket reopens it, and clears who finished it: the next person to finish it gets the credit
    const reopen = ticket.status === "resolved" || ticket.status === "closed"
    await db
        .from("support_tickets")
        .update(
            reopen
                ? { status: "open", resolved_by: null, resolved_by_label: null, resolved_at: null, closed_at: null, last_activity_at: new Date().toISOString() }
                : { last_activity_at: new Date().toISOString() },
        )
        .eq("id", input.ticketId)
    return { messageId: message.id as string, reopened: reopen }
}

/** A one-off signed upload URL for a file of this ticket. Checks the ticket is the caller's workspace's first. */
export async function createUploadSlot(ticketId: string, fileName: string, size: number, type: string) {
    if (!ALLOWED_MIME.includes(type)) throw new Error("This file type is not allowed")
    if (!(size > 0) || size > MAX_FILE_BYTES) throw new Error(`Each file must be under ${MAX_FILE_BYTES / 1024 / 1024} MB`)
    const { data: ticket } = await workspaceAdmin().from("support_tickets").select("id").eq("id", ticketId).maybeSingle()
    if (!ticket) throw new Error("Ticket not found")

    const path = uploadPath(ticketId, fileName)
    const { data, error } = await rawAdmin().storage.from(SUPPORT_BUCKET).createSignedUploadUrl(path)
    if (error || !data) throw new Error(error?.message ?? "Could not prepare the upload")
    return { path, token: data.token }
}

export async function recordUploads(ticketId: string, messageId: string | null, files: UploadedFile[]) {
    if (!files.length) return
    const { error } = await workspaceAdmin()
        .from("support_ticket_attachments")
        .insert(files.map((f) => ({ ticket_id: ticketId, message_id: messageId, storage_path: f.path, file_name: f.name, mime_type: f.type, size_bytes: f.size })))
    if (error) throw new Error(error.message)
}
