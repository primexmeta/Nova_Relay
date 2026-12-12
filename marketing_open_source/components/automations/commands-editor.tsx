"use client"

import { useEffect, useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Command as CommandIcon, Inbox, Settings2, Plus, Trash2, ChevronDown, ChevronRight, Copy, RefreshCw, Download, Loader2, Lock, ShoppingCart } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { getSubmissions, saveCommands } from "@/app/wa-automation-actions"
import {
    ACTION_LABEL, MAX_COMMANDS, RESERVED, newCommand, sampleOrderCommand, slug,
    type Command, type CommandAction, type CommandsConfig, type Submission,
} from "@/lib/automations/commands"
import type { WorkerStatus } from "@/lib/automations/prompt-based"
import type { AutomationChannel } from "@/lib/automations/catalog"
import { EditorTopBar } from "./editor-top-bar"
import { Field, Section, ToggleRow } from "./editor-ui"
import { TagInput } from "./tag-input"
import { CommandFlowBuilder } from "./command-flow-builder"
import { CommandChatPreview } from "./command-chat-preview"

type Props = { initialConfig: CommandsConfig; initialEnabled: boolean; initialChannel: AutomationChannel; status: WorkerStatus }

export function CommandsEditor({ initialConfig, initialEnabled, initialChannel, status }: Props) {
    const [config, setConfig] = useState(initialConfig)
    const [enabled, setEnabled] = useState(initialEnabled)
    const [channel, setChannel] = useState<AutomationChannel>(initialChannel)
    const [saved, setSaved] = useState(() => JSON.stringify({ c: initialConfig, e: initialEnabled, ch: initialChannel }))
    const [isPending, startTransition] = useTransition()
    const [openId, setOpenId] = useState<string | null>(initialConfig.commands[0]?.id ?? null)
    const router = useRouter()

    const dirty = useMemo(() => JSON.stringify({ c: config, e: enabled, ch: channel }) !== saved, [config, enabled, channel, saved])
    const set = <K extends keyof CommandsConfig>(k: K, v: CommandsConfig[K]) => setConfig(c => ({ ...c, [k]: v }))
    const updateCmd = (id: string, patch: Partial<Command>) =>
        setConfig(c => ({ ...c, commands: c.commands.map(x => (x.id === id ? { ...x, ...patch } : x)) }))

    function save(nextEnabled = enabled, nextChannel = channel) {
        startTransition(async () => {
            const res = await saveCommands(config, nextEnabled, nextChannel)
            if (res.error) { toast.error(res.error); return }
            setEnabled(nextEnabled)
            setChannel(nextChannel)
            setSaved(JSON.stringify({ c: config, e: nextEnabled, ch: nextChannel }))
            toast.success(nextEnabled !== enabled || nextChannel !== channel ? `Commands ${nextEnabled ? `enabled on ${nextChannel === "meta" ? "Meta API" : "WhatsApp Web"}` : "disabled"} and saved` : res.success!)
            router.refresh()
        })
    }

    function add(cmd: Command) {
        setConfig(c => ({ ...c, commands: [...c.commands, cmd] }))
        setOpenId(cmd.id)
    }

    const full = config.commands.length >= MAX_COMMANDS
    const hasOrder = config.commands.some(c => slug(c.name) === "order")

    return (
        <div className="w-full space-y-4">
            <EditorTopBar
                automationKey="command_based"
                title="Command based automation"
                subtitle="Customers send /order, /info … and the automation you set for that command runs"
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
                    Meta API: commands work in 1:1 chats only (no groups). Media replies are sent by link, and “notify a number” alerts only reach an admin who has messaged the business number in the last 24 hours.
                </p>
            )}

            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px] items-start">
                <Tabs defaultValue="commands" className="min-w-0">
                    <TabsList className="grid w-full grid-cols-3">
                        <TabsTrigger value="commands" className="text-xs gap-1"><CommandIcon className="h-3.5 w-3.5" />Commands</TabsTrigger>
                        <TabsTrigger value="submissions" className="text-xs gap-1"><Inbox className="h-3.5 w-3.5" />Submissions</TabsTrigger>
                        <TabsTrigger value="settings" className="text-xs gap-1"><Settings2 className="h-3.5 w-3.5" />Settings</TabsTrigger>
                    </TabsList>

                    <TabsContent value="commands" className="mt-4 space-y-3">
                        {config.commands.length === 0 && (
                            <div className="bg-card rounded-xl border border-dashed border-border p-8 text-center space-y-2">
                                <CommandIcon className="h-8 w-8 mx-auto text-muted-foreground" />
                                <p className="text-sm font-medium">No commands yet</p>
                                <p className="text-xs text-muted-foreground">Start with a ready-made /order flow, or create your own.</p>
                            </div>
                        )}

                        {config.commands.map(cmd => (
                            <CommandCard
                                key={cmd.id}
                                cmd={cmd}
                                prefix={config.prefix}
                                open={openId === cmd.id}
                                onToggleOpen={() => setOpenId(o => (o === cmd.id ? null : cmd.id))}
                                onChange={patch => updateCmd(cmd.id, patch)}
                                onDuplicate={() => add({ ...structuredClone(cmd), id: newCommand().id, name: `${cmd.name}2` })}
                                onRemove={() => {
                                    if (!confirm(`Delete ${config.prefix}${cmd.name || "this command"}?`)) return
                                    setConfig(c => ({ ...c, commands: c.commands.filter(x => x.id !== cmd.id) }))
                                }}
                            />
                        ))}

                        <div className="grid gap-2 sm:grid-cols-2">
                            <button type="button" onClick={() => add(newCommand())} disabled={full}
                                className="inline-flex items-center justify-center gap-1.5 text-sm font-medium rounded-xl border border-dashed border-border py-3 bg-card text-muted-foreground hover:text-violet-700 hover:border-violet-300 disabled:opacity-50">
                                <Plus className="h-4 w-4" />New command
                            </button>
                            <button type="button" onClick={() => add(sampleOrderCommand())} disabled={full || hasOrder}
                                className="inline-flex items-center justify-center gap-1.5 text-sm font-medium rounded-xl border border-dashed border-border py-3 bg-card text-muted-foreground hover:text-violet-700 hover:border-violet-300 disabled:opacity-50">
                                <ShoppingCart className="h-4 w-4" />Add sample {config.prefix}order flow
                            </button>
                        </div>
                    </TabsContent>

                    <TabsContent value="submissions" className="mt-4">
                        <SubmissionsPanel prefix={config.prefix} />
                    </TabsContent>

                    <TabsContent value="settings" className="mt-4 space-y-4">
                        <Section icon={Settings2} tint="bg-slate-500/10 text-slate-700" title="Commands">
                            <div className="grid gap-3 sm:grid-cols-3">
                                <Field label="Prefix">
                                    <Input value={config.prefix} maxLength={3} onChange={e => set("prefix", e.target.value)} className="h-9 text-sm font-mono w-20" />
                                </Field>
                                <Field label="Cancel command">
                                    <div className="flex items-center gap-1">
                                        <span className="text-sm font-mono text-muted-foreground">{config.prefix}</span>
                                        <Input value={config.cancel_word} onChange={e => set("cancel_word", slug(e.target.value))} className="h-9 text-sm font-mono" />
                                    </div>
                                </Field>
                                <Field label="Flow timeout (minutes)">
                                    <Input type="number" min={1} max={1440} value={config.timeout_minutes} onChange={e => set("timeout_minutes", Number(e.target.value))} className="h-9 text-sm" />
                                </Field>
                            </div>
                            <Field label="Wrong answers allowed before a flow stops">
                                <Input type="number" min={1} max={10} value={config.max_retries} onChange={e => set("max_retries", Number(e.target.value))} className="h-9 text-sm w-24" />
                            </Field>
                        </Section>

                        <Section icon={CommandIcon} tint="bg-violet-500/10 text-violet-600" title={`${config.prefix}help`} subtitle="Lists every command the customer can use, automatically">
                            <ToggleRow label={`Enable ${config.prefix}help`} checked={config.help.enabled} onChange={v => set("help", { ...config.help, enabled: v })} />
                            {config.help.enabled && (
                                <Input value={config.help.title} onChange={e => set("help", { ...config.help, title: e.target.value })} className="h-9 text-sm" />
                            )}
                        </Section>

                        <Section icon={CommandIcon} tint="bg-amber-500/10 text-amber-600" title="Unknown command" subtitle={`When someone sends ${config.prefix}something that doesn't exist`}>
                            <ToggleRow label="Reply to unknown commands" checked={config.unknown_reply.enabled} onChange={v => set("unknown_reply", { ...config.unknown_reply, enabled: v })} />
                            {config.unknown_reply.enabled && (
                                <Input value={config.unknown_reply.text} onChange={e => set("unknown_reply", { ...config.unknown_reply, text: e.target.value })} className="h-9 text-sm" />
                            )}
                        </Section>

                        <Section icon={Lock} tint="bg-rose-500/10 text-rose-600" title="Admin numbers" subtitle="Only these numbers can use commands marked “admins only”">
                            <TagInput value={config.admin_numbers} onChange={v => set("admin_numbers", v)} placeholder="+91 98765 43210" emptyText="No admin numbers" />
                        </Section>

                        <div className="rounded-xl border border-dashed border-border p-4 text-xs text-muted-foreground space-y-1">
                            <p className="font-medium text-foreground">Priority</p>
                            <p>Commands come first: a command (or a running command flow) always wins over FAQ, Conditions and AI. In groups, Hate-speech moderation runs before commands.</p>
                        </div>
                    </TabsContent>
                </Tabs>

                <div className="lg:sticky lg:top-4">
                    <CommandChatPreview config={config} />
                </div>
            </div>
        </div>
    )
}

