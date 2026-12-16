"use client"

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react"
import { toast } from "sonner"
import { AlertTriangle, ArrowLeft, ExternalLink, Loader2, Lock, Pencil, Plus, Search, Sparkles, Trash2, Zap } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
    AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { PasswordInput } from "@/components/password-input"
import { deleteAiConnection, getConnectionModels, saveAiChoice, saveAiConnection } from "@/app/ai-actions"
import { PROVIDERS, providerInfo, type ProviderInfo } from "@/lib/ai/catalog"
import { AI_FEATURES, ROLES, type Role } from "@/lib/ai/features"
import type { AiStatus, Choice, ConnectionSummary } from "@/lib/ai/config"

type Model = { id: string; name: string }
type ModelsState = Record<string, { models?: Model[]; error?: string; loading?: boolean }>

const COLORS: Record<string, string> = {
    anthropic: "#D97757", openai: "#10A37F", gemini: "#4285F4", openrouter: "#6467F2", groq: "#F55036",
    mistral: "#FA520F", deepseek: "#4D6BFE", xai: "#111111", ollama: "#444444", openai_compatible: "#64748B",
}

function ProviderMark({ type, size = 36 }: { type: string; size?: number }) {
    const label = providerInfo(type)?.label ?? type
    return (
        <span
            aria-hidden
            className="flex shrink-0 items-center justify-center rounded-lg font-semibold text-white"
            style={{ width: size, height: size, background: COLORS[type] ?? "#64748B", fontSize: Math.round(size * 0.42) }}
        >
            {label[0]}
        </span>
    )
}

function ProviderTile({ p, onClick }: { p: ProviderInfo; onClick: () => void }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className="flex items-center gap-3 rounded-lg border border-border p-3 text-left transition-colors hover:border-primary hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-primary"
        >
            <ProviderMark type={p.type} />
            <span className="min-w-0">
                <span className="block text-sm font-semibold text-foreground">{p.label}</span>
                <span className="block truncate text-xs text-muted-foreground">{p.blurb}</span>
            </span>
        </button>
    )
}

// ---------- Add / edit a connection (n8n's "Create credential") ----------

type DialogState = { open: boolean; editing: ConnectionSummary | null; preset: string | null }

