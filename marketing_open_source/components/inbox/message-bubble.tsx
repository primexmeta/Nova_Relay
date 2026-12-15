"use client"

import { memo, useState, type ReactNode } from "react"
import {
    AlertCircle, Ban, Check, CheckCheck, ChevronDown, Clock, Copy, Download, FileText, Forward, Info, Mic, Pencil, Reply, SmilePlus, Star, StarOff, Trash2,
} from "lucide-react"
import { ContactAvatar } from "./contact-avatar"
import { useInbox } from "./store"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { formatBytes, previewOf, timeLabel, type Message } from "@/lib/inbox/types"

export const QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"]
const EDIT_WINDOW_MS = 15 * 60_000

export type BubbleActions = {
    onReply: (m: Message) => void
    onReact: (m: Message, emoji: string) => void
    onCopy: (m: Message) => void
    onForward: (m: Message) => void
    onEdit: (m: Message) => void
    onDelete: (m: Message) => void
    onOpenImage: (url: string) => void
    onStar: (m: Message) => void
    onInfo: (m: Message) => void
    onJumpTo: (waId: string) => void
}

function Ticks({ status }: { status: Message["status"] }) {
    if (status === "pending") return <Clock className="h-3 w-3" aria-label="Sending" />
    if (status === "failed") return <AlertCircle className="h-3 w-3 text-red-500" aria-label="Not sent" />
    if (status === "read") return <CheckCheck className="h-3.5 w-3.5 text-sky-500" aria-label="Read" />
    if (status === "delivered") return <CheckCheck className="h-3.5 w-3.5" aria-label="Delivered" />
    return <Check className="h-3.5 w-3.5" aria-label="Sent" />
}

// ─── WhatsApp text formatting: *bold* _italic_ ~strike~ `code` ```block``` and links ─────────────────────────

const TOKEN = /(```[\s\S]+?```)|(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"]|www\.[^\s<]+[^\s<.,;:!?)\]'"])|(\*[^*\n]+\*)|(_[^_\n]+_)|(~[^~\n]+~)|(`[^`\n]+`)/g

export function FormattedText({ text, highlight }: { text: string; highlight?: string }) {
    const out: ReactNode[] = []
    let last = 0
    let k = 0
    const plain = (s: string) => {
        if (!highlight) return s
        const q = highlight.toLowerCase()
        const parts: ReactNode[] = []
        let i = 0
        const low = s.toLowerCase()
        for (let j = low.indexOf(q); j !== -1 && q; j = low.indexOf(q, i)) {
            parts.push(s.slice(i, j), <mark key={`h${k++}`} className="rounded bg-yellow-200 px-0.5 text-inherit dark:bg-yellow-500/40">{s.slice(j, j + q.length)}</mark>)
            i = j + q.length
        }
        parts.push(s.slice(i))
        return parts
    }
    for (const m of text.matchAll(TOKEN)) {
        const i = m.index ?? 0
        if (i > last) out.push(plain(text.slice(last, i)))
        const t = m[0]
        if (m[1]) out.push(<code key={k++} className="my-0.5 block whitespace-pre-wrap rounded bg-black/5 px-1.5 py-1 font-mono text-[12px] dark:bg-white/10">{t.slice(3, -3)}</code>)
        else if (m[2]) out.push(<a key={k++} href={t.startsWith("http") ? t : `https://${t}`} target="_blank" rel="noopener noreferrer" className="break-all text-sky-600 underline-offset-2 hover:underline dark:text-sky-400">{t}</a>)
        else if (m[3]) out.push(<strong key={k++} className="font-semibold">{plain(t.slice(1, -1))}</strong>)
        else if (m[4]) out.push(<em key={k++}>{plain(t.slice(1, -1))}</em>)
        else if (m[5]) out.push(<s key={k++}>{plain(t.slice(1, -1))}</s>)
        else if (m[6]) out.push(<code key={k++} className="rounded bg-black/5 px-1 font-mono text-[12px] dark:bg-white/10">{t.slice(1, -1)}</code>)
        last = i + t.length
    }
    if (last < text.length) out.push(plain(text.slice(last)))
    return <>{out}</>
}

// ─── pieces ──────────────────────────────────────────────────────────────────

