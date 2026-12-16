"use client"

import { useEffect, useRef, useState, useTransition } from "react"
import { RotateCcw, Send, Info, Loader2, ImageIcon } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { previewCommands } from "@/app/wa-automation-actions"
import type { CommandSession, CommandsConfig } from "@/lib/automations/commands"

type Bubble =
    | { id: number; from: "customer"; text: string }
    | { id: number; from: "business"; text: string; media?: string }
    | { id: number; from: "note"; text: string; error?: boolean }

/** Chat simulator — every message runs on the worker with the unsaved config. */
export function CommandChatPreview({ config }: { config: CommandsConfig }) {
    const [bubbles, setBubbles] = useState<Bubble[]>([])
    const [session, setSession] = useState<CommandSession | null>(null)
    const [draft, setDraft] = useState("")
    const [asAdmin, setAsAdmin] = useState(false)
    const [inGroup, setInGroup] = useState(false)
    const [isPending, startTransition] = useTransition()
    const nextId = useRef(1)
    const scroller = useRef<HTMLDivElement>(null)
    const id = () => nextId.current++

    useEffect(() => {
        scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" })
    }, [bubbles, isPending])

    function send(text: string) {
        const t = text.trim()
        if (!t || isPending) return
        setDraft("")
        setBubbles(b => [...b, { id: id(), from: "customer", text: t }])
        startTransition(async () => {
            const res = await previewCommands(config, session, t, { asAdmin, inGroup })
            if (!("outputs" in res)) {
                setBubbles(b => [...b, { id: id(), from: "note", text: res.error, error: true }])
                return
            }
            setSession(res.session)
            setBubbles(b => [
                ...b,
                ...res.outputs.map((o): Bubble => o.type === "text"
                    ? { id: id(), from: "business", text: o.text }
                    : { id: id(), from: "business", text: o.caption, media: o.url }),
                ...res.notes.map((n): Bubble => ({ id: id(), from: "note", text: n })),
            ])
        })
    }

    const suggestions = [`${config.prefix}help`, ...config.commands.filter(c => c.enabled && c.name).slice(0, 4).map(c => `${config.prefix}${c.name}`)]

    return (
        <div className="bg-card rounded-xl border border-border/60 overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-border/60">
                <div>
                    <p className="text-sm font-semibold">Live preview</p>
                    <p className="text-[11px] text-muted-foreground">Runs on the worker with your unsaved commands — nothing is sent or saved</p>
                </div>
                <button type="button" onClick={() => { setBubbles([]); setSession(null) }}
                    className="text-muted-foreground hover:text-foreground p-1.5 rounded-md hover:bg-muted" title="Reset chat">
                    <RotateCcw className="h-3.5 w-3.5" />
                </button>
            </div>

            <div ref={scroller} className="h-[440px] overflow-y-auto bg-[#ECE5DD] p-3 space-y-2">
                {bubbles.length === 0 && (
                    <div className="h-full flex flex-col items-center justify-center gap-2 px-4 text-center">
                        <p className="text-xs text-gray-600 bg-[#FFF5C4] rounded-lg px-3 py-1.5 shadow-sm">Send a command as a customer</p>
                        <div className="flex flex-wrap justify-center gap-1.5">
                            {suggestions.map(s => (
                                <button key={s} type="button" onClick={() => send(s)} className="text-[11px] bg-white rounded-full px-2.5 py-1 shadow-sm text-gray-700 hover:bg-gray-50 font-mono">{s}</button>
                            ))}
                        </div>
                    </div>
                )}
                {bubbles.map(b => b.from === "note" ? (
                    <div key={b.id} className="flex justify-center">
                        <p className={`inline-flex items-start gap-1 text-[10px] px-2 py-0.5 rounded-md border ${b.error ? "bg-rose-50 text-rose-700 border-rose-200" : "bg-sky-50 text-sky-700 border-sky-200"}`}>
                            <Info className="h-3 w-3 shrink-0 mt-px" />{b.text}
                        </p>
                    </div>
                ) : (
                    <div key={b.id} className={`flex ${b.from === "customer" ? "justify-end" : "justify-start"}`}>
                        <div className={`max-w-[85%] rounded-lg px-2.5 py-1.5 shadow-sm ${b.from === "customer" ? "bg-[#DCF8C6] rounded-tr-none" : "bg-white rounded-tl-none"}`}>
                            {b.from === "business" && b.media && (
                                <p className="text-[10px] text-gray-500 inline-flex items-center gap-1 mb-1"><ImageIcon className="h-3 w-3" />{b.media.split("/").pop()}</p>
                            )}
                            <p className="text-[13px] whitespace-pre-wrap leading-snug text-gray-800">{b.text}</p>
                        </div>
                    </div>
                ))}
                {isPending && (
                    <div className="flex"><div className="bg-white rounded-lg rounded-tl-none px-3 py-2 shadow-sm"><Loader2 className="h-3.5 w-3.5 animate-spin text-gray-400" /></div></div>
                )}
            </div>

            <form onSubmit={e => { e.preventDefault(); send(draft) }} className="bg-[#F0F0F0] p-2 flex items-center gap-2">
                <Input value={draft} onChange={e => setDraft(e.target.value)} placeholder={`Type ${config.prefix}command or an answer…`}
                    className="h-9 text-sm bg-white rounded-full border-0" disabled={isPending} />
                <button type="submit" disabled={isPending || !draft.trim()} className="h-9 w-9 shrink-0 rounded-full bg-[#25D366] text-white flex items-center justify-center disabled:opacity-50">
                    <Send className="h-4 w-4" />
                </button>
            </form>

            <div className="px-4 py-2.5 border-t border-border/60 flex flex-wrap gap-4 text-[11px] text-muted-foreground">
                <label className="inline-flex items-center gap-1.5"><Switch checked={asAdmin} onCheckedChange={setAsAdmin} />Test as admin</label>
                <label className="inline-flex items-center gap-1.5"><Switch checked={inGroup} onCheckedChange={setInGroup} />Test in a group</label>
            </div>
        </div>
    )
}
