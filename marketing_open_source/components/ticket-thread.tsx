"use client"

import { useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { ChatComposer, ChatThread, uploadFiles, useAttachments, type ChatMessage } from "@/components/support-chat"
import { replyToTicket, startTicketUpload } from "@/app/support-actions"

export function TicketThread({ ticketId, messages, finished }: { ticketId: string; messages: ChatMessage[]; finished: boolean }) {
    const router = useRouter()
    const [pending, start] = useTransition()
    const attachments = useAttachments()

    const send = (text: string) =>
        new Promise<boolean>((resolve) =>
            start(async () => {
                let uploaded: Array<{ path: string; name: string; size: number; type: string }> = []
                if (attachments.files.length) {
                    const up = await uploadFiles(ticketId, attachments.files, startTicketUpload)
                    if (!up.ok) {
                        toast.error(up.error)
                        return resolve(false)
                    }
                    uploaded = up.uploaded
                }
                const res = await replyToTicket(ticketId, text, uploaded)
                if (!res.ok) {
                    toast.error(res.error)
                    return resolve(false)
                }
                attachments.clear()
                router.refresh()
                resolve(true)
            }),
        )

    return (
        <div className="space-y-6">
            <ChatThread messages={messages} viewer="customer" />
            <div className="rounded-xl border border-border bg-card p-4">
                {finished && <p className="mb-3 text-sm text-muted-foreground">This ticket is finished. Replying reopens it.</p>}
                <ChatComposer placeholder="Write a reply…" busy={pending} onSend={send} attachments={attachments} />
            </div>
        </div>
    )
}