function Quote({ m, onJumpTo }: { m: Message; onJumpTo: (waId: string) => void }) {
    if (!m.quoted_wa_id && !m.quoted_body) return null
    return (
        <button type="button" onClick={() => m.quoted_wa_id && onJumpTo(m.quoted_wa_id)}
            className="mb-1 flex w-full min-w-[160px] overflow-hidden rounded-md bg-black/5 text-left text-xs dark:bg-black/20">
            <span className={`w-1 shrink-0 ${m.quoted_from_me ? "bg-[#25D366]" : "bg-sky-500"}`} />
            <span className="min-w-0 px-2 py-1.5">
                <span className={`block text-[11px] font-semibold ${m.quoted_from_me ? "text-[#128C7E] dark:text-[#25D366]" : "text-sky-600 dark:text-sky-400"}`}>{m.quoted_from_me ? "You" : "Them"}</span>
                <span className="line-clamp-2 text-muted-foreground">{previewOf({ type: (m.quoted_type ?? "text") as Message["type"], body: m.quoted_body })}</span>
            </span>
        </button>
    )
}

function VoiceNote({ url, out }: { url: string; out: boolean }) {
    return (
        <div className="flex w-64 max-w-full items-center gap-2">
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${out ? "bg-[#128C7E] text-white" : "bg-[#25D366] text-white"}`}>
                <Mic className="h-4 w-4" />
            </span>
            <audio src={url} controls preload="metadata" className="h-9 min-w-0 flex-1" />
        </div>
    )
}

function Media({ m, onOpenImage }: { m: Message; onOpenImage: (url: string) => void }) {
    if (!m.media_url) {
        // WhatsApp no longer has the file (old media is cleared from the phone), or it is still loading.
        const label: Record<string, string> = { image: "📷 Photo", video: "🎥 Video", audio: m.is_voice ? "🎤 Voice message" : "🎵 Audio", document: "📄 Document", sticker: "Sticker", location: "📍 Location" }
        return (
            <p className="text-xs italic text-muted-foreground">
                {label[m.type] ?? "Attachment"}
                {m.type !== "location" && <span className="not-italic"> · not available</span>}
            </p>
        )
    }
    if (m.type === "sticker") {
        // eslint-disable-next-line @next/next/no-img-element
        return <img src={m.media_url} alt="Sticker" loading="lazy" className="h-32 w-32 object-contain" />
    }
    if (m.type === "image") {
        return (
            <button type="button" onClick={() => onOpenImage(m.media_url!)} className="block overflow-hidden rounded-md">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={m.media_url} alt="Photo" loading="lazy" className="max-h-80 w-full max-w-xs object-cover transition-opacity hover:opacity-95" />
            </button>
        )
    }
    if (m.type === "video") return <video src={m.media_url} controls preload="metadata" className="max-h-80 w-full max-w-xs rounded-md bg-black" />
    if (m.type === "audio") return m.is_voice ? <VoiceNote url={m.media_url} out={m.direction === "out"} /> : <audio src={m.media_url} controls preload="metadata" className="w-64 max-w-full" />
    const name = m.media_name || decodeURIComponent(m.media_url.split("/").pop() ?? "File")
    const ext = name.includes(".") ? name.split(".").pop()!.toUpperCase().slice(0, 4) : "FILE"
    return (
        <a href={m.media_url} target="_blank" rel="noopener noreferrer" download={m.media_name ?? undefined}
            className="flex w-64 max-w-full items-center gap-2.5 rounded-md bg-black/5 px-2.5 py-2 hover:bg-black/10 dark:bg-black/20 dark:hover:bg-black/30">
            <span className="flex h-10 w-9 shrink-0 flex-col items-center justify-center rounded bg-white text-[9px] font-bold text-red-600 shadow-sm dark:bg-white/90">
                <FileText className="h-4 w-4" />{ext}
            </span>
            <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-medium">{name}</span>
                <span className="block text-[10px] text-muted-foreground">{[ext, m.media_size ? formatBytes(m.media_size) : null].filter(Boolean).join(" · ")}</span>
            </span>
            <Download className="h-4 w-4 shrink-0 text-muted-foreground" />
        </a>
    )
}

function Reactions({ m, onReact }: { m: Message; onReact: (m: Message, emoji: string) => void }) {
    const entries = Object.entries(m.reactions ?? {})
    if (!entries.length) return null
    const counts = new Map<string, number>()
    for (const [, e] of entries) counts.set(e, (counts.get(e) ?? 0) + 1)
    const mine = m.reactions?.me
    return (
        <div className={`-mt-1.5 flex ${m.direction === "out" ? "justify-end pr-2" : "justify-start pl-2"}`}>
            <button type="button" onClick={() => mine && onReact(m, "")} title={mine ? "Tap to remove your reaction" : undefined}
                className="relative z-[1] flex items-center gap-0.5 rounded-full border border-border/60 bg-card px-1.5 py-0.5 text-sm shadow-sm">
                {[...counts.keys()].map((e) => <span key={e}>{e}</span>)}
                {entries.length > 1 && <span className="ml-0.5 text-[10px] text-muted-foreground">{entries.length}</span>}
            </button>
        </div>
    )
}

// ─── bubble ──────────────────────────────────────────────────────────────────

const SENDER_COLORS = ["#e542a3", "#1f7aec", "#d4762c", "#02a698", "#9c27b0", "#c0392b", "#5e8d00", "#7f66ff", "#b8860b", "#00838f"]
const senderColor = (key: string) => { let h = 0; for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) | 0; return SENDER_COLORS[Math.abs(h) % SENDER_COLORS.length] }

export type Sender = { name: string | null; phone: string | null; avatar_url: string | null }

export const MessageBubble = memo(function MessageBubble({ m, grouped, actions, highlight, flash, inGroup, sender }: {
    m: Message; grouped: boolean; actions: BubbleActions; highlight?: string; flash?: boolean; inGroup?: boolean; sender?: Sender
}) {
    const out = m.direction === "out"
    const [reactOpen, setReactOpen] = useState(false)
    const deleted = !!m.deleted_at
    const sticker = m.type === "sticker" && !!m.media_url && !m.body && !deleted
    const real = !m.id.startsWith("tmp-") && !!m.wa_message_id
    // eslint-disable-next-line react-hooks/purity -- the edit window only needs to be right when the bubble renders
    const canEdit = out && m.type === "text" && !deleted && real && Date.now() - new Date(m.created_at).getTime() < EDIT_WINDOW_MS

    return (
        <div id={`msg-${m.id}`} className={`group flex flex-col ${out ? "items-end" : "items-start"} ${grouped ? "mt-0.5" : "mt-2"}`}>
            <div className={`relative flex max-w-[85%] items-center gap-1 sm:max-w-[70%] ${out ? "flex-row-reverse" : ""} ${inGroup && !out ? "pl-10" : ""}`}>
                {inGroup && !out && !grouped && (
                    <button type="button" onClick={() => m.sender_id && useInbox.getState().openPerson(m.sender_id)} disabled={!m.sender_id}
                        className="absolute left-0 top-0 rounded-full" aria-label={`View ${(sender?.name ?? m.sender_name ?? "member").replace(/^~\s*/, "")}`}>
                        <ContactAvatar c={{ id: "", name: (sender?.name ?? m.sender_name ?? "").replace(/^~/, "") || null, phone: sender?.phone ?? null, push_name: null, custom_name: null, avatar_url: sender?.avatar_url ?? null }} size={32} />
                    </button>
                )}
                <div
                    className={`relative min-w-0 rounded-lg text-sm shadow-sm transition-shadow ${sticker ? "bg-transparent shadow-none" : out ? "bg-[#d9fdd3] dark:bg-[#005c4b]" : "bg-white dark:bg-[#202c33]"} text-gray-900 dark:text-[#e9edef] ${sticker ? "p-0" : "px-2 py-1.5"} ${!grouped && !sticker ? (out ? "rounded-tr-none" : "rounded-tl-none") : ""} ${m.status === "failed" ? "ring-1 ring-red-300" : ""} ${flash ? "ring-2 ring-[#25D366]" : ""}`}
                >
                    {real && !deleted && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <button type="button" aria-label="Message options"
                                    className={`absolute right-1 top-1 z-[2] flex h-5 w-5 items-center justify-center rounded-full opacity-0 transition-opacity focus:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-70 ${out ? "bg-[#d9fdd3] dark:bg-[#005c4b]" : "bg-white dark:bg-[#202c33]"} text-muted-foreground`}>
                                    <ChevronDown className="h-4 w-4" />
                                </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align={out ? "end" : "start"} className="w-52">
                                <div className="flex justify-between px-1 pb-1">
                                    {QUICK_REACTIONS.map((e) => (
                                        <DropdownMenuItem key={e} onClick={() => actions.onReact(m, m.reactions?.me === e ? "" : e)}
                                            className={`h-8 w-8 justify-center rounded-full p-0 text-lg ${m.reactions?.me === e ? "bg-muted" : ""}`}>{e}</DropdownMenuItem>
                                    ))}
                                </div>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={() => actions.onReply(m)}><Reply className="h-4 w-4" />Reply</DropdownMenuItem>
                                {m.body && <DropdownMenuItem onClick={() => actions.onCopy(m)}><Copy className="h-4 w-4" />Copy</DropdownMenuItem>}
                                <DropdownMenuItem onClick={() => actions.onForward(m)}><Forward className="h-4 w-4" />Forward</DropdownMenuItem>
                                <DropdownMenuItem onClick={() => actions.onStar(m)}>{m.starred ? <><StarOff className="h-4 w-4" />Unstar</> : <><Star className="h-4 w-4" />Star</>}</DropdownMenuItem>
                                {out && <DropdownMenuItem onClick={() => actions.onInfo(m)}><Info className="h-4 w-4" />Message info</DropdownMenuItem>}
                                {canEdit && <DropdownMenuItem onClick={() => actions.onEdit(m)}><Pencil className="h-4 w-4" />Edit</DropdownMenuItem>}
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={() => actions.onDelete(m)} className="text-red-600 focus:text-red-600"><Trash2 className="h-4 w-4" />Delete</DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}

                    {inGroup && !out && !grouped && !sticker && (
                        <p className="mb-0.5 flex items-baseline gap-3 pr-6 text-[12.5px]">
                            <button type="button" onClick={() => m.sender_id && useInbox.getState().openPerson(m.sender_id)} disabled={!m.sender_id}
                                className="truncate font-medium enabled:hover:underline" style={{ color: senderColor(m.sender_id ?? m.sender_name ?? "") }}>{(sender?.name ?? m.sender_name ?? "").replace(/^~\s*/, "~ ") || "Member"}</button>
                            {/* someone not saved: WhatsApp puts their number on the right */}
                            {(sender?.name ?? m.sender_name ?? "~").startsWith("~") && sender?.phone && <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">+{sender.phone}</span>}
                        </p>
                    )}
                    {deleted ? (
                        <p className="flex items-center gap-1.5 pr-14 text-[13px] italic text-muted-foreground"><Ban className="h-3.5 w-3.5" />{out ? "You deleted this message" : "This message was deleted"}</p>
                    ) : (
                        <>
                            <Quote m={m} onJumpTo={actions.onJumpTo} />
                            {m.type !== "text" && <div className={m.body ? "mb-1" : ""}><Media m={m} onOpenImage={actions.onOpenImage} /></div>}
                            {m.body && (
                                <p className="whitespace-pre-wrap break-words pr-1 leading-snug [overflow-wrap:anywhere]">
                                    <FormattedText text={m.body} highlight={highlight} />
                                    {/* room for the time so it never overlaps the last line */}
                                    <span className={`inline-block ${m.edited_at ? "w-[6.5rem]" : out ? "w-[4.5rem]" : "w-14"} ${m.starred ? "pl-4" : ""}`} aria-hidden />
                                </p>
                            )}
                        </>
                    )}
                    <div className={`flex items-center justify-end gap-1 text-[10px] text-gray-500 dark:text-[#8696a0] ${m.body || deleted ? "absolute bottom-1 right-2" : "mt-0.5"} ${sticker ? "rounded bg-black/40 px-1 text-white" : ""}`}>
                        {m.starred && !deleted && <Star className="h-3 w-3 fill-current" aria-label="Starred" />}
                        {m.edited_at && !deleted && <span>Edited</span>}
                        <span>{timeLabel(m.created_at)}</span>
                        {out && !deleted && <Ticks status={m.status} />}
                    </div>
                    {m.status === "failed" && m.error && <p className="mt-1 text-[11px] text-red-600">{m.error}</p>}
                </div>

                {/* quick reaction, beside the bubble like WhatsApp */}
                {real && !deleted && (
                    <div className="relative shrink-0">
                        <button type="button" aria-label="React" onClick={() => setReactOpen((v) => !v)}
                            className="flex h-7 w-7 items-center justify-center rounded-full bg-card/80 text-muted-foreground opacity-0 shadow-sm transition-opacity hover:text-foreground focus:opacity-100 group-hover:opacity-100">
                            <SmilePlus className="h-4 w-4" />
                        </button>
                        {reactOpen && (
                            <div className={`absolute bottom-full z-20 mb-1 flex gap-0.5 rounded-full border border-border/60 bg-popover p-1 shadow-lg ${out ? "right-0" : "left-0"}`}
                                onMouseLeave={() => setReactOpen(false)}>
                                {QUICK_REACTIONS.map((e) => (
                                    <button key={e} type="button" onClick={() => { setReactOpen(false); actions.onReact(m, m.reactions?.me === e ? "" : e) }}
                                        className={`flex h-8 w-8 items-center justify-center rounded-full text-lg transition-transform hover:scale-125 ${m.reactions?.me === e ? "bg-muted" : ""}`}>{e}</button>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>
            <Reactions m={m} onReact={actions.onReact} />
        </div>
    )
})