function CommandCard({ cmd, prefix, open, onToggleOpen, onChange, onDuplicate, onRemove }: {
    cmd: Command
    prefix: string
    open: boolean
    onToggleOpen: () => void
    onChange: (patch: Partial<Command>) => void
    onDuplicate: () => void
    onRemove: () => void
}) {
    const reserved = RESERVED.includes(slug(cmd.name))
    return (
        <div className={`bg-card rounded-xl border ${open ? "border-violet-300" : "border-border/60"}`}>
            <div className="flex items-center gap-2 p-3">
                <button type="button" onClick={onToggleOpen} className="p-1 text-muted-foreground" aria-label={open ? "Collapse" : "Expand"}>
                    {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                </button>
                <button type="button" onClick={onToggleOpen} className="flex-1 min-w-0 text-left">
                    <p className="text-sm font-semibold font-mono truncate">{prefix}{cmd.name || "new-command"}</p>
                    <p className="text-[11px] text-muted-foreground truncate">
                        {ACTION_LABEL[cmd.action]}{cmd.action === "flow" ? ` · ${cmd.steps.length} step(s)` : ""} · {cmd.where === "dm" ? "Personal chats" : cmd.where === "group" ? "Groups" : "Chats & groups"}
                        {cmd.admins_only ? " · 🔒 admins" : ""}{cmd.description ? ` · ${cmd.description}` : ""}
                    </p>
                </button>
                <Switch checked={cmd.enabled} onCheckedChange={v => onChange({ enabled: v })} aria-label="Enable this command" />
            </div>

            {open && (
                <div className="border-t border-border/60 p-4 space-y-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label="Command">
                            <div className="flex items-center gap-1">
                                <span className="text-sm font-mono text-muted-foreground">{prefix}</span>
                                <Input value={cmd.name} onChange={e => onChange({ name: slug(e.target.value) })} placeholder="order" className="h-9 text-sm font-mono" />
                            </div>
                            {reserved && <p className="text-[11px] text-rose-600">{prefix}{cmd.name} is built in — pick another name.</p>}
                        </Field>
                        <Field label="Description (shown in /help)">
                            <Input value={cmd.description} onChange={e => onChange({ description: e.target.value })} placeholder="Place an order" className="h-9 text-sm" />
                        </Field>
                    </div>
                    <Field label={`Other ways to trigger it — e.g. ${prefix}o, or a word like "order" (must be the whole message)`}>
                        <TagInput value={cmd.aliases} onChange={v => onChange({ aliases: v })} placeholder={`${prefix}o`} />
                    </Field>

                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label="Works in">
                            <div className="flex flex-wrap gap-1.5">
                                {([["dm", "Personal chats"], ["group", "Groups"], ["both", "Both"]] as const).map(([v, label]) => (
                                    <button key={v} type="button" onClick={() => onChange({ where: v })}
                                        className={`text-xs px-3 py-1.5 rounded-md border ${cmd.where === v ? "bg-violet-600 text-white border-violet-600" : "border-border/60 text-muted-foreground"}`}>{label}</button>
                                ))}
                            </div>
                        </Field>
                        <ToggleRow label="Admins only" hint="Only numbers in Settings → Admin numbers" checked={cmd.admins_only} onChange={v => onChange({ admins_only: v })} />
                    </div>

                    <Field label="What happens">
                        <div className="grid gap-2 sm:grid-cols-4">
                            {(Object.keys(ACTION_LABEL) as CommandAction[]).map(a => (
                                <button key={a} type="button" onClick={() => onChange({ action: a })}
                                    className={`text-left rounded-lg border px-3 py-2 ${cmd.action === a ? "border-violet-400 bg-violet-50" : "border-border/60"}`}>
                                    <span className="block text-xs font-semibold">{ACTION_LABEL[a]}</span>
                                    <span className="block text-[10px] text-muted-foreground">
                                        {a === "reply" ? "Send a message / image" : a === "flow" ? "Ask questions step by step" : a === "faq" ? "Show the FAQ menu" : "Prompt-based AI answers"}
                                    </span>
                                </button>
                            ))}
                        </div>
                    </Field>

                    {cmd.action === "reply" && (
                        <div className="space-y-2">
                            <Textarea value={cmd.reply_text} onChange={e => onChange({ reply_text: e.target.value })} rows={4}
                                placeholder={"e.g. 📍 We're at MI Road, Jaipur. Open 9am–9pm.\nVariables: {{name}} {{args}}"} className="text-sm rounded-lg" />
                            <Input value={cmd.media_url} onChange={e => onChange({ media_url: e.target.value })}
                                placeholder="Image / PDF link (optional) — sent with the text as caption" className="h-9 text-sm" />
                        </div>
                    )}
                    {cmd.action === "flow" && <CommandFlowBuilder steps={cmd.steps} onChange={steps => onChange({ steps })} />}
                    {cmd.action === "faq" && (
                        <p className="text-xs text-muted-foreground rounded-lg bg-muted/50 p-3">Opens the FAQ main menu for this customer. The FAQ card must be on.</p>
                    )}
                    {cmd.action === "ai" && (
                        <p className="text-xs text-muted-foreground rounded-lg bg-muted/50 p-3">
                            The text after the command is answered by the Prompt based AI — e.g. <span className="font-mono">{prefix}{cmd.name || "ask"} what are your timings?</span> Personal chats only; the Prompt based card must be on.
                        </p>
                    )}

                    <div className="flex gap-1">
                        <button type="button" onClick={onDuplicate} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground px-2 py-1 rounded-md hover:bg-muted"><Copy className="h-3.5 w-3.5" />Duplicate</button>
                        <button type="button" onClick={onRemove} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-rose-600 px-2 py-1 rounded-md hover:bg-muted"><Trash2 className="h-3.5 w-3.5" />Delete</button>
                    </div>
                </div>
            )}
        </div>
    )
}

const csvCell = (v: string) => `"${String(v ?? "").replace(/"/g, '""')}"`

function SubmissionsPanel({ prefix }: { prefix: string }) {
    const [rows, setRows] = useState<Submission[] | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [filter, setFilter] = useState("all")
    const [isPending, startTransition] = useTransition()

    const load = () => startTransition(async () => {
        const res = await getSubmissions()
        if ("error" in res) { setError(res.error); return }
        setError(null)
        setRows(res.submissions)
    })
    useEffect(load, [])

    const sources = Array.from(new Set((rows ?? []).map(r => r.source)))
    const shown = (rows ?? []).filter(r => filter === "all" || r.source === filter)
    const keys = Array.from(new Set(shown.flatMap(r => Object.keys(r.data ?? {})))).filter(k => !["name", "phone", "prefix", "ref", "order_id"].includes(k))

    function exportCsv() {
        const header = ["ref", "command", "name", "phone", ...keys, "created_at"]
        const lines = shown.map(r => [r.ref, r.source, r.contact_name ?? "", r.contact_id.split("@")[0], ...keys.map(k => r.data?.[k] ?? ""), r.created_at].map(csvCell).join(","))
        const blob = new Blob([[header.map(csvCell).join(","), ...lines].join("\n")], { type: "text/csv" })
        const a = document.createElement("a")
        a.href = URL.createObjectURL(blob)
        a.download = `submissions-${filter}-${new Date().toISOString().slice(0, 10)}.csv`
        a.click()
        URL.revokeObjectURL(a.href)
    }

    return (
        <div className="bg-card rounded-xl border border-border/60 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <p className="text-sm font-semibold">Submissions</p>
                    <p className="text-[11px] text-muted-foreground">Answers saved by “Save / notify” steps in your flows</p>
                </div>
                <div className="flex items-center gap-1.5">
                    <select value={filter} onChange={e => setFilter(e.target.value)} className="h-8 text-xs border rounded-md px-2 bg-background">
                        <option value="all">All commands</option>
                        {sources.map(s => <option key={s} value={s}>{prefix}{s}</option>)}
                    </select>
                    <button type="button" onClick={load} disabled={isPending} className="p-1.5 text-muted-foreground hover:text-foreground" title="Refresh">
                        {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                    </button>
                    <button type="button" onClick={exportCsv} disabled={!shown.length} className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-md border border-border hover:bg-muted disabled:opacity-50">
                        <Download className="h-3.5 w-3.5" />CSV
                    </button>
                </div>
            </div>
            {error && <p className="text-xs text-rose-600">{error}</p>}
            {rows && shown.length === 0 && <p className="text-xs text-muted-foreground py-6 text-center">No submissions yet.</p>}
            {shown.length > 0 && (
                <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                        <thead>
                            <tr className="text-left text-muted-foreground border-b">
                                <th className="py-2 pr-3 font-medium">#</th>
                                <th className="py-2 pr-3 font-medium">Command</th>
                                <th className="py-2 pr-3 font-medium">Customer</th>
                                {keys.map(k => <th key={k} className="py-2 pr-3 font-medium">{k}</th>)}
                                <th className="py-2 font-medium">When</th>
                            </tr>
                        </thead>
                        <tbody>
                            {shown.map(r => (
                                <tr key={r.id} className="border-b last:border-0 align-top">
                                    <td className="py-2 pr-3 font-mono">{r.ref}</td>
                                    <td className="py-2 pr-3 font-mono">{prefix}{r.source}</td>
                                    <td className="py-2 pr-3">{r.contact_name || ""}<span className="block text-muted-foreground">+{r.contact_id.split("@")[0]}</span></td>
                                    {keys.map(k => <td key={k} className="py-2 pr-3 max-w-[200px] break-words">{r.data?.[k] ?? ""}</td>)}
                                    <td className="py-2 whitespace-nowrap text-muted-foreground">{new Date(r.created_at).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    )
}
