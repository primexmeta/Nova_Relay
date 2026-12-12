import { Coins } from "lucide-react"
import type { AiCostBucket, AiCostSummary } from "@/app/logs-actions"

const usd = (n: number) => `$${n < 0.01 ? n.toFixed(5) : n < 1 ? n.toFixed(4) : n.toFixed(2)}`
const money = (b: AiCostBucket) => (b.calls > 0 && b.unpriced === b.calls ? "n/a" : usd(b.cost))
const tokens = (b: AiCostBucket) => (b.inputTokens + b.outputTokens).toLocaleString()

const FEATURE_LABEL: Record<string, string> = {
    ai_reply: "AI auto-reply",
    "ai_reply (before tracking)": "AI auto-reply (before tracking)",
    ai_reply_preview: "AI reply (dashboard preview)",
    ai_builder: "AI Builder",
    lead_capture: "Lead capture",
    conversation_tags: "Sentiment & intent tags",
    booking_requests: "Booking requests",
    support_tickets: "Support tickets",
    auto_translation: "Auto translation",
    moderation: "Hate-speech detection",
    wa_summary: "WhatsApp conversation summary",
    email_summary: "Email conversation summary",
    email_ai_reply: "Email AI reply",
}
const label = (f: string) => FEATURE_LABEL[f] ?? f

/** Cost of every Claude call, by period, by feature and by contact. Read from ai_interaction_log. */
export function AiCostPanel({ summary }: { summary: AiCostSummary }) {
    const { totals, byFeature, byContact, byDay } = summary
    const tiles: Array<[string, AiCostBucket]> = [["Today", totals.today], ["Last 7 days", totals.last7], ["Last 30 days", totals.last30], ["All time", totals.all]]
    const maxDay = Math.max(...byDay.map(d => d.cost), 0.000001)
    const maxFeature = Math.max(...byFeature.map(f => f.cost), 0.000001)

    return (
        <div className="border border-border rounded-xl bg-card overflow-hidden">
            <div className="flex items-center gap-2.5 px-5 py-3.5 border-b border-border bg-muted/20">
                <div className="h-7 w-7 rounded-md bg-amber-500/10 flex items-center justify-center">
                    <Coins className="h-3.5 w-3.5 text-amber-600" />
                </div>
                <div>
                    <p className="text-sm font-semibold text-foreground">AI cost</p>
                    <p className="text-xs text-muted-foreground">What Claude has cost you, from the token counts of every call</p>
                </div>
            </div>

            <div className="p-5 space-y-5">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    {tiles.map(([name, b]) => (
                        <div key={name} className="rounded-lg border border-border/60 p-3">
                            <p className="text-xs text-muted-foreground">{name}</p>
                            <p className="text-xl font-bold text-foreground tabular-nums">{money(b)}</p>
                            <p className="text-[11px] text-muted-foreground tabular-nums">{b.calls.toLocaleString()} calls · {tokens(b)} tokens</p>
                        </div>
                    ))}
                </div>

                {byDay.length > 0 && (
                    <div>
                        <p className="text-xs font-medium text-muted-foreground mb-2">Daily cost, last 14 days</p>
                        <div className="flex items-end gap-1 h-20" role="img" aria-label="Daily AI cost">
                            {byDay.map(d => (
                                <div key={d.day} className="flex-1 min-w-0 flex flex-col items-center justify-end h-full group" title={`${d.day}: ${usd(d.cost)} · ${d.calls} calls`}>
                                    <div className={`w-full rounded-t transition-colors ${d.calls === 0 ? "bg-muted" : "bg-violet-500/70 group-hover:bg-violet-500"}`} style={{ height: d.calls === 0 ? "3px" : `${Math.max(6, (d.cost / maxDay) * 100)}%` }} />
                                </div>
                            ))}
                        </div>
                        <div className="flex justify-between text-[10px] text-muted-foreground mt-1"><span>{byDay[0]!.day}</span><span>{byDay[byDay.length - 1]!.day}</span></div>
                    </div>
                )}

                <div className="grid lg:grid-cols-2 gap-5">
                    <div>
                        <p className="text-xs font-medium text-muted-foreground mb-2">By feature</p>
                        {byFeature.length === 0 ? <p className="text-xs text-muted-foreground">No AI calls recorded yet.</p> : (
                            <ul className="space-y-2">
                                {byFeature.map(f => (
                                    <li key={f.feature} className="text-xs">
                                        <div className="flex items-baseline justify-between gap-2">
                                            <span className="truncate text-foreground">{label(f.feature)}</span>
                                            <span className="tabular-nums font-medium shrink-0">{money(f)} <span className="text-muted-foreground font-normal">· {f.calls.toLocaleString()}</span></span>
                                        </div>
                                        <div className="h-1 mt-1 rounded-full bg-muted overflow-hidden"><div className="h-full rounded-full bg-violet-500/70" style={{ width: `${Math.max(2, (f.cost / maxFeature) * 100)}%` }} /></div>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>

                    <div>
                        <p className="text-xs font-medium text-muted-foreground mb-2">Top contacts by cost</p>
                        {byContact.length === 0 ? <p className="text-xs text-muted-foreground">No per-contact AI calls recorded yet.</p> : (
                            <ul className="space-y-1.5">
                                {byContact.map(c => (
                                    <li key={c.contact} className="flex items-baseline justify-between gap-2 text-xs">
                                        <span className="truncate font-mono text-foreground" title={c.contact}>{c.contact.split("@")[0]}<span className="text-muted-foreground"> · {c.platform}</span></span>
                                        <span className="tabular-nums font-medium shrink-0">{money(c)} <span className="text-muted-foreground font-normal">· {c.calls.toLocaleString()}</span></span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </div>

                {(summary.unpriced > 0 || summary.truncated) && (
                    <p className="text-[11px] text-muted-foreground">
                        {summary.unpriced > 0 && `${summary.unpriced.toLocaleString()} older calls were made before cost tracking and have no cost recorded. `}
                        {summary.truncated && "Showing the newest 20,000 calls."}
                    </p>
                )}
            </div>
        </div>
    )
}
