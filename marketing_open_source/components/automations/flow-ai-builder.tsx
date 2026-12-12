"use client"

import { useEffect, useRef, useState, useTransition } from "react"
import { toast } from "sonner"
import { Check, CornerDownRight, Loader2, Send, Sparkles, Tag } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
    applyProposalToFlow, askFlowBuilder, createFlowFromProposal,
    type BuilderProposal, type BuilderUsage,
} from "@/app/wa-automation-actions"
import type { ConditionalFlow } from "@/app/automation-actions"

type Turn =
    | { role: "user"; text: string }
    | { role: "ai"; proposal: BuilderProposal; usage: BuilderUsage }
    | { role: "error"; text: string }

type Props = {
    /** Present when refining an existing flow; absent when building a new one. */
    flow?: ConditionalFlow
    open: boolean
    onOpenChange: (open: boolean) => void
    onDone: () => void
}

const EXAMPLES = [
    "When someone says hi or menu, ask if they want pricing, support or a human, and answer each.",
    "Collect a lead: ask their name, then what they need, then say we'll call them back.",
]

const money = (n: number) => `$${n < 0.01 ? n.toFixed(5) : n.toFixed(4)}`

/** Chat panel that turns a plain-English request into a validated conversation flow, then lets you accept it. */
export function FlowAiBuilder({ flow, open, onOpenChange, onDone }: Props) {
    const [turns, setTurns] = useState<Turn[]>([])
    const [draft, setDraft] = useState("")
    const [working, setWorking] = useState<BuilderProposal | null>(null)
    const [spent, setSpent] = useState(0)
    const [asking, startAsk] = useTransition()
    const [saving, startSave] = useTransition()
    const end = useRef<HTMLDivElement>(null)

    useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }) }, [turns, asking])

    // what the model is shown as "the flow as it is now": the latest proposal, else the saved flow when refining
    const current = working
        ? { name: working.name, trigger_keywords: working.trigger_keywords, steps: working.steps }
        : flow ? { name: flow.name, trigger_keywords: flow.trigger_keywords, steps: flow.steps } : undefined

    function send(text = draft) {
        const prompt = text.trim()
        if (prompt.length < 3 || asking) return
        setTurns(t => [...t, { role: "user", text: prompt }])
        setDraft("")
        startAsk(async () => {
            const res = await askFlowBuilder(prompt, current)
            if ("error" in res) { setTurns(t => [...t, { role: "error", text: res.error }]); return }
            setWorking(res.proposal)
            setSpent(s => s + res.usage.cost_usd)
            setTurns(t => [...t, { role: "ai", proposal: res.proposal, usage: res.usage }])
        })
    }

    function accept() {
        if (!working) return
        startSave(async () => {
            const res = flow ? await applyProposalToFlow(flow.id, working) : await createFlowFromProposal(working)
            if (res.error) { toast.error(res.error); return }
            toast.success(res.success!)
            onDone()
            onOpenChange(false)
        })
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-2xl h-[80vh] max-h-[760px] p-0 gap-0 flex flex-col overflow-hidden">
                <DialogHeader className="px-5 py-4 border-b border-border">
                    <DialogTitle className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-teal-600" />AI Builder{flow ? ` — ${flow.name}` : ""}</DialogTitle>
                    <DialogDescription>
                        {flow ? "Describe a change and the AI rewrites this flow. Nothing is saved until you accept." : "Describe the conversation you want. The AI builds the whole flow; nothing is saved until you accept."}
                    </DialogDescription>
                </DialogHeader>

                <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3 bg-muted/30">
                    {turns.length === 0 && (
                        <div className="space-y-2 pt-2">
                            <p className="text-xs text-muted-foreground">Try:</p>
                            {EXAMPLES.map(ex => (
                                <button key={ex} type="button" onClick={() => send(ex)}
                                    className="block w-full text-left text-xs rounded-lg border border-border bg-card px-3 py-2 hover:border-teal-300 transition-colors">
                                    {ex}
                                </button>
                            ))}
                        </div>
                    )}

                    {turns.map((t, i) => t.role === "user" ? (
                        <div key={i} className="flex justify-end">
                            <p className="max-w-[85%] rounded-xl rounded-tr-sm bg-teal-600 text-white px-3 py-2 text-sm whitespace-pre-wrap">{t.text}</p>
                        </div>
                    ) : t.role === "error" ? (
                        <p key={i} className="text-xs text-rose-600 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">{t.text}</p>
                    ) : (
                        <ProposalCard key={i} proposal={t.proposal} usage={t.usage} latest={i === turns.length - 1} />
                    ))}

                    {asking && (
                        <div className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin" />Building…</div>
                    )}
                    <div ref={end} />
                </div>

                <div className="border-t border-border p-3 space-y-2 bg-card">
                    <div className="flex items-end gap-2">
                        <Textarea
                            value={draft}
                            onChange={e => setDraft(e.target.value)}
                            onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send() } }}
                            rows={2}
                            placeholder={working || flow ? "Ask for a change…" : "Describe your flow…"}
                            className="text-sm resize-none rounded-lg"
                            disabled={asking}
                        />
                        <Button onClick={() => send()} disabled={asking || draft.trim().length < 3} size="icon" className="shrink-0" aria-label="Send">
                            <Send className="h-4 w-4" />
                        </Button>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-muted-foreground">{spent > 0 ? `AI cost this session: ${money(spent)}` : "Enter to send · Shift+Enter for a new line"}</span>
                        <Button onClick={accept} disabled={!working || saving || asking} size="sm" className="gap-1.5">
                            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                            {flow ? "Apply to this flow" : "Create flow"}
                        </Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    )
}

function ProposalCard({ proposal, usage, latest }: { proposal: BuilderProposal; usage: BuilderUsage; latest: boolean }) {
    const label = (id: string | null) => {
        if (!id) return "end"
        const i = proposal.steps.findIndex(s => s.id === id)
        return i === -1 ? "end" : `step ${i + 1}`
    }
    return (
        <div className={`rounded-xl border bg-card p-3 space-y-2.5 max-w-[95%] ${latest ? "border-teal-300" : "border-border opacity-80"}`}>
            <div>
                <p className="text-sm font-semibold">{proposal.name}</p>
                <p className="text-xs text-muted-foreground">{proposal.summary}</p>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
                <Tag className="h-3 w-3 text-muted-foreground" />
                {proposal.trigger_keywords.map(k => <span key={k} className="text-[10px] px-1.5 py-0.5 rounded-md border border-border bg-muted">{k}</span>)}
            </div>
            <ol className="space-y-1.5">
                {proposal.steps.map((s, i) => (
                    <li key={s.id} className="rounded-lg bg-muted/50 px-2.5 py-1.5 text-xs">
                        <p className="whitespace-pre-wrap"><span className="font-semibold text-teal-700 dark:text-teal-400">{i + 1}.</span> {s.message}</p>
                        {s.options.map((o, oi) => (
                            <p key={oi} className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
                                <CornerDownRight className="h-3 w-3 shrink-0" />“{o.match.join(", ")}” → {label(o.next_step)}
                            </p>
                        ))}
                        {s.fallback_step && (
                            <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground"><CornerDownRight className="h-3 w-3 shrink-0" />otherwise → {label(s.fallback_step)}</p>
                        )}
                    </li>
                ))}
            </ol>
            <p className="text-[10px] text-muted-foreground">{usage.input_tokens + usage.output_tokens} tokens · {money(usage.cost_usd)}</p>
        </div>
    )
}
