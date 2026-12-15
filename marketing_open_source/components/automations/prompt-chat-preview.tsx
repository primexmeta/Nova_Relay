"use client"

import { useEffect, useRef, useState, useTransition } from "react"
import { RotateCcw, Send, Info, Eye, EyeOff, Loader2 } from "lucide-react"
import { Input } from "@/components/ui/input"
import { previewPromptAutomation } from "@/app/wa-automation-actions"
import type { PreviewResult, PreviewTurn, PromptAutomationConfig } from "@/lib/automations/prompt-based"

type Bubble = PreviewTurn & { id: number; time: string; note?: string; action?: PreviewResult["action"]; error?: boolean }

const SUGGESTIONS = ["Hi, what do you sell?", "What are your timings?", "Price kya hai?", "I want to talk to a human"]

const NOTE_STYLE: Partial<Record<PreviewResult["action"], string>> = {
    handover: "bg-sky-50 text-sky-700 border-sky-200",
    fallback: "bg-amber-50 text-amber-700 border-amber-200",
    silent: "bg-slate-50 text-slate-600 border-slate-200",
    excluded: "bg-slate-50 text-slate-600 border-slate-200",
    outside_hours: "bg-slate-50 text-slate-600 border-slate-200",
}

const now = () => new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }).toLowerCase()

/**
 * Chat simulator for the Prompt-based automation. Every message is answered by the
 * worker using the *unsaved* form config, so users can test before saving.
 */
