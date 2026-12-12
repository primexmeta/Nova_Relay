"use server"

import { revalidatePath } from "next/cache"
import { requireWorkspace } from "@/lib/workspace"
import { createTicket, createUploadSlot, recordUploads, replyAsCustomer } from "@/lib/support"
import { notifyStaff } from "@/lib/support-notify"
import { DESCRIPTION_LIMITS, REPLY_LIMITS, SUBJECT_LIMITS, isSupportCategory, uploadsFor } from "@/lib/support-constants"

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string }
const fail = (e: unknown): { ok: false; error: string } => ({ ok: false, error: e instanceof Error ? e.message : "Something went wrong" })
const between = (v: string, { min, max }: { min: number; max: number }) => v.length >= min && v.length <= max

export async function submitTicket(input: { subject: string; description: string; category: string }): Promise<Result<{ ticketId: string; ref: string }>> {
    try {
        const { user, workspace } = await requireWorkspace()
        const subject = String(input.subject ?? "").trim()
        const description = String(input.description ?? "").trim()
        if (!between(subject, SUBJECT_LIMITS)) return { ok: false, error: `The subject needs ${SUBJECT_LIMITS.min} to ${SUBJECT_LIMITS.max} characters` }
        if (!between(description, DESCRIPTION_LIMITS)) return { ok: false, error: `Describe the problem in ${DESCRIPTION_LIMITS.min} to ${DESCRIPTION_LIMITS.max} characters` }
        const category = isSupportCategory(input.category) ? input.category : null

        const ticket = await createTicket({ userId: user.id, email: user.email ?? null, subject, description, category })
        void notifyStaff({ kind: "created", ticketId: ticket.id, ref: ticket.ref, subject, workspaceName: workspace.name, category })
        revalidatePath("/support")
        return { ok: true, ticketId: ticket.id, ref: ticket.ref }
    } catch (e) {
        return fail(e)
    }
}

export async function replyToTicket(ticketId: string, body: string, uploads: unknown): Promise<Result> {
    try {
        const { user, workspace } = await requireWorkspace()
        const text = String(body ?? "").trim()
        if (!between(text, REPLY_LIMITS)) return { ok: false, error: `Write a reply of up to ${REPLY_LIMITS.max} characters` }
        const checked = uploadsFor(ticketId, uploads)
        if (!checked.ok) return checked

        const { messageId } = await replyAsCustomer({ userId: user.id, email: user.email ?? null, ticketId, body: text })
        await recordUploads(ticketId, messageId, checked.files)
        void notifyStaff({ kind: "replied", ticketId, ref: "", subject: "", workspaceName: workspace.name, category: null })
        revalidatePath(`/support/${ticketId}`)
        return { ok: true }
    } catch (e) {
        return fail(e)
    }
}

/** Called after the browser has uploaded the files of a NEW ticket. */
export async function attachToTicket(ticketId: string, uploads: unknown): Promise<Result> {
    try {
        await requireWorkspace()
        const checked = uploadsFor(ticketId, uploads)
        if (!checked.ok) return checked
        await recordUploads(ticketId, null, checked.files)
        revalidatePath(`/support/${ticketId}`)
        return { ok: true }
    } catch (e) {
        return fail(e)
    }
}

export async function startTicketUpload(ticketId: string, fileName: string, size: number, type: string): Promise<Result<{ path: string; token: string }>> {
    try {
        await requireWorkspace()
        const slot = await createUploadSlot(ticketId, fileName, size, type)
        return { ok: true, ...slot }
    } catch (e) {
        return fail(e)
    }
}
