"use client"

import { useRef, useState } from "react"
import { FileText, Loader2, Paperclip, Send, X } from "lucide-react"
import { createClient } from "@/utils/supabase/client"
import { LocalTime } from "@/components/local-time"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { ALLOWED_MIME, MAX_FILES_PER_MESSAGE, MAX_FILE_BYTES, SUPPORT_BUCKET, type UploadedFile } from "@/lib/support-constants"

export interface ChatAttachment {
    id: string
    file_name: string
    mime_type: string | null
    size_bytes: number | null
    url: string | null
}
export interface ChatMessage {
    id: string
    author_kind: "customer" | "staff"
    author_label: string | null
    body: string
    created_at: string
    attachments: ChatAttachment[]
}

/** The conversation as bubbles: the customer's on the right, support's on the left. */
export function ChatThread({ messages, viewer }: { messages: ChatMessage[]; viewer: "customer" | "staff" }) {
    return (
        <ol className="space-y-4" aria-label="Conversation">
            {messages.map((m) => {
                const mine = m.author_kind === viewer
                return (
                    <li key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                        <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm shadow-sm ${mine ? "rounded-br-sm bg-primary text-primary-foreground" : "rounded-bl-sm border border-border bg-card text-foreground"}`}>
                            <p className={`mb-0.5 text-xs font-medium ${mine ? "text-primary-foreground/80" : "text-muted-foreground"}`}>
                                {m.author_label ?? (m.author_kind === "staff" ? "PrimeX Support" : "Customer")} · <LocalTime iso={m.created_at} />
                            </p>
                            <p className="whitespace-pre-wrap break-words">{m.body}</p>
                            {m.attachments.length > 0 && (
                                <ul className="mt-2 space-y-1.5">
                                    {m.attachments.map((a) => (
                                        <li key={a.id}>
                                            {a.url && a.mime_type?.startsWith("image/") ? (
                                                <a href={a.url} target="_blank" rel="noreferrer">
                                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                                    <img src={a.url} alt={a.file_name} className="max-h-48 rounded-lg border border-border/50" />
                                                </a>
                                            ) : (
                                                <a href={a.url ?? undefined} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-md bg-background/20 px-2 py-1 text-xs underline">
                                                    <FileText className="h-3.5 w-3.5" aria-hidden /> {a.file_name}
                                                </a>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </li>
                )
            })}
        </ol>
    )
}

export type StartUpload = (ticketId: string, name: string, size: number, type: string) => Promise<{ ok: true; path: string; token: string } | { ok: false; error: string }>

/** Uploads straight from the browser to storage with a one-off signed URL, so a 10 MB file never passes through a server action. */
export async function uploadFiles(ticketId: string, files: File[], start: StartUpload): Promise<{ ok: true; uploaded: UploadedFile[] } | { ok: false; error: string }> {
    const storage = createClient().storage.from(SUPPORT_BUCKET)
    const uploaded: UploadedFile[] = []
    for (const file of files) {
        const slot = await start(ticketId, file.name, file.size, file.type)
        if (!slot.ok) return slot
        const { error } = await storage.uploadToSignedUrl(slot.path, slot.token, file, { contentType: file.type })
        if (error) return { ok: false, error: `Could not upload ${file.name}: ${error.message}` }
        uploaded.push({ path: slot.path, name: file.name, size: file.size, type: file.type })
    }
    return { ok: true, uploaded }
}

/** A file picker with the same limits the server enforces, so the person hears about a problem before sending. */
export function useAttachments() {
    const [files, setFiles] = useState<File[]>([])
    const [problem, setProblem] = useState<string | null>(null)
    const input = useRef<HTMLInputElement>(null)

    const add = (picked: FileList | File[]) => {
        const next = [...files]
        for (const f of Array.from(picked)) {
            if (next.length >= MAX_FILES_PER_MESSAGE) return setProblem(`At most ${MAX_FILES_PER_MESSAGE} files`)
            if (f.size > MAX_FILE_BYTES) return setProblem(`${f.name} is over ${MAX_FILE_BYTES / 1024 / 1024} MB`)
            if (!ALLOWED_MIME.includes(f.type)) return setProblem(`${f.name}: this file type is not allowed`)
            next.push(f)
        }
        setProblem(null)
        setFiles(next)
    }
    return { files, problem, input, add, remove: (i: number) => setFiles((fs) => fs.filter((_, j) => j !== i)), clear: () => setFiles([]) }
}

export function AttachmentPicker({ attachments, disabled }: { attachments: ReturnType<typeof useAttachments>; disabled?: boolean }) {
    const { files, problem, input, add, remove } = attachments
    return (
        <div>
            <input ref={input} type="file" multiple hidden accept={ALLOWED_MIME.join(",")} onChange={(e) => { if (e.target.files) add(e.target.files); e.target.value = "" }} />
            <Button type="button" variant="outline" size="sm" disabled={disabled || files.length >= MAX_FILES_PER_MESSAGE} onClick={() => input.current?.click()}>
                <Paperclip className="mr-1.5 h-3.5 w-3.5" aria-hidden /> Attach files
            </Button>
            {problem && <p role="alert" className="mt-1.5 text-xs text-destructive">{problem}</p>}
            {files.length > 0 && (
                <ul className="mt-2 flex flex-wrap gap-2">
                    {files.map((f, i) => (
                        <li key={`${f.name}-${i}`} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-2.5 py-1 text-xs">
                            <FileText className="h-3 w-3" aria-hidden /> <span className="max-w-[160px] truncate">{f.name}</span>
                            <button type="button" aria-label={`Remove ${f.name}`} onClick={() => remove(i)} disabled={disabled}><X className="h-3 w-3" /></button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    )
}

export function ChatComposer({ placeholder, busy, onSend, attachments }: { placeholder: string; busy: boolean; onSend: (text: string) => Promise<boolean>; attachments: ReturnType<typeof useAttachments> }) {
    const [text, setText] = useState("")
    return (
        <form
            className="space-y-3"
            onSubmit={async (e) => {
                e.preventDefault()
                if (!text.trim()) return
                if (await onSend(text)) setText("")
            }}
        >
            <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} rows={4} maxLength={5000} disabled={busy} aria-label="Your message" />
            <div className="flex flex-wrap items-start justify-between gap-3">
                <AttachmentPicker attachments={attachments} disabled={busy} />
                <Button type="submit" disabled={busy || !text.trim()}>
                    {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" aria-hidden />} Send
                </Button>
            </div>
        </form>
    )
}
