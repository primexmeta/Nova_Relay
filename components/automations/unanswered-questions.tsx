"use client"

import { useEffect, useState, useTransition } from "react"
import { HelpCircle, Loader2, RefreshCw } from "lucide-react"
import { getUnansweredFaqQuestions, type UnansweredQuestion } from "@/app/wa-automation-actions"

/** What customers asked that no FAQ question matched — the gap list for "what should I add next". */
export function UnansweredQuestions() {
    const [questions, setQuestions] = useState<UnansweredQuestion[] | null>(null)
    const [isPending, startTransition] = useTransition()

    const load = () => startTransition(async () => setQuestions(await getUnansweredFaqQuestions()))
    useEffect(load, [])

    return (
        <div className="bg-card rounded-xl border border-border/60 p-4 space-y-3">
            <div className="flex items-center justify-between">
                <p className="text-sm font-semibold flex items-center gap-1.5"><HelpCircle className="h-3.5 w-3.5 text-amber-600" />Unanswered questions</p>
                <button type="button" onClick={load} disabled={isPending} className="p-1.5 text-muted-foreground hover:text-foreground" title="Refresh">
                    {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                </button>
            </div>
            {questions?.length === 0 && <p className="text-xs text-muted-foreground">Nothing yet — every message so far matched a question or a menu option.</p>}
            {questions && questions.length > 0 && (
                <ul className="space-y-2">
                    {questions.map(q => (
                        <li key={q.question} className="flex items-start justify-between gap-2 text-xs border-b border-border/40 last:border-0 pb-2 last:pb-0">
                            <span className="text-foreground line-clamp-2">“{q.question}”</span>
                            <span className="shrink-0 rounded-full bg-amber-50 text-amber-700 border border-amber-200 px-1.5 py-0.5 font-semibold">{q.count}×</span>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    )
}
