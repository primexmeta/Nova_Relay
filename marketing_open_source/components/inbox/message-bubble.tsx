"use client"

import { AlertCircle, Check, CheckCheck, Clock, FileText } from "lucide-react"
import { timeLabel, type Message } from "@/lib/inbox/types"

function Ticks({ status }: { status: Message["status"] }) {
    if (status === "pending") return <Clock className="h-3 w-3 text-muted-foreground" />
    if (status === "failed") return <AlertCircle className="h-3 w-3 text-red-500" />
    if (status === "read") return <CheckCheck className="h-3.5 w-3.5 text-sky-500" />
    if (status === "delivered") return <CheckCheck className="h-3.5 w-3.5 text-muted-foreground" />
    return <Check className="h-3.5 w-3.5 text-muted-foreground" />
}

function Media({ m }: { m: Message }) {
    if (!m.media_url) {
        // The file was not saved: WhatsApp no longer has it (old media is cleared from the phone) or it is still loading.
        const label: Record<string, string> = { image: "📷 Photo", video: "🎥 Video", audio: "🎤 Voice message", document: "📄 Document", sticker: "Sticker", location: "📍 Location" }
        return (
            <p className="text-xs italic text-muted-foreground">
                {label[m.type] ?? "Attachment"}
                {m.type !== "location" && <span className="not-italic"> · not available</span>}
            </p>
        )
    }
    if (m.type === "image" || m.type === "sticker") {
        return (
            <a href={m.media_url} target="_blank" rel="noopener noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={m.media_url} alt="" loading="lazy" className={`max-h-72 rounded-md object-cover ${m.type === "sticker" ? "h-32 w-32" : "w-full max-w-xs"}`} />
            </a>
        )
    }
    if (m.type === "video") return <video src={m.media_url} controls preload="metadata" className="max-h-72 w-full max-w-xs rounded-md" />
    if (m.type === "audio") return <audio src={m.media_url} controls preload="none" className="w-60 max-w-full" />
    return (
        <a href={m.media_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-md bg-black/5 px-2.5 py-2 text-xs hover:bg-black/10">
            <FileText className="h-4 w-4 shrink-0" />
            <span className="truncate">{m.media_url.split("/").pop()}</span>
        </a>
    )
}

export function MessageBubble({ m, grouped }: { m: Message; grouped: boolean }) {
    const out = m.direction === "out"
    return (
        <div className={`flex ${out ? "justify-end" : "justify-start"} ${grouped ? "mt-0.5" : "mt-2"}`}>
            <div
                className={`relative max-w-[78%] rounded-lg px-2.5 py-1.5 text-sm shadow-sm sm:max-w-[65%] ${out ? "bg-[#d9fdd3] text-gray-900" : "bg-white text-gray-900"} ${m.status === "failed" ? "ring-1 ring-red-300" : ""}`}
            >
                {m.type !== "text" && <div className="mb-1"><Media m={m} /></div>}
                {m.body && <p className="whitespace-pre-wrap break-words leading-snug">{m.body}</p>}
                <div className="mt-0.5 flex items-center justify-end gap-1 text-[10px] text-gray-500">
                    <span>{timeLabel(m.created_at)}</span>
                    {out && <Ticks status={m.status} />}
                </div>
                {m.status === "failed" && m.error && <p className="mt-1 text-[11px] text-red-600">{m.error}</p>}
            </div>
        </div>
    )
}
