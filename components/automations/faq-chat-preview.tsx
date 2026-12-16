"use client"

import { useEffect, useRef, useState, useTransition } from "react"
import { RotateCcw, Send, Info, Loader2, BarChart3, CheckCheck } from "lucide-react"
import { Input } from "@/components/ui/input"
import { previewFaq } from "@/app/wa-automation-actions"
import type { FaqConfig, FaqInput, FaqMenuItem, FaqPreviewResult, FaqSession } from "@/lib/automations/faq"

type Bubble =
    | { id: number; from: "customer"; text: string; vote?: boolean }
    | { id: number; from: "business"; text: string }
    | { id: number; from: "business"; menu: { title: string; items: FaqMenuItem[]; style: "poll" | "numbered" } }
    | { id: number; from: "note"; text: string; tone: "info" | "warn" | "error" }

const NUMBER_EMOJI = ["1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣", "6️⃣", "7️⃣", "8️⃣", "9️⃣", "🔟", "1️⃣1️⃣", "1️⃣2️⃣"]

const EVENT_NOTE: Partial<Record<FaqPreviewResult["event"], { text: string; tone: "info" | "warn" }>> = {
    no_match: { text: "No option matched — menu sent again", tone: "warn" },
    human: { text: "Handover — FAQ, flows and AI pause for this contact", tone: "info" },
    end: { text: "Conversation ended — the next message starts again with the welcome", tone: "info" },
}

/**
 * Simulates the FAQ conversation. Each step runs on the worker with the unsaved
 * config; the session is kept here and sent back, like the worker stores it live.
 */
