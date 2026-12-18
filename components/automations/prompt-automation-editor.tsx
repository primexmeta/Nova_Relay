"use client"

import { useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Building2, Brain, BookOpen, MessageSquareText, ShieldBan, UserRound, Clock, Wand2 } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { savePromptAutomation, type RecentReply } from "@/app/wa-automation-actions"
import { PROMPT_TEMPLATES, type PromptAutomationConfig, type WorkerStatus } from "@/lib/automations/prompt-based"
import type { AutomationChannel } from "@/lib/automations/catalog"
import { TagInput } from "./tag-input"
import { Field, Section, ToggleRow } from "./editor-ui"
import { PromptChatPreview } from "./prompt-chat-preview"
import { EditorTopBar } from "./editor-top-bar"
import { RecentReplies } from "./recent-replies"
import { confirmAction } from "@/components/confirm-dialog"

const TONES = [
    { value: "friendly", label: "Friendly", hint: "Warm, casual" },
    { value: "professional", label: "Professional", hint: "Clear, polite" },
    { value: "salesy", label: "Sales", hint: "Persuasive, pushes to buy" },
    { value: "formal", label: "Formal", hint: "Respectful, no slang" },
] as const

const LENGTHS = [
    { value: "short", label: "Short", hint: "1–3 sentences" },
    { value: "medium", label: "Medium", hint: "A short paragraph" },
    { value: "detailed", label: "Detailed", hint: "Full answers" },
] as const

const LANGUAGES = ["auto", "English", "Hindi", "Hinglish", "Gujarati", "Marathi", "Bengali", "Tamil", "Telugu", "Kannada", "Punjabi", "Urdu", "Arabic", "Spanish"]
const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
const TIMEZONES = ["Asia/Kolkata", "Asia/Dubai", "Asia/Singapore", "Europe/London", "America/New_York", "America/Los_Angeles", "Australia/Sydney", "UTC"]

type Props = {
    initialConfig: PromptAutomationConfig
    initialEnabled: boolean
    initialChannel: AutomationChannel
    status: WorkerStatus
    recentReplies: RecentReply[]
}