export function PromptChatPreview({ config }: { config: PromptAutomationConfig }) {
    const [bubbles, setBubbles] = useState<Bubble[]>([])
    const [draft, setDraft] = useState("")
    const [testNumber, setTestNumber] = useState("")
    const [systemPrompt, setSystemPrompt] = useState<string | null>(null)
    const [showPrompt, setShowPrompt] = useState(false)
    const [isPending, startTransition] = useTransition()
    const nextId = useRef(1)
    const scroller = useRef<HTMLDivElement>(null)

    useEffect(() => {
        scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" })
    }, [bubbles, isPending])

    function send(text: string) {
        const msg = text.trim()
        if (!msg || isPending) return
        const customer: Bubble = { id: nextId.current++, from: "customer", text: msg, time: now() }
        const conversation = [...bubbles.filter(b => !b.error), customer].map(({ from, text }) => ({ from, text }))
        setBubbles(b => [...b, customer])
        setDraft("")

        startTransition(async () => {
            const res = await previewPromptAutomation(config, conversation, testNumber)
            if ("error" in res && !("action" in res)) {
                setBubbles(b => [...b, { id: nextId.current++, from: "business", text: res.error, time: now(), error: true }])
                return
            }
            const r = res as PreviewResult
            if (r.system_prompt) setSystemPrompt(r.system_prompt)
            setBubbles(b => [...b, {
                id: nextId.current++,
                from: "business",
                text: r.reply ?? "",
                time: now(),
                note: r.error ? `${r.note} (${r.error})` : r.note,
                action: r.action,
            }])
        })
    }

    const name = config.business_name.trim() || "Your Business"

    return (
        <div className="bg-card rounded-xl border border-border/60 overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-border/60">
                <div>
                    <p className="text-sm font-semibold">Live preview</p>
                    <p className="text-[11px] text-muted-foreground">Real AI replies using your unsaved settings — nothing is sent on WhatsApp</p>
                </div>
                <button
                    type="button"
                    onClick={() => { setBubbles([]); setSystemPrompt(null) }}
                    className="text-muted-foreground hover:text-foreground p-1.5 rounded-md hover:bg-muted"
                    title="Reset chat"
                >
                    <RotateCcw className="h-3.5 w-3.5" />
                </button>
            </div>

            {/* WhatsApp chat */}
            <div className="bg-[#075E54] px-3 py-2.5 flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-full bg-white/90 flex items-center justify-center text-[#075E54] font-bold text-sm">
                    {name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                    <p className="text-white text-sm font-medium truncate">{name}</p>
                    <p className="text-white/70 text-[10px]">{isPending ? "typing…" : "online"}</p>
                </div>
            </div>

            <div ref={scroller} className="h-[420px] overflow-y-auto bg-[#ECE5DD] p-3 space-y-2">
                {bubbles.length === 0 && (
                    <div className="h-full flex flex-col items-center justify-center text-center gap-3 px-4">
                        <p className="text-xs text-gray-600 bg-[#FFF5C4] rounded-lg px-3 py-1.5 shadow-sm">
                            Message as a customer to see how the AI replies
                        </p>
                        <div className="flex flex-wrap justify-center gap-1.5">
                            {SUGGESTIONS.map(s => (
                                <button key={s} type="button" onClick={() => send(s)}
                                    className="text-[11px] bg-white rounded-full px-2.5 py-1 shadow-sm text-gray-700 hover:bg-gray-50">
                                    {s}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {bubbles.map(b => (
                    <div key={b.id} className={`flex flex-col ${b.from === "customer" ? "items-end" : "items-start"}`}>
                        {(b.text || b.error) && (
                            <div className={`max-w-[85%] rounded-lg px-2.5 py-1.5 shadow-sm ${b.error
                                ? "bg-rose-50 border border-rose-200 rounded-tl-none"
                                : b.from === "customer" ? "bg-[#DCF8C6] rounded-tr-none" : "bg-white rounded-tl-none"}`}>
                                <p className={`text-[13px] whitespace-pre-wrap leading-snug ${b.error ? "text-rose-700" : "text-gray-800"}`}>{b.text}</p>
                                <p className="text-[10px] text-gray-400 text-right mt-0.5">{b.time}</p>
                            </div>
                        )}
                        {b.note && (
                            <p className={`mt-1 max-w-[85%] inline-flex items-start gap-1 text-[10px] px-2 py-0.5 rounded-md border ${NOTE_STYLE[b.action!] ?? "bg-white/70 text-gray-500 border-transparent"}`}>
                                <Info className="h-3 w-3 shrink-0 mt-px" />{b.note}
                            </p>
                        )}
                    </div>
                ))}

                {isPending && (
                    <div className="flex items-start">
                        <div className="bg-white rounded-lg rounded-tl-none px-3 py-2 shadow-sm">
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-gray-400" />
                        </div>
                    </div>
                )}
            </div>

            <form onSubmit={e => { e.preventDefault(); send(draft) }} className="bg-[#F0F0F0] p-2 flex items-center gap-2">
                <Input value={draft} onChange={e => setDraft(e.target.value)} placeholder="Type a customer message…"
                    className="h-9 text-sm bg-white rounded-full border-0" disabled={isPending} />
                <button type="submit" disabled={isPending || !draft.trim()}
                    className="h-9 w-9 shrink-0 rounded-full bg-[#25D366] text-white flex items-center justify-center disabled:opacity-50">
                    <Send className="h-4 w-4" />
                </button>
            </form>

            <div className="px-4 py-3 border-t border-border/60 space-y-2.5">
                <div className="flex items-center gap-2">
                    <label className="text-[11px] text-muted-foreground shrink-0" htmlFor="test-number">Test as number</label>
                    <Input id="test-number" value={testNumber} onChange={e => setTestNumber(e.target.value)}
                        placeholder="optional — checks excluded numbers & active hours" className="h-7 text-xs" />
                </div>
                {systemPrompt && (
                    <div>
                        <button type="button" onClick={() => setShowPrompt(s => !s)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-600">
                            {showPrompt ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                            {showPrompt ? "Hide" : "Show"} final prompt sent to AI
                        </button>
                        {showPrompt && (
                            <pre className="mt-2 max-h-64 overflow-auto rounded-lg bg-muted p-2.5 text-[10px] leading-relaxed whitespace-pre-wrap">{systemPrompt}</pre>
                        )}
                    </div>
                )}
            </div>
        </div>
    )
}
