import type { RecentReply } from "@/app/wa-automation-actions"

const REPLY_LABEL: Record<string, string> = { ai: "AI reply", fallback: "Fallback", handover: "Handover", faq: "FAQ", scheduled: "Scheduled", moderation: "Removed", translation: "Translation", re_engagement: "Win-back", business_hours: "Away message", drip: "Drip step", feedback: "Feedback request", lead_followup: "Lead follow-up" }

/** Real replies the worker sent on WhatsApp (from auto_reply_log). */
export function RecentReplies({ replies, emptyText }: { replies: RecentReply[]; emptyText: string }) {
    return (
        <div className="bg-card rounded-xl border border-border/60 p-4 space-y-3">
            <p className="text-sm font-semibold">Recent WhatsApp activity</p>
            {replies.length === 0 ? (
                <p className="text-xs text-muted-foreground">{emptyText}</p>
            ) : (
                <ul className="space-y-2.5">
                    {replies.map(r => (
                        <li key={r.id} className="text-xs border-b border-border/40 last:border-0 pb-2 last:pb-0">
                            <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                                <span>+{r.contact_identifier.split("@")[0]} · {REPLY_LABEL[r.reply_type] ?? r.reply_type}</span>
                                <span>{new Date(r.created_at).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })}</span>
                            </div>
                            {r.trigger_text && <p className="mt-0.5 text-muted-foreground line-clamp-1">“{r.trigger_text}”</p>}
                            <p className="mt-0.5 line-clamp-2">{r.reply_text}</p>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    )
}