export function PromptAutomationEditor({ initialConfig, initialEnabled, initialChannel, status, recentReplies }: Props) {
    const [config, setConfig] = useState(initialConfig)
    const [enabled, setEnabled] = useState(initialEnabled)
    const [channel, setChannel] = useState<AutomationChannel>(initialChannel)
    const [saved, setSaved] = useState(() => JSON.stringify({ c: initialConfig, e: initialEnabled, ch: initialChannel }))
    const [isPending, startTransition] = useTransition()
    const router = useRouter()

    const dirty = useMemo(() => JSON.stringify({ c: config, e: enabled, ch: channel }) !== saved, [config, enabled, channel, saved])
    const set = <K extends keyof PromptAutomationConfig>(k: K, v: PromptAutomationConfig[K]) => setConfig(c => ({ ...c, [k]: v }))
    const setHours = (patch: Partial<PromptAutomationConfig["active_hours"]>) => setConfig(c => ({ ...c, active_hours: { ...c.active_hours, ...patch } }))
    const setHandover = (patch: Partial<PromptAutomationConfig["handover"]>) => setConfig(c => ({ ...c, handover: { ...c.handover, ...patch } }))

    function save(nextEnabled = enabled, nextChannel = channel) {
        startTransition(async () => {
            const res = await savePromptAutomation(config, nextEnabled, nextChannel)
            if (res.error) { toast.error(res.error); return }
            setEnabled(nextEnabled)
            setChannel(nextChannel)
            setSaved(JSON.stringify({ c: config, e: nextEnabled, ch: nextChannel }))
            toast.success(nextEnabled !== enabled || nextChannel !== channel ? `Automation ${nextEnabled ? `enabled` : "disabled"} and saved` : res.success!)
            router.refresh()
        })
    }

    async function applyTemplate(t: (typeof PROMPT_TEMPLATES)[number]) {
        if (config.system_prompt.trim() && !(await confirmAction({ title: "Use this template?", description: "It replaces your current prompt and knowledge base. Nothing is saved until you press Save.", confirmLabel: "Replace" }))) return
        setConfig(c => ({ ...c, business_type: c.business_type || t.business_type, system_prompt: t.system_prompt, knowledge_base: t.knowledge_base }))
    }

    return (
        <div className="w-full space-y-4">
            <EditorTopBar
                automationKey="prompt_based"
                title="Prompt based automation"
                subtitle="AI replies to every WhatsApp message using your business prompt"
                status={status}
                enabled={enabled}
                dirty={dirty}
                saving={isPending}
                onToggle={(v, ch) => save(v, v ? ch : channel)}
                onSave={() => save()}
            />

            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px] items-start">
                {/* Settings */}
                <Tabs defaultValue="business" className="min-w-0">
                    <TabsList className="grid w-full grid-cols-4">
                        <TabsTrigger value="business" className="text-xs gap-1"><Building2 className="h-3.5 w-3.5" />Business</TabsTrigger>
                        <TabsTrigger value="style" className="text-xs gap-1"><MessageSquareText className="h-3.5 w-3.5" />Reply style</TabsTrigger>
                        <TabsTrigger value="rules" className="text-xs gap-1"><ShieldBan className="h-3.5 w-3.5" />Rules</TabsTrigger>
                        <TabsTrigger value="conditions" className="text-xs gap-1"><Clock className="h-3.5 w-3.5" />Conditions</TabsTrigger>
                    </TabsList>

                    {/* ── Business ─────────────────────────────── */}
                    <TabsContent value="business" className="mt-4 space-y-4">
                        <Section icon={Building2} tint="bg-teal-500/10 text-teal-600" title="Business profile" subtitle="Who the AI is replying for">
                            <div className="grid gap-3 sm:grid-cols-2">
                                <Field label="Business name">
                                    <Input value={config.business_name} onChange={e => set("business_name", e.target.value)} placeholder="e.g. Sharma Sweets" className="h-9 text-sm" />
                                </Field>
                                <Field label="Business type">
                                    <Input value={config.business_type} onChange={e => set("business_type", e.target.value)} placeholder="e.g. sweet shop, salon, coaching" className="h-9 text-sm" />
                                </Field>
                            </div>
                        </Section>

                        <Section icon={Brain} tint="bg-teal-500/10 text-teal-600" title="Business prompt" subtitle="Tell the AI about your business, what to say and how to behave">
                            <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-[11px] text-muted-foreground inline-flex items-center gap-1"><Wand2 className="h-3 w-3" />Start from:</span>
                                {PROMPT_TEMPLATES.map(t => (
                                    <button key={t.label} type="button" onClick={() => applyTemplate(t)}
                                        className="text-[11px] px-2 py-0.5 rounded-full border border-border/60 hover:border-teal-300 hover:text-teal-700">
                                        {t.label}
                                    </button>
                                ))}
                            </div>
                            <Textarea
                                value={config.system_prompt}
                                onChange={e => set("system_prompt", e.target.value)}
                                rows={9}
                                placeholder={"e.g. You are the WhatsApp assistant for Sharma Sweets in Jaipur. Help customers with sweets, prices, bulk/wedding orders and delivery. Always try to take the order: ask item, quantity, delivery date and address."}
                                className="text-sm rounded-lg"
                            />
                            <p className="text-[11px] text-muted-foreground text-right">{config.system_prompt.length.toLocaleString()} / 20,000</p>
                        </Section>

                        <Section icon={BookOpen} tint="bg-emerald-500/10 text-emerald-600" title="Knowledge base" subtitle="Facts the AI can use: products, prices, timings, address, policies, FAQs">
                            <Textarea
                                value={config.knowledge_base}
                                onChange={e => set("knowledge_base", e.target.value)}
                                rows={8}
                                placeholder={"Address: MI Road, Jaipur\nTimings: 9am–10pm, all days\nDelivery: free above ₹999\n\nKaju katli — ₹900/kg\nRasgulla — ₹350/kg"}
                                className="text-sm rounded-lg font-mono"
                            />
                            <p className="text-[11px] text-muted-foreground">The AI is told not to invent prices or policies that aren&apos;t written here.</p>
                        </Section>
                    </TabsContent>

                    {/* ── Reply style ───────────────────────────── */}
                    <TabsContent value="style" className="mt-4 space-y-4">
                        <Section icon={MessageSquareText} tint="bg-sky-500/10 text-sky-600" title="Tone" subtitle="How replies should sound">
                            <ChoiceGrid options={TONES} value={config.tone} onChange={v => set("tone", v)} />
                        </Section>
                        <Section icon={MessageSquareText} tint="bg-sky-500/10 text-sky-600" title="Reply length">
                            <ChoiceGrid options={LENGTHS} value={config.response_length} onChange={v => set("response_length", v)} />
                        </Section>
                        <Section icon={MessageSquareText} tint="bg-sky-500/10 text-sky-600" title="Language & emojis">
                            <div className="grid gap-3 sm:grid-cols-2">
                                <Field label="Reply language">
                                    <Select value={config.language} onValueChange={v => set("language", v)}>
                                        <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            {LANGUAGES.map(l => <SelectItem key={l} value={l}>{l === "auto" ? "Same as customer (auto)" : l}</SelectItem>)}
                                        </SelectContent>
                                    </Select>
                                </Field>
                                <ToggleRow label="Use emojis" hint="Light, natural emoji use" checked={config.use_emojis} onChange={v => set("use_emojis", v)} />
                            </div>
                        </Section>
                    </TabsContent>

                    {/* ── Rules ─────────────────────────────────── */}
                    <TabsContent value="rules" className="mt-4 space-y-4">
                        <Section icon={ShieldBan} tint="bg-emerald-500/10 text-emerald-600" title="Allowed topics" subtitle="Optional — the AI keeps the conversation to these topics">
                            <TagInput tone="green" value={config.allowed_topics} onChange={v => set("allowed_topics", v)}
                                placeholder="e.g. pricing, orders, delivery" emptyText="No limit — AI can talk about anything related to your business" />
                        </Section>
                        <Section icon={ShieldBan} tint="bg-rose-500/10 text-rose-600" title="Restricted topics" subtitle="If a message mentions these, the AI does not answer — the fallback is used">
                            <TagInput tone="red" value={config.restricted_topics} onChange={v => set("restricted_topics", v)}
                                placeholder="e.g. politics, refund dispute, competitor" emptyText="No restricted topics" />
                        </Section>
                        <Section icon={ShieldBan} tint="bg-amber-500/10 text-amber-600" title="Fallback" subtitle="What happens for restricted topics or when the AI can't reply">
                            <div className="flex gap-2">
                                {(["reply", "silent"] as const).map(m => (
                                    <button key={m} type="button" onClick={() => set("fallback_mode", m)}
                                        className={`flex-1 text-left rounded-lg border px-3 py-2 ${config.fallback_mode === m ? "border-teal-400 bg-teal-50" : "border-border/60"}`}>
                                        <p className="text-xs font-semibold">{m === "reply" ? "Send fallback message" : "Stay silent"}</p>
                                        <p className="text-[11px] text-muted-foreground">{m === "reply" ? "Reply with the message below" : "Don't reply at all"}</p>
                                    </button>
                                ))}
                            </div>
                            {config.fallback_mode === "reply" && (
                                <Textarea value={config.fallback_message} onChange={e => set("fallback_message", e.target.value)} rows={2} className="text-sm rounded-lg" />
                            )}
                        </Section>
                        <Section icon={UserRound} tint="bg-emerald-500/10 text-emerald-600" title="When you reply yourself" subtitle="A reply from you (Inbox, your phone, the API or MCP) pauses AI, FAQ and flow replies in that chat, so they do not talk over you">
                            <Field label="Pause bots in that chat for (hours, 0 = never pause)">
                                <Input type="number" min={0} max={720} value={config.human_reply_pause_hours}
                                    onChange={e => set("human_reply_pause_hours", Number(e.target.value))} className="h-9 text-sm w-32" />
                            </Field>
                            <p className="text-[11px] text-muted-foreground">Each chat in the Inbox has an AI on / paused / off switch in its header to resume early or turn bots off for that person. Campaign messages and the bots&apos; own replies do not pause anything.</p>
                        </Section>
                        <Section icon={UserRound} tint="bg-emerald-500/10 text-emerald-600" title="Human handover" subtitle="Let customers ask for a real person — the AI pauses for that chat">
                            <ToggleRow label="Enable handover" checked={config.handover.enabled} onChange={v => setHandover({ enabled: v })} />
                            {config.handover.enabled && (
                                <div className="space-y-3">
                                    <Field label="Trigger words">
                                        <TagInput value={config.handover.keywords} onChange={v => setHandover({ keywords: v })} placeholder="e.g. human, agent, call me" />
                                    </Field>
                                    <Field label="Reply sent on handover">
                                        <Textarea value={config.handover.message} onChange={e => setHandover({ message: e.target.value })} rows={2} className="text-sm rounded-lg" />
                                    </Field>
                                    <Field label="Pause AI for this contact (hours)">
                                        <Input type="number" min={0} max={720} value={config.handover.pause_hours}
                                            onChange={e => setHandover({ pause_hours: Number(e.target.value) })} className="h-9 text-sm w-32" />
                                    </Field>
                                </div>
                            )}
                        </Section>
                    </TabsContent>

                    {/* ── Conditions ────────────────────────────── */}
                    <TabsContent value="conditions" className="mt-4 space-y-4">
                        <Section icon={Clock} tint="bg-teal-500/10 text-teal-600" title="Reply delay" subtitle="Wait before replying so quick back-to-back messages are answered together">
                            <div className="flex items-center gap-2">
                                <Input type="number" min={0} max={300} value={config.reply_delay_seconds}
                                    onChange={e => set("reply_delay_seconds", Number(e.target.value))} className="h-9 text-sm w-28" />
                                <span className="text-xs text-muted-foreground">seconds (0–300)</span>
                            </div>
                        </Section>

                        <Section icon={Clock} tint="bg-teal-500/10 text-teal-600" title="Active hours" subtitle="Only reply during these hours — outside them the AI stays silent">
                            <ToggleRow label="Limit to active hours" hint="Off = reply 24×7" checked={config.active_hours.enabled} onChange={v => setHours({ enabled: v })} />
                            {config.active_hours.enabled && (
                                <div className="space-y-3">
                                    <div className="flex flex-wrap gap-1.5">
                                        {DAYS.map(d => {
                                            const on = config.active_hours.days.includes(d)
                                            return (
                                                <button key={d} type="button"
                                                    onClick={() => setHours({ days: on ? config.active_hours.days.filter(x => x !== d) : [...config.active_hours.days, d] })}
                                                    className={`text-xs capitalize w-11 py-1 rounded-md border ${on ? "bg-teal-600 text-white border-teal-600" : "border-border/60 text-muted-foreground"}`}>
                                                    {d}
                                                </button>
                                            )
                                        })}
                                    </div>
                                    <div className="grid gap-3 sm:grid-cols-3">
                                        <Field label="From">
                                            <Input type="time" value={config.active_hours.start} onChange={e => setHours({ start: e.target.value })} className="h-9 text-sm" />
                                        </Field>
                                        <Field label="To">
                                            <Input type="time" value={config.active_hours.end} onChange={e => setHours({ end: e.target.value })} className="h-9 text-sm" />
                                        </Field>
                                        <Field label="Timezone">
                                            <Select value={config.active_hours.timezone} onValueChange={v => setHours({ timezone: v })}>
                                                <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                                                <SelectContent>{TIMEZONES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                                            </Select>
                                        </Field>
                                    </div>
                                    <p className="text-[11px] text-muted-foreground">Overnight windows work too, e.g. 22:00 → 06:00.</p>
                                </div>
                            )}
                        </Section>

                        <Section icon={Clock} tint="bg-slate-500/10 text-slate-600" title="Excluded numbers" subtitle="The AI never replies to these numbers (staff, family, VIP clients you handle yourself)">
                            <TagInput value={config.excluded_numbers} onChange={v => set("excluded_numbers", v)}
                                placeholder="e.g. +91 98765 43210" emptyText="No excluded numbers" />
                        </Section>

                        <div className="rounded-xl border border-dashed border-border p-4 text-xs text-muted-foreground space-y-1">
                            <p className="font-medium text-foreground">Always applied by the worker</p>
                            <p>• Replies only in personal chats (not groups) • Customers who send STOP are opted out • Each message is answered once • Replies on keyword flows (Conditions based automation) take priority over AI</p>
                        </div>
                    </TabsContent>
                </Tabs>

                {/* Preview + activity */}
                <div className="space-y-4 lg:sticky lg:top-4">
                    <PromptChatPreview config={config} />
                    <RecentReplies replies={recentReplies} emptyText="No replies yet. Once enabled, real replies sent by the worker show up here." />
                </div>
            </div>
        </div>
    )
}

// ─── small building blocks ────────────────────────────────────────────────────

function ChoiceGrid<T extends string>({ options, value, onChange }: {
    options: ReadonlyArray<{ value: T; label: string; hint: string }>
    value: T
    onChange: (v: T) => void
}) {
    return (
        <div className="grid gap-2 grid-cols-2 sm:grid-cols-4">
            {options.map(o => (
                <button key={o.value} type="button" onClick={() => onChange(o.value)}
                    className={`text-left rounded-lg border px-3 py-2 transition-colors ${value === o.value ? "border-teal-400 bg-teal-50" : "border-border/60 hover:border-teal-200"}`}>
                    <p className="text-xs font-semibold">{o.label}</p>
                    <p className="text-[11px] text-muted-foreground">{o.hint}</p>
                </button>
            ))}
        </div>
    )
}
