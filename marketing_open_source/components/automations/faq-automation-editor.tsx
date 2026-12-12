"use client"

import { useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { ListTree, MessageSquareText, Settings2, Zap, UserRound, Home, CircleCheck, Clock, BarChart3, ListOrdered } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { saveFaqAutomation, type RecentReply } from "@/app/wa-automation-actions"
import { countQuestions, type FaqConfig } from "@/lib/automations/faq"
import type { WorkerStatus } from "@/lib/automations/prompt-based"
import type { AutomationChannel } from "@/lib/automations/catalog"
import { EditorTopBar } from "./editor-top-bar"
import { Field, Section, ToggleRow } from "./editor-ui"
import { FaqQuestionTree } from "./faq-question-tree"
import { FaqChatPreview } from "./faq-chat-preview"
import { RecentReplies } from "./recent-replies"
import { UnansweredQuestions } from "./unanswered-questions"
import { TagInput } from "./tag-input"

type Props = {
    initialConfig: FaqConfig
    initialEnabled: boolean
    initialChannel: AutomationChannel
    status: WorkerStatus
    recentReplies: RecentReply[]
    businessName?: string
}

export function FaqAutomationEditor({ initialConfig, initialEnabled, initialChannel, status, recentReplies, businessName }: Props) {
    const [config, setConfig] = useState(initialConfig)
    const [enabled, setEnabled] = useState(initialEnabled)
    const [channel, setChannel] = useState<AutomationChannel>(initialChannel)
    const [saved, setSaved] = useState(() => JSON.stringify({ c: initialConfig, e: initialEnabled, ch: initialChannel }))
    const [isPending, startTransition] = useTransition()
    const router = useRouter()

    const dirty = useMemo(() => JSON.stringify({ c: config, e: enabled, ch: channel }) !== saved, [config, enabled, channel, saved])
    const set = <K extends keyof FaqConfig>(k: K, v: FaqConfig[K]) => setConfig(c => ({ ...c, [k]: v }))
    const patch = <K extends "main_menu_option" | "human_option" | "end_option">(k: K, v: Partial<FaqConfig[K]>) =>
        setConfig(c => ({ ...c, [k]: { ...c[k], ...v } }))

    function save(nextEnabled = enabled, nextChannel = channel) {
        startTransition(async () => {
            const res = await saveFaqAutomation(config, nextEnabled, nextChannel)
            if (res.error) { toast.error(res.error); return }
            setEnabled(nextEnabled)
            setChannel(nextChannel)
            setSaved(JSON.stringify({ c: config, e: nextEnabled, ch: nextChannel }))
            toast.success(nextEnabled !== enabled || nextChannel !== channel ? `FAQ ${nextEnabled ? `enabled on ${nextChannel === "meta" ? "Meta API" : "WhatsApp Web"}` : "disabled"} and saved` : res.success!)
            router.refresh()
        })
    }

    return (
        <div className="w-full space-y-4">
            <EditorTopBar
                automationKey="faq"
                title="FAQ"
                subtitle="Customers pick a question from a menu, get the answer, and continue with follow-up questions"
                status={status}
                enabled={enabled}
                channel={channel}
                dirty={dirty}
                saving={isPending}
                onToggle={(v, ch) => save(v, v ? ch : channel)}
                onSave={() => save()}
            />

            {channel === "meta" && (
                <p className="text-[11px] text-sky-800 bg-sky-50 border border-sky-200 rounded-md px-3 py-2">
                    Meta API: the tap-to-choose menu is sent as reply buttons (up to 3 options) or a list (up to 10). Bigger menus fall back to a numbered text menu; typing the number always works.
                </p>
            )}

            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px] items-start">
                <Tabs defaultValue="questions" className="min-w-0">
                    <TabsList className="grid w-full grid-cols-3">
                        <TabsTrigger value="questions" className="text-xs gap-1"><ListTree className="h-3.5 w-3.5" />Questions</TabsTrigger>
                        <TabsTrigger value="messages" className="text-xs gap-1"><MessageSquareText className="h-3.5 w-3.5" />Messages</TabsTrigger>
                        <TabsTrigger value="options" className="text-xs gap-1"><Settings2 className="h-3.5 w-3.5" />Options</TabsTrigger>
                    </TabsList>

                    {/* ── Questions ─────────────────────────────── */}
                    <TabsContent value="questions" className="mt-4 space-y-4">
                        <Section icon={ListTree} tint="bg-emerald-500/10 text-emerald-600" title="Question menu"
                            subtitle={`${countQuestions(config.questions)} question(s). The first level is the main menu; open a question to add follow-up questions.`}>
                            <FaqQuestionTree nodes={config.questions} depth={1} onChange={q => set("questions", q)} />
                        </Section>
                        <div className="rounded-xl border border-dashed border-border p-4 text-xs text-muted-foreground space-y-1">
                            <p className="font-medium text-foreground">How the conversation goes</p>
                            <p>1. Customer sends a message → welcome message + main menu.</p>
                            <p>2. Customer taps (or types the number of) a question → its answer is sent.</p>
                            <p>3. If that question has follow-ups, they are sent as the next menu; otherwise the main menu comes back.</p>
                            <p>4. Main menu / Talk to a human / That&apos;s all options are added automatically (see Options).</p>
                        </div>
                    </TabsContent>

                    {/* ── Messages ──────────────────────────────── */}
                    <TabsContent value="messages" className="mt-4 space-y-4">
                        <Section icon={MessageSquareText} tint="bg-violet-500/10 text-violet-600" title="Welcome" subtitle="First message of the conversation. {{name}} = customer's WhatsApp name">
                            <Textarea value={config.welcome_message} onChange={e => set("welcome_message", e.target.value)} rows={3} className="text-sm rounded-lg" />
                        </Section>

                        <Section icon={BarChart3} tint="bg-sky-500/10 text-sky-600" title="Menu style" subtitle="How questions are shown on WhatsApp">
                            <div className="grid gap-2 sm:grid-cols-2">
                                {([
                                    { v: "poll", icon: BarChart3, title: "Poll — tap to choose", hint: "Typing the number also works" },
                                    { v: "numbered", icon: ListOrdered, title: "Numbered list", hint: "Customer replies 1, 2, 3… Works on every phone" },
                                ] as const).map(o => (
                                    <button key={o.v} type="button" onClick={() => set("menu_style", o.v)}
                                        className={`text-left rounded-lg border px-3 py-2 flex gap-2.5 ${config.menu_style === o.v ? "border-violet-400 bg-violet-50" : "border-border/60"}`}>
                                        <o.icon className="h-4 w-4 mt-0.5 text-muted-foreground" />
                                        <span>
                                            <span className="block text-xs font-semibold">{o.title}</span>
                                            <span className="block text-[11px] text-muted-foreground">{o.hint}</span>
                                        </span>
                                    </button>
                                ))}
                            </div>
                            <Field label="Menu title (poll question / list heading)">
                                <Input value={config.menu_title} maxLength={100} onChange={e => set("menu_title", e.target.value)} className="h-9 text-sm" />
                            </Field>
                        </Section>

                        <Section icon={MessageSquareText} tint="bg-emerald-500/10 text-emerald-600" title="After an answer">
                            <ToggleRow label="Show the chosen question above the answer" hint="Poll taps don't appear as text in the chat — this keeps the conversation readable"
                                checked={config.quote_question} onChange={v => set("quote_question", v)} />
                            <Field label="Title of the next menu">
                                <Input value={config.follow_up_message} maxLength={100} onChange={e => set("follow_up_message", e.target.value)} className="h-9 text-sm" />
                            </Field>
                        </Section>

                        <Section icon={MessageSquareText} tint="bg-amber-500/10 text-amber-600" title="When nothing matches" subtitle="Customer types something that isn't one of the options — this is sent, then the same menu again">
                            <Textarea value={config.no_match_message} onChange={e => set("no_match_message", e.target.value)} rows={2} className="text-sm rounded-lg" />
                        </Section>
                    </TabsContent>

                    {/* ── Options ───────────────────────────────── */}
                    <TabsContent value="options" className="mt-4 space-y-4">
                        <Section icon={Home} tint="bg-slate-500/10 text-slate-600" title="Main menu option" subtitle="Added to follow-up menus so customers can go back">
                            <ToggleRow label="Show main menu option" checked={config.main_menu_option.enabled} onChange={v => patch("main_menu_option", { enabled: v })} />
                            {config.main_menu_option.enabled && (
                                <Field label="Label">
                                    <Input value={config.main_menu_option.label} maxLength={100} onChange={e => patch("main_menu_option", { label: e.target.value })} className="h-9 text-sm" />
                                </Field>
                            )}
                        </Section>

                        <Section icon={UserRound} tint="bg-indigo-500/10 text-indigo-600" title="Talk to a human" subtitle="Ends the FAQ and pauses all automations for this contact so your team can reply">
                            <ToggleRow label="Show human option" checked={config.human_option.enabled} onChange={v => patch("human_option", { enabled: v })} />
                            {config.human_option.enabled && (
                                <div className="space-y-3">
                                    <Field label="Label">
                                        <Input value={config.human_option.label} maxLength={100} onChange={e => patch("human_option", { label: e.target.value })} className="h-9 text-sm" />
                                    </Field>
                                    <Field label="Message sent">
                                        <Textarea value={config.human_option.message} onChange={e => patch("human_option", { message: e.target.value })} rows={2} className="text-sm rounded-lg" />
                                    </Field>
                                    <Field label="Pause automations for this contact (hours)">
                                        <Input type="number" min={0} max={720} value={config.human_option.pause_hours}
                                            onChange={e => patch("human_option", { pause_hours: Number(e.target.value) })} className="h-9 text-sm w-32" />
                                    </Field>
                                </div>
                            )}
                        </Section>

                        <Section icon={CircleCheck} tint="bg-emerald-500/10 text-emerald-600" title="End conversation option">
                            <ToggleRow label="Show end option" checked={config.end_option.enabled} onChange={v => patch("end_option", { enabled: v })} />
                            {config.end_option.enabled && (
                                <div className="space-y-3">
                                    <Field label="Label">
                                        <Input value={config.end_option.label} maxLength={100} onChange={e => patch("end_option", { label: e.target.value })} className="h-9 text-sm" />
                                    </Field>
                                    <Field label="Closing message">
                                        <Textarea value={config.end_option.message} onChange={e => patch("end_option", { message: e.target.value })} rows={2} className="text-sm rounded-lg" />
                                    </Field>
                                </div>
                            )}
                        </Section>

                        <Section icon={Zap} tint="bg-violet-500/10 text-violet-600" title="When does the FAQ start?">
                            <div className="grid gap-2 sm:grid-cols-2">
                                {([
                                    { v: "any", title: "Any message", hint: "Every new chat gets the FAQ menu" },
                                    { v: "keywords", title: "Only on keywords", hint: "e.g. hi, menu, help — other messages go to Conditions/AI" },
                                ] as const).map(o => (
                                    <button key={o.v} type="button" onClick={() => set("trigger", o.v)}
                                        className={`text-left rounded-lg border px-3 py-2 ${config.trigger === o.v ? "border-violet-400 bg-violet-50" : "border-border/60"}`}>
                                        <span className="block text-xs font-semibold">{o.title}</span>
                                        <span className="block text-[11px] text-muted-foreground">{o.hint}</span>
                                    </button>
                                ))}
                            </div>
                            {config.trigger === "keywords" && (
                                <TagInput value={config.trigger_keywords} onChange={v => set("trigger_keywords", v)} placeholder="e.g. menu" />
                            )}
                        </Section>

                        <Section icon={Clock} tint="bg-teal-500/10 text-teal-600" title="Session & exclusions">
                            <Field label="Restart after inactivity (minutes)">
                                <div className="flex items-center gap-2">
                                    <Input type="number" min={1} max={1440} value={config.session_timeout_minutes}
                                        onChange={e => set("session_timeout_minutes", Number(e.target.value))} className="h-9 text-sm w-28" />
                                    <span className="text-xs text-muted-foreground">after this, the next message starts again with the welcome</span>
                                </div>
                            </Field>
                            <Field label="Excluded numbers (FAQ never replies)">
                                <TagInput value={config.excluded_numbers} onChange={v => set("excluded_numbers", v)} placeholder="e.g. +91 98765 43210" emptyText="No excluded numbers" />
                            </Field>
                        </Section>

                        <div className="rounded-xl border border-dashed border-border p-4 text-xs text-muted-foreground space-y-1">
                            <p className="font-medium text-foreground">Always applied by the worker</p>
                            <p>• Personal chats only (not groups) • STOP opts the customer out • While a customer is in the FAQ, Conditions and AI automations don&apos;t reply</p>
                        </div>
                    </TabsContent>
                </Tabs>

                <div className="space-y-4 lg:sticky lg:top-4">
                    <FaqChatPreview config={config} businessName={businessName} />
                    <UnansweredQuestions />
                    <RecentReplies replies={recentReplies} emptyText="No FAQ conversations yet. Once enabled, customer activity shows up here." />
                </div>
            </div>
        </div>
    )
}