function ConnectionDialog({ state, onOpenChange, onSaved }: { state: DialogState; onOpenChange: (v: boolean) => void; onSaved: (id: string) => void }) {
    const { open, editing, preset } = state
    const [type, setType] = useState<string | null>(null)
    const [query, setQuery] = useState("")
    const [name, setName] = useState("")
    const [fields, setFields] = useState<{ apiKey?: string; baseUrl?: string }>({})
    const [pending, start] = useTransition()

    const pick = useCallback((p: ProviderInfo) => {
        setType(p.type)
        setName(p.label)
        setFields(p.type === "ollama" ? { baseUrl: "http://localhost:11434" } : {})
    }, [])

    useEffect(() => {
        if (!open) return
        // eslint-disable-next-line react-hooks/set-state-in-effect -- resets the form each time the dialog opens
        setQuery("")
        if (editing) {
            setType(editing.type)
            setName(editing.name)
            setFields({ baseUrl: editing.baseUrl ?? "" })
        } else if (preset && providerInfo(preset)) {
            pick(providerInfo(preset)!)
        } else {
            setType(null)
            setName("")
            setFields({})
        }
    }, [open, editing, preset, pick])

    const info = type ? providerInfo(type) : null
    const shown = PROVIDERS.filter((p) => `${p.label} ${p.blurb}`.toLowerCase().includes(query.toLowerCase()))

    const save = () =>
        start(async () => {
            if (!info) return
            const r = await saveAiConnection({ id: editing?.id, type: info.type, name, fields })
            if (!r.ok) return void toast.error(r.error)
            toast.success(r.models ? `Connected. ${r.models} ${r.models === 1 ? "model" : "models"} available.` : "Connected.")
            onOpenChange(false)
            onSaved(r.id)
        })

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[90vh] grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-w-2xl">
                {!info ? (
                    <>
                        <DialogHeader className="pr-6 text-left">
                            <DialogTitle>Add an AI connection</DialogTitle>
                            <DialogDescription>Pick the provider whose models you want to use. You can add as many as you like.</DialogDescription>
                        </DialogHeader>
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search providers" className="pl-9" aria-label="Search providers" />
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {shown.map((p) => <ProviderTile key={p.type} p={p} onClick={() => pick(p)} />)}
                            {shown.length === 0 && <p className="text-sm text-muted-foreground">No provider matches. Pick “Other (OpenAI-compatible)” for any server with the OpenAI API.</p>}
                        </div>
                    </>
                ) : (
                    <>
                        <DialogHeader className="pr-6 text-left">
                            <div className="flex items-center gap-3">
                                <ProviderMark type={info.type} />
                                <div className="min-w-0 text-left">
                                    <DialogTitle>{editing ? `Edit ${editing.name}` : `Connect ${info.label}`}</DialogTitle>
                                    <DialogDescription>{info.blurb}</DialogDescription>
                                </div>
                            </div>
                        </DialogHeader>

                        <div className="space-y-4">
                            <div className="space-y-2">
                                <Label htmlFor="conn_name">Name</Label>
                                <Input id="conn_name" value={name} onChange={(e) => setName(e.target.value)} placeholder={info.label} />
                                <p className="text-xs text-muted-foreground">Only for you, to tell connections apart, e.g. “OpenAI work account”.</p>
                            </div>
                            {info.fields.map((f) => (
                                <div key={f.key} className="space-y-2">
                                    <Label htmlFor={`conn_${f.key}`}>
                                        {f.label}
                                        {!f.required && <span className="font-normal text-muted-foreground"> (optional)</span>}
                                    </Label>
                                    {f.secret ? (
                                        <PasswordInput
                                            id={`conn_${f.key}`}
                                            what={f.label}
                                            value={fields[f.key] ?? ""}
                                            onChange={(v) => setFields((x) => ({ ...x, [f.key]: v }))}
                                            placeholder={editing ? `Saved (${editing.hint ?? "hidden"}). Leave empty to keep it` : f.placeholder}
                                            autoComplete="off"
                                        />
                                    ) : (
                                        <Input
                                            id={`conn_${f.key}`}
                                            value={fields[f.key] ?? ""}
                                            onChange={(e) => setFields((x) => ({ ...x, [f.key]: e.target.value }))}
                                            placeholder={f.placeholder}
                                            spellCheck={false}
                                        />
                                    )}
                                    {f.help && <p className="text-xs text-muted-foreground">{f.help}</p>}
                                </div>
                            ))}
                            {info.keyUrl && (
                                <a href={info.keyUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-primary hover:underline">
                                    Get a key from {info.label} <ExternalLink className="h-3.5 w-3.5" />
                                </a>
                            )}
                            <div className="flex items-start gap-2 rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
                                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                <span>Checked with {info.label} before saving, then stored encrypted in this app&apos;s database. The key is never shown again or sent to the browser.</span>
                            </div>
                        </div>

                        <div className="flex flex-wrap justify-between gap-2 pt-2">
                            {!editing ? (
                                <Button variant="ghost" onClick={() => setType(null)} disabled={pending}><ArrowLeft className="mr-2 h-4 w-4" />All providers</Button>
                            ) : <span />}
                            <Button onClick={save} disabled={pending}>
                                {pending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                {editing ? "Test and save" : "Test and connect"}
                            </Button>
                        </div>
                    </>
                )}
            </DialogContent>
        </Dialog>
    )
}

// ---------- Connection + model picker (n8n's credential dropdown + model list) ----------

const OTHER = "__other__"
const DEFAULT = "__default__"

function ModelPicker({
    slot, choice, connections, models, loadModels, fallbackLabel, compact,
}: {
    slot: string
    choice: Choice | undefined
    connections: ConnectionSummary[]
    models: ModelsState
    loadModels: (id: string) => void
    /** features only: label of the "use the default model" option */
    fallbackLabel?: string
    compact?: boolean
}) {
    const initialConn = choice?.credentialId ?? (fallbackLabel ? DEFAULT : "")
    const [conn, setConn] = useState<string>(initialConn)
    const [model, setModel] = useState<string>(choice?.model ?? "")
    const [typing, setTyping] = useState(false)
    const [pending, start] = useTransition()

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- follows the saved choice when the parent reloads it
        setConn(initialConn)
        setModel(choice?.model ?? "")
    }, [initialConn, choice?.model])

    useEffect(() => {
        if (conn && conn !== DEFAULT) loadModels(conn)
    }, [conn, loadModels])

    const save = (c: string | null, m: string | null) =>
        start(async () => {
            const r = await saveAiChoice(slot, c, m)
            if (!r.ok) return void toast.error(r.error)
            toast.success("Saved")
        })

    const onConn = (v: string) => {
        setConn(v)
        setTyping(false)
        if (v === DEFAULT) {
            setModel("")
            save(null, null)
        } else if (models[v]?.models?.some((m) => m.id === model)) {
            save(v, model)
        } else {
            setModel("")
        }
    }
    const onModel = (v: string) => {
        if (v === OTHER) return setTyping(true)
        setModel(v)
        save(conn, v)
    }

    const list = conn && conn !== DEFAULT ? models[conn] : undefined
    const options = list?.models ?? []
    const withCurrent = model && !options.some((m) => m.id === model) ? [{ id: model, name: model }, ...options] : options
    const freeText = typing || (!!list && !list.loading && !list.error && options.length === 0)

    return (
        <div className={compact ? "grid gap-2 sm:grid-cols-2" : "space-y-3"}>
            <div className="space-y-1.5">
                {!compact && <Label htmlFor={`${slot}_conn`} className="text-xs text-muted-foreground">Connection</Label>}
                <Select value={conn} onValueChange={onConn} disabled={pending || connections.length === 0}>
                    <SelectTrigger id={`${slot}_conn`} className="w-full" aria-label="Connection">
                        <SelectValue placeholder={connections.length ? "Pick a connection" : "Add a connection first"} />
                    </SelectTrigger>
                    <SelectContent>
                        {fallbackLabel && (
                            <>
                                <SelectItem value={DEFAULT}>{fallbackLabel}</SelectItem>
                                {connections.length > 0 && <SelectSeparator />}
                            </>
                        )}
                        {connections.map((c) => (
                            <SelectItem key={c.id} value={c.id} disabled={c.unreadable}>
                                <span className="flex items-center gap-2"><ProviderMark type={c.type} size={18} />{c.name}</span>
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>
            {conn && conn !== DEFAULT && (
                <div className="space-y-1.5">
                    {!compact && <Label htmlFor={`${slot}_model`} className="text-xs text-muted-foreground">Model</Label>}
                    {freeText ? (
                        <form
                            className="flex gap-2"
                            onSubmit={(e) => {
                                e.preventDefault()
                                if (model.trim()) save(conn, model.trim())
                            }}
                        >
                            <Input id={`${slot}_model`} value={model} onChange={(e) => setModel(e.target.value)} placeholder="Model name, e.g. llama3.2" spellCheck={false} aria-label="Model name" />
                            <Button type="submit" variant="outline" disabled={pending || !model.trim()}>Save</Button>
                        </form>
                    ) : (
                        <Select value={model} onValueChange={onModel} disabled={pending || !list || !!list.loading}>
                            <SelectTrigger id={`${slot}_model`} className="w-full" aria-label="Model">
                                {list?.loading ? (
                                    <span className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin" />Loading models</span>
                                ) : (
                                    <SelectValue placeholder="Pick a model" />
                                )}
                            </SelectTrigger>
                            <SelectContent className="max-h-80">
                                {withCurrent.map((m) => (
                                    <SelectItem key={m.id} value={m.id}>
                                        {m.name}
                                        {m.name !== m.id && <span className="ml-2 text-xs text-muted-foreground">{m.id}</span>}
                                    </SelectItem>
                                ))}
                                {withCurrent.length > 0 && <SelectSeparator />}
                                <SelectItem value={OTHER}>Type a model name…</SelectItem>
                            </SelectContent>
                        </Select>
                    )}
                    {list?.error && <p className="text-xs text-destructive">{list.error}</p>}
                    {!model && !list?.loading && !list?.error && <p className="text-xs text-amber-700">Pick a model to finish.</p>}
                </div>
            )}
        </div>
    )
}

// ---------- The page ----------

export function AiSettingsForm({ status }: { status: AiStatus }) {
    const [dialog, setDialog] = useState<DialogState>({ open: false, editing: null, preset: null })
    const [removing, setRemoving] = useState<ConnectionSummary | null>(null)
    const [models, setModels] = useState<ModelsState>({})
    const [, start] = useTransition()

    // connections whose model list is loaded or loading; a failed load is dropped so it can be retried
    const requested = useRef(new Set<string>())
    const loadModels = useCallback((id: string, force = false) => {
        if (!force && requested.current.has(id)) return
        requested.current.add(id)
        setModels((m) => ({ ...m, [id]: { loading: true } }))
        getConnectionModels(id).then((r) => {
            if (!r.ok) requested.current.delete(id)
            setModels((x) => ({ ...x, [id]: r.ok ? { models: r.models } : { error: r.error } }))
        })
    }, [])

    const usedBy = useMemo(() => {
        const out: Record<string, string[]> = {}
        for (const [slot, c] of Object.entries(status.choices)) {
            if (!c.credentialId) continue
            const label = ROLES.find((r) => r.key === slot)?.title ?? AI_FEATURES.find((f) => f.key === slot)?.label ?? slot
            ;(out[c.credentialId] ??= []).push(label)
        }
        return out
    }, [status.choices])

    const remove = () =>
        start(async () => {
            if (!removing) return
            const r = await deleteAiConnection(removing.id)
            setRemoving(null)
            if (!r.ok) return void toast.error(r.error)
            toast.success("Connection deleted")
        })

    const roleText = (role: Role) => {
        const c = status.choices[role]
        const name = role === "main" ? "Main" : "Fast"
        return c?.model && c.credentialId ? `Default: ${name} (${c.model})` : `Default: ${name} model (not set)`
    }

    const open = (o: Partial<DialogState>) => setDialog({ open: true, editing: null, preset: null, ...o })
    const empty = status.connections.length === 0

    return (
        <div className="space-y-5">
            {/* Connections */}
            <section className="rounded-xl border border-border bg-card">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
                    <div>
                        <h2 className="text-base font-semibold text-foreground">Connections</h2>
                        <p className="text-sm text-muted-foreground">Your accounts with AI providers. Add as many as you like and use different ones for different jobs.</p>
                    </div>
                    {!empty && <Button onClick={() => open({})}><Plus className="mr-2 h-4 w-4" />Add connection</Button>}
                </div>

                {empty ? (
                    <div className="px-5 py-5">
                        <p className="mb-3 text-sm text-muted-foreground">No connection yet, so AI replies, summaries and the other AI features are off. Pick a provider to start:</p>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                            {PROVIDERS.map((p) => <ProviderTile key={p.type} p={p} onClick={() => open({ preset: p.type })} />)}
                        </div>
                    </div>
                ) : (
                    <ul className="divide-y divide-border">
                        {status.connections.map((c) => (
                            <li key={c.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                                <ProviderMark type={c.type} />
                                <div className="min-w-0 flex-1 basis-48">
                                    <p className="truncate text-sm font-semibold text-foreground">{c.name}</p>
                                    <p className="text-xs text-muted-foreground">
                                        {providerInfo(c.type)?.label}
                                        {c.hint && <> · <span className="font-mono">{c.hint}</span></>}
                                        {usedBy[c.id] ? <> · used by {usedBy[c.id].join(", ")}</> : <> · not used yet</>}
                                    </p>
                                    {c.unreadable && (
                                        <p className="mt-1 flex items-center gap-1 text-xs text-amber-700">
                                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />The app secret changed since this was saved. Edit it and enter the key again.
                                        </p>
                                    )}
                                </div>
                                <div className="ml-auto flex gap-1">
                                    <Button variant="ghost" size="sm" onClick={() => open({ editing: c })}><Pencil className="mr-1.5 h-3.5 w-3.5" />Edit</Button>
                                    <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => setRemoving(c)}>
                                        <Trash2 className="mr-1.5 h-3.5 w-3.5" />Delete
                                    </Button>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            {/* Default models */}
            <section className="rounded-xl border border-border bg-card">
                <div className="border-b border-border px-5 py-4">
                    <h2 className="text-base font-semibold text-foreground">Default models</h2>
                    <p className="text-sm text-muted-foreground">Every AI feature uses one of these two unless you choose otherwise below.</p>
                </div>
                <div className="grid gap-4 px-5 py-4 md:grid-cols-2">
                    {ROLES.map((r) => {
                        const Icon = r.key === "main" ? Sparkles : Zap
                        return (
                            <div key={r.key} className="space-y-3 rounded-lg border border-border p-4">
                                <div>
                                    <p className="flex items-center gap-2 text-sm font-semibold text-foreground"><Icon className="h-4 w-4 text-primary" />{r.title}</p>
                                    <p className="mt-1 text-xs text-muted-foreground">{r.uses}</p>
                                </div>
                                <ModelPicker slot={r.key} choice={status.choices[r.key]} connections={status.connections} models={models} loadModels={loadModels} />
                            </div>
                        )
                    })}
                </div>
            </section>

            {/* Per feature */}
            <section className="rounded-xl border border-border bg-card">
                <div className="border-b border-border px-5 py-4">
                    <h2 className="text-base font-semibold text-foreground">Model for each feature</h2>
                    <p className="text-sm text-muted-foreground">Optional. Point one feature at another connection or model, for example a local Ollama model for tags.</p>
                </div>
                <ul className="divide-y divide-border">
                    {AI_FEATURES.map((f) => (
                        <li key={f.key} className="grid items-start gap-2 px-5 py-3 md:grid-cols-[170px_minmax(0,1fr)] md:gap-4">
                            <p className="pt-2 text-sm font-medium text-foreground">{f.label}</p>
                            <ModelPicker
                                slot={f.key}
                                choice={status.choices[f.key]}
                                connections={status.connections}
                                models={models}
                                loadModels={loadModels}
                                fallbackLabel={roleText(f.role)}
                                compact
                            />
                        </li>
                    ))}
                </ul>
            </section>

            <ConnectionDialog state={dialog} onOpenChange={(o) => setDialog((d) => ({ ...d, open: o }))} onSaved={(id) => loadModels(id, true)} />

            <AlertDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete {removing?.name}?</AlertDialogTitle>
                        <AlertDialogDescription>
                            {removing && usedBy[removing.id]
                                ? `It is used by ${usedBy[removing.id].join(", ")}. Default models that used it stop until you pick another connection; features set on their own go back to their default.`
                                : "Its saved key is erased."}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={remove}>Delete</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    )
}