export function FaqChatPreview({ config, businessName = "Your Business" }: { config: FaqConfig; businessName?: string }) {
    const [bubbles, setBubbles] = useState<Bubble[]>([])
    const [session, setSession] = useState<FaqSession | null>(null)
    const [draft, setDraft] = useState("")
    const [testNumber, setTestNumber] = useState("")
    const [isPending, startTransition] = useTransition()
    const nextId = useRef(1)
    const scroller = useRef<HTMLDivElement>(null)
    const id = () => nextId.current++

    useEffect(() => {
        scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" })
    }, [bubbles, isPending])

    // only the newest menu is tappable, like on WhatsApp where only the open poll counts
    const lastMenuId = [...bubbles].reverse().find(b => "menu" in b)?.id

    function run(input: FaqInput) {
        if (isPending) return
        setBubbles(b => [...b, input.type === "text"
            ? { id: id(), from: "customer", text: input.text }
            : { id: id(), from: "customer", text: input.label, vote: true }])

        startTransition(async () => {
            const res = await previewFaq(config, session, input, testNumber)
            if (!("event" in res)) {
                setBubbles(b => [...b, { id: id(), from: "note", text: res.error, tone: "error" }])
                return
            }
            setSession(res.session)
            const out: Bubble[] = res.outputs.map(o => o.type === "text"
                ? { id: id(), from: "business" as const, text: o.text }
                : { id: id(), from: "business" as const, menu: { title: o.title, items: o.items, style: o.style } })
            const note = res.note ? { text: res.note, tone: "warn" as const } : EVENT_NOTE[res.event]
            if (note) out.push({ id: id(), from: "note", ...note })
            setBubbles(b => [...b, ...out])
        })
    }

    function sendDraft() {
        const text = draft.trim()
        if (!text) return
        setDraft("")
        run({ type: "text", text })
    }

    return (
        <div className="bg-card rounded-xl border border-border/60 overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-border/60">
                <div>
                    <p className="text-sm font-semibold">Live preview</p>
                    <p className="text-[11px] text-muted-foreground">Runs on the worker with your unsaved settings — nothing is sent on WhatsApp</p>
                </div>
                <button type="button" onClick={() => { setBubbles([]); setSession(null) }}
                    className="text-muted-foreground hover:text-foreground p-1.5 rounded-md hover:bg-muted" title="Reset chat">
                    <RotateCcw className="h-3.5 w-3.5" />
                </button>
            </div>

            <div className="bg-[#075E54] px-3 py-2.5 flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-full bg-white/90 flex items-center justify-center text-[#075E54] font-bold text-sm">
                    {businessName.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                    <p className="text-white text-sm font-medium truncate">{businessName}</p>
                    <p className="text-white/70 text-[10px]">{isPending ? "typing…" : "online"}</p>
                </div>
            </div>

            <div ref={scroller} className="h-[460px] overflow-y-auto bg-[#ECE5DD] p-3 space-y-2">
                {bubbles.length === 0 && (
                    <div className="h-full flex flex-col items-center justify-center text-center gap-3 px-4">
                        <p className="text-xs text-gray-600 bg-[#FFF5C4] rounded-lg px-3 py-1.5 shadow-sm">
                            Send any message as a customer to start the FAQ
                        </p>
                        <button type="button" onClick={() => run({ type: "text", text: "Hi" })}
                            className="text-[11px] bg-white rounded-full px-3 py-1 shadow-sm text-gray-700 hover:bg-gray-50">
                            Send “Hi”
                        </button>
                    </div>
                )}

                {bubbles.map(b => {
                    if (b.from === "note") {
                        const tone = b.tone === "error" ? "bg-rose-50 text-rose-700 border-rose-200" : b.tone === "warn" ? "bg-amber-50 text-amber-700 border-amber-200" : "bg-sky-50 text-sky-700 border-sky-200"
                        return (
                            <div key={b.id} className="flex justify-center">
                                <p className={`inline-flex items-start gap-1 text-[10px] px-2 py-0.5 rounded-md border ${tone}`}>
                                    <Info className="h-3 w-3 shrink-0 mt-px" />{b.text}
                                </p>
                            </div>
                        )
                    }
                    if (b.from === "customer") {
                        return (
                            <div key={b.id} className="flex justify-end">
                                <div className="max-w-[85%] bg-[#DCF8C6] rounded-lg rounded-tr-none px-2.5 py-1.5 shadow-sm">
                                    {b.vote && <p className="text-[10px] text-gray-500 inline-flex items-center gap-1"><BarChart3 className="h-3 w-3" />Voted in poll</p>}
                                    <p className="text-[13px] whitespace-pre-wrap leading-snug text-gray-800">{b.text}</p>
                                    <CheckCheck className="h-3 w-3 text-sky-500 ml-auto" />
                                </div>
                            </div>
                        )
                    }
                    if ("menu" in b) {
                        const active = b.id === lastMenuId && !isPending
                        return (
                            <div key={b.id} className="flex justify-start">
                                <div className="w-[85%] bg-white rounded-lg rounded-tl-none px-3 py-2 shadow-sm">
                                    {b.menu.style === "poll" ? (
                                        <>
                                            <p className="text-[13px] font-semibold text-gray-800">{b.menu.title}</p>
                                            <p className="text-[10px] text-gray-400 mb-1.5">Select one</p>
                                            <div className="space-y-1">
                                                {b.menu.items.map(item => (
                                                    <button key={item.label} type="button" disabled={!active}
                                                        onClick={() => run({ type: "vote", label: item.label })}
                                                        className="w-full flex items-center gap-2 text-left text-[13px] text-gray-800 py-1 disabled:opacity-60 enabled:hover:text-[#075E54]">
                                                        <span className="h-4 w-4 rounded-full border-2 border-gray-300 shrink-0" />
                                                        {item.label}
                                                    </button>
                                                ))}
                                            </div>
                                        </>
                                    ) : (
                                        <>
                                            <p className="text-[13px] text-gray-800 mb-1.5">{b.menu.title}</p>
                                            {b.menu.items.map((item, i) => (
                                                <button key={item.label} type="button" disabled={!active}
                                                    onClick={() => run({ type: "text", text: String(i + 1) })}
                                                    className="block text-left text-[13px] text-gray-800 py-0.5 disabled:opacity-60 enabled:hover:text-[#075E54]">
                                                    {NUMBER_EMOJI[i] ?? `${i + 1}.`} {item.label}
                                                </button>
                                            ))}
                                            <p className="text-[11px] italic text-gray-500 mt-1.5">Reply with a number</p>
                                        </>
                                    )}
                                </div>
                            </div>
                        )
                    }
                    return (
                        <div key={b.id} className="flex justify-start">
                            <div className="max-w-[85%] bg-white rounded-lg rounded-tl-none px-2.5 py-1.5 shadow-sm">
                                <p className="text-[13px] whitespace-pre-wrap leading-snug text-gray-800">{b.text}</p>
                            </div>
                        </div>
                    )
                })}

                {isPending && (
                    <div className="flex items-start">
                        <div className="bg-white rounded-lg rounded-tl-none px-3 py-2 shadow-sm">
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-gray-400" />
                        </div>
                    </div>
                )}
            </div>

            <form onSubmit={e => { e.preventDefault(); sendDraft() }} className="bg-[#F0F0F0] p-2 flex items-center gap-2">
                <Input value={draft} onChange={e => setDraft(e.target.value)} placeholder="Type a message, a number, or tap the poll…"
                    className="h-9 text-sm bg-white rounded-full border-0" disabled={isPending} />
                <button type="submit" disabled={isPending || !draft.trim()}
                    className="h-9 w-9 shrink-0 rounded-full bg-[#25D366] text-white flex items-center justify-center disabled:opacity-50">
                    <Send className="h-4 w-4" />
                </button>
            </form>

            <div className="px-4 py-3 border-t border-border/60 flex items-center gap-2">
                <label className="text-[11px] text-muted-foreground shrink-0" htmlFor="faq-test-number">Test as number</label>
                <Input id="faq-test-number" value={testNumber} onChange={e => setTestNumber(e.target.value)}
                    placeholder="optional — checks excluded numbers" className="h-7 text-xs" />
            </div>
        </div>
    )
}
