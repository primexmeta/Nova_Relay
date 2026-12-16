"use client"

// Messages waiting in the send queue for the open chat (queued by the AI assistant, the REST API or MCP), shown at the
// bottom of the chat as faded bubbles with a countdown until they go out. When one is sent, the real message arrives in
// the chat and the queued one disappears; a failed one stays for a day with "Not sent".

import { useEffect, useMemo, useState } from "react"
import { AlertCircle, Clock } from "lucide-react"
import type { DbClient } from "@/lib/db/remote"

export type QueuedMessage = { id: string; to_number: string; message_body: string | null; media_url: string | null; status: string; execution_time: string | null; created_at: string }

const digits = (s: string | null | undefined) => (s ?? "").replace(/@.*$/, "").replace(/\D/g, "")

/** The queued and failed sends for one phone number, kept live. */
export function useQueuedMessages(db: DbClient, phone: string | null | undefined): QueuedMessage[] {
    const [rows, setRows] = useState<QueuedMessage[]>([])
    const want = digits(phone)
    useEffect(() => {
        if (!want) return
        let live = true
        const load = async () => {
            const { data } = await db.from("whatsapp_inbox_messages")
                .select("id, to_number, message_body, media_url, status, execution_time, created_at")
                .in("status", ["pending", "failed"])
                .is("wa_message_id", null)
                .gte("created_at", new Date(Date.now() - 24 * 3600_000).toISOString())
                .order("created_at", { ascending: true })
                .limit(200)
            if (live) setRows((data ?? []) as QueuedMessage[])
        }
        void load()
        const channel = db.channel(`queue-${want}`)
            .on("postgres_changes", { event: "*", schema: "public", table: "whatsapp_inbox_messages" }, () => { void load() })
            .onResync(() => { void load() })
            .subscribe()
        return () => { live = false; db.removeChannel(channel) }
    }, [db, want])
    // filtered here, so a chat never shows the previous chat's rows while its own load runs
    return useMemo(() => (want ? rows.filter((r) => digits(r.to_number) === want) : []), [rows, want])
}

const useNow = (on: boolean) => {
    const [now, setNow] = useState(() => Date.now())
    useEffect(() => {
        if (!on) return
        const t = setInterval(() => setNow(Date.now()), 1000)
        return () => clearInterval(t)
    }, [on])
    return now
}

const when = (row: QueuedMessage, now: number): string => {
    const at = new Date(row.execution_time ?? row.created_at).getTime()
    const left = Math.round((at - now) / 1000)
    if (left > 0) {
        if (left >= 3600) return `Sending at ${new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`
        return `Sending in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`
    }
    // the queue is checked once a minute; longer than that, the cooldown or a sending break is holding it
    return -left < 90 ? "Sending soon…" : "Waiting in the queue (cooldown or break)"
}

export function QueuedBubbles({ rows }: { rows: QueuedMessage[] }) {
    const now = useNow(rows.some((r) => r.status === "pending"))
    if (!rows.length) return null
    return (
        <div className="space-y-1 px-3 pb-1 pt-1 sm:px-[6%]">
            {rows.map((r) => {
                const failed = r.status === "failed"
                return (
                    <div key={r.id} className="flex justify-end">
                        <div className={`max-w-[85%] rounded-lg border border-dashed px-2 py-1.5 text-sm shadow-sm sm:max-w-[65%] ${failed
                            ? "border-red-300 bg-[#d9fdd3]/70 dark:border-red-500/40 dark:bg-[#005c4b]/50"
                            : "border-[#128C7E]/40 bg-[#d9fdd3]/60 dark:border-[#25D366]/30 dark:bg-[#005c4b]/45"} text-gray-900 dark:text-[#e9edef]`}>
                            {r.media_url && <p className="text-xs italic text-muted-foreground">📎 Attachment</p>}
                            {r.message_body && <p className="whitespace-pre-wrap break-words opacity-80">{r.message_body}</p>}
                            <p className={`mt-0.5 flex items-center justify-end gap-1 text-[11px] ${failed ? "text-red-600 dark:text-red-400" : "text-[#128C7E] dark:text-[#25D366]"}`}>
                                {failed
                                    ? <><AlertCircle className="h-3 w-3" /> Not sent</>
                                    : <><Clock className="h-3 w-3 animate-pulse" /> <span className="tabular-nums">{when(r, now)}</span></>}
                            </p>
                        </div>
                    </div>
                )
            })}
        </div>
    )
}
