"use client"

import { useEffect, useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import Link from "next/link"
import { MessageSquareText, Phone, RefreshCw, Loader2, Smile, Frown, Meh, AlertTriangle } from "lucide-react"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { getConversationTags, saveConversationTagsAutomation } from "@/app/wa-automation-actions"
import type { ConversationTag, ConversationTagsConfig } from "@/lib/automations/conversation-tags"
import type { WorkerStatus } from "@/lib/automations/prompt-based"
import type { AutomationChannel } from "@/lib/automations/catalog"
import { EditorTopBar } from "./editor-top-bar"
import { Section } from "./editor-ui"
import { TagInput } from "./tag-input"

type Props = {
    initialConfig: ConversationTagsConfig
    initialEnabled: boolean
    initialChannel: AutomationChannel
    status: WorkerStatus
    /** whether Prompt-based automation's business_name/system_prompt is filled in — that's what classification reads for business context */
    businessProfileSet: boolean
}

const SENTIMENT_ICON = { positive: Smile, neutral: Meh, negative: Frown }
const SENTIMENT_TONE = { positive: "text-emerald-600", neutral: "text-muted-foreground", negative: "text-rose-600" }

export function ConversationTagsEditor({ initialConfig, initialEnabled, initialChannel, status, businessProfileSet }: Props) {
    const [config, setConfig] = useState(initialConfig)
    const [enabled, setEnabled] = useState(initialEnabled)
    const [channel, setChannel] = useState<AutomationChannel>(initialChannel)
    const [saved, setSaved] = useState(() => JSON.stringify({ c: initialConfig, e: initialEnabled, ch: initialChannel }))
    const [isPending, startTransition] = useTransition()
    const router = useRouter()

    const dirty = useMemo(() => JSON.stringify({ c: config, e: enabled, ch: channel }) !== saved, [config, enabled, channel, saved])
    const set = <K extends keyof ConversationTagsConfig>(k: K, v: ConversationTagsConfig[K]) => setConfig(c => ({ ...c, [k]: v }))

    function save(nextEnabled = enabled, nextChannel = channel) {
        startTransition(async () => {
            const res = await saveConversationTagsAutomation(config, nextEnabled, nextChannel)
            if (res.error) { toast.error(res.error); return }
            setEnabled(nextEnabled)
            setChannel(nextChannel)
            setSaved(JSON.stringify({ c: config, e: nextEnabled, ch: nextChannel }))
            toast.success(nextEnabled !== enabled || nextChannel !== channel ? `Sentiment & intent tagging ${nextEnabled ? "enabled" : "disabled"} and saved` : res.success!)
            router.refresh()
        })
    }

    return (
        <div className="w-full space-y-4">
            <EditorTopBar
                automationKey="conversation_tags"
                title="Sentiment & intent tagging"
                subtitle="Reads every conversation in the background and tags it — it never sends a reply"
                status={status}
                enabled={enabled}
                dirty={dirty}
                saving={isPending}
                onToggle={(v, ch) => save(v, v ? ch : channel)}
                onSave={() => save()}
            />

            {!businessProfileSet && (
                <div role="alert" className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs text-amber-900">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>
                        No business description is set yet, so intent tagging (&quot;sales&quot; vs. &quot;support&quot; vs. &quot;complaint&quot;) can only judge from the message alone — it&apos;ll be more accurate once you{" "}
                        <Link href="/whatsapp/automation/prompt_based" className="font-medium underline underline-offset-2">describe your business in Prompt-based automation</Link>, even if you don&apos;t turn that automation on.
                    </span>
                </div>
            )}

            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px] items-start">
                <div className="space-y-4 min-w-0">
                    <Section icon={MessageSquareText} tint="bg-emerald-500/10 text-emerald-600" title="Additional notes" subtitle="Optional — on top of your Prompt-based automation's business description above">
                        <Textarea value={config.business_context} onChange={e => set("business_context", e.target.value)}
                            placeholder="e.g. Messages mentioning a competitor by name are always 'sales'." rows={3} className="text-sm rounded-lg" />
                    </Section>

                    <Section icon={Phone} tint="bg-rose-500/10 text-rose-700" title="Excluded numbers" subtitle="Never tagged, e.g. your own team's numbers">
                        <TagInput value={config.excluded_numbers} onChange={v => set("excluded_numbers", v)} placeholder="91XXXXXXXXXX" tone="red" />
                    </Section>
                </div>

                <div className="lg:sticky lg:top-4">
                    <TagsPanel />
                </div>
            </div>
        </div>
    )
}

/** Live tagged conversations — the dashboard reads wa_conversation_tags directly. */
function TagsPanel() {
    const [tags, setTags] = useState<ConversationTag[] | null>(null)
    const [isPending, startTransition] = useTransition()

    const load = () => startTransition(async () => setTags(await getConversationTags()))
    useEffect(load, [])

    return (
        <div className="bg-card rounded-xl border border-border/60 p-4 space-y-3">
            <div className="flex items-center justify-between">
                <p className="text-sm font-semibold">Tagged conversations</p>
                <button type="button" onClick={load} disabled={isPending} className="p-1.5 text-muted-foreground hover:text-foreground" title="Refresh">
                    {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                </button>
            </div>
            {tags?.length === 0 && <p className="text-xs text-muted-foreground">Nothing tagged yet. They&apos;ll show up here as conversations come in.</p>}
            <div className="space-y-2 max-h-[560px] overflow-y-auto">
                {tags?.map(tag => {
                    const SentimentIcon = tag.sentiment ? SENTIMENT_ICON[tag.sentiment] : Meh
                    return (
                        <div key={tag.id} className="rounded-lg border border-border/60 p-3 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                                <p className="text-xs font-semibold truncate min-w-0">{tag.contact_name || tag.chat_id.split("@")[0]}</p>
                                <div className="flex items-center gap-1.5 shrink-0">
                                    {tag.sentiment && <SentimentIcon className={`h-3.5 w-3.5 ${SENTIMENT_TONE[tag.sentiment]}`} />}
                                    {tag.intent && <Badge variant="outline" className="text-[10px] capitalize">{tag.intent}</Badge>}
                                </div>
                            </div>
                            {tag.last_message && <p className="text-xs text-muted-foreground line-clamp-2">{tag.last_message}</p>}
                            <p className="text-[10px] text-muted-foreground">{tag.message_count} message{tag.message_count === 1 ? "" : "s"} tagged</p>
                        </div>
                    )
                })}
            </div>
        </div>
    )
}
