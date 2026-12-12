"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2, Send } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { AttachmentPicker, uploadFiles, useAttachments } from "@/components/support-chat"
import { attachToTicket, startTicketUpload, submitTicket } from "@/app/support-actions"
import { DESCRIPTION_LIMITS, SUBJECT_LIMITS, SUPPORT_CATEGORIES } from "@/lib/support-constants"

export function NewTicketForm() {
    const router = useRouter()
    const [pending, start] = useTransition()
    const [subject, setSubject] = useState("")
    const [category, setCategory] = useState<string>("other")
    const [description, setDescription] = useState("")
    const attachments = useAttachments()

    const ready = subject.trim().length >= SUBJECT_LIMITS.min && description.trim().length >= DESCRIPTION_LIMITS.min

    return (
        <form
            className="space-y-4"
            onSubmit={(e) => {
                e.preventDefault()
                start(async () => {
                    const created = await submitTicket({ subject, description, category })
                    if (!created.ok) return void toast.error(created.error)

                    if (attachments.files.length) {
                        const up = await uploadFiles(created.ticketId, attachments.files, startTicketUpload)
                        if (!up.ok) toast.error(`${up.error} The ticket was created without its files.`)
                        else {
                            const rec = await attachToTicket(created.ticketId, up.uploaded)
                            if (!rec.ok) toast.error(rec.error)
                        }
                    }
                    toast.success(`Ticket ${created.ref} created`)
                    router.push(`/support/${created.ticketId}`)
                })
            }}
        >
            <div className="grid gap-4 sm:grid-cols-[1fr_220px]">
                <label className="text-sm">
                    <span className="mb-1 block text-xs font-medium text-muted-foreground">Subject</span>
                    <Input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={SUBJECT_LIMITS.max} placeholder="A short summary" disabled={pending} required />
                </label>
                <div className="text-sm">
                    <span className="mb-1 block text-xs font-medium text-muted-foreground">What is it about?</span>
                    <Select value={category} onValueChange={setCategory} disabled={pending}>
                        <SelectTrigger className="h-9 w-full" aria-label="Category">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {Object.entries(SUPPORT_CATEGORIES).map(([key, label]) => (
                                <SelectItem key={key} value={key}>
                                    {label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            </div>
            <label className="block text-sm">
                <span className="mb-1 block text-xs font-medium text-muted-foreground">What happened?</span>
                <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={6} maxLength={DESCRIPTION_LIMITS.max} placeholder="Tell us what you did, what you expected, and what happened instead." disabled={pending} required />
            </label>
            <div className="flex flex-wrap items-start justify-between gap-3">
                <AttachmentPicker attachments={attachments} disabled={pending} />
                <Button type="submit" disabled={pending || !ready}>
                    {pending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" aria-hidden />} Create ticket
                </Button>
            </div>
        </form>
    )
}
