"use client"

import { useEffect, useState, useTransition } from "react"
import { toast } from "sonner"
import { AlertTriangle, CheckCircle2, KeyRound, Loader2, Lock, Save, Sparkles, Trash2, Zap } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
    AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { PasswordInput } from "@/components/password-input"
import { deleteAiKey, getAiModels, saveAiKey, saveAiModelChoice } from "@/app/ai-actions"
import type { AiStatus } from "@/lib/ai/config"

type Model = { id: string; name: string }

const SLOTS = [
    {
        key: "main" as const,
        title: "Main model",
        icon: Sparkles,
        uses: "AI replies to customers and group moderation",
        tip: "Quality matters most here.",
    },
    {
        key: "fast" as const,
        title: "Fast model",
        icon: Zap,
        uses: "Chat summaries, lead and booking capture, support tickets, tags, translation and the AI flow builder",
        tip: "Runs on many messages, so a cheaper model keeps costs down.",
    },
]

export function AiSettingsForm({ status }: { status: AiStatus }) {
    const [pending, start] = useTransition()
    const [key, setKey] = useState("")
    const [models, setModels] = useState<Model[] | null>(null)
    const [modelsError, setModelsError] = useState<string | null>(null)
    const [main, setMain] = useState(status.mainModel)
    const [fast, setFast] = useState(status.fastModel)

    const loadModels = () => {
        setModelsError(null)
        getAiModels().then((r) => (r.ok ? setModels(r.models) : setModelsError(r.error)))
    }
    useEffect(() => {
        if (status.configured) loadModels()
        else setModels(null)
    }, [status.configured, status.credential?.hint])

    const save = () =>
        start(async () => {
            const r = await saveAiKey(key)
            if (!r.ok) return void toast.error(r.error)
            setKey("")
            toast.success(`Key saved (${r.hint})`)
        })

    const remove = () =>
        start(async () => {
            const r = await deleteAiKey()
            if (!r.ok) return void toast.error(r.error)
            toast.success("Key removed. AI features are off until you add a new one.")
        })

    const saveModels = () =>
        start(async () => {
            const r = await saveAiModelChoice(main, fast)
            if (!r.ok) return void toast.error(r.error)
            toast.success("Models saved")
        })

    // A saved model that the key no longer lists still shows, so the choice is never silently replaced.
    const options = (current: string): Model[] =>
        !models ? [{ id: current, name: current }] : models.some((m) => m.id === current) ? models : [{ id: current, name: current }, ...models]
    const modelsChanged = main !== status.mainModel || fast !== status.fastModel

    return (
        <div className="space-y-5">
            {/* Key */}
            <section className="rounded-xl border border-border bg-card">
                <div className="flex items-start gap-3 border-b border-border px-5 py-4">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                        <KeyRound className="h-4.5 w-4.5 text-primary" />
                    </div>
                    <div className="min-w-0">
                        <h2 className="text-base font-semibold text-foreground">Anthropic API key</h2>
                        <p className="text-sm text-muted-foreground">Claude writes the AI replies and powers the other AI features.</p>
                    </div>
                </div>

                <div className="space-y-4 px-5 py-4">
                    {status.configured && status.credential ? (
                        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2.5 text-sm">
                            <CheckCircle2 className="h-4 w-4 text-primary" />
                            <span className="font-medium text-foreground">Connected</span>
                            <span className="text-muted-foreground">· {status.credential.name} · key ending <span className="font-mono">{status.credential.hint}</span></span>
                        </div>
                    ) : status.unreadable ? (
                        <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                            <span>A key is saved but can no longer be read: the app secret changed since it was saved. Enter the key again.</span>
                        </div>
                    ) : (
                        <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-sm text-muted-foreground">
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                            <span>No key yet. AI replies, summaries and the other AI features stay off until you add one.</span>
                        </div>
                    )}

                    <div className="space-y-2">
                        <Label htmlFor="ai_key">{status.configured ? "Replace key" : "API key"}</Label>
                        <PasswordInput id="ai_key" what="API key" value={key} onChange={setKey} placeholder="sk-ant-…" autoComplete="off" disabled={pending} />
                        <p className="text-xs text-muted-foreground">
                            Create one at{" "}
                            <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noreferrer" className="text-primary underline-offset-2 hover:underline">
                                platform.claude.com
                            </a>
                            . It is checked with Anthropic before it is saved.
                        </p>
                    </div>

                    <div className="flex items-start gap-2 text-xs text-muted-foreground">
                        <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>Stored encrypted in this app&apos;s database with its secret key. It is never shown again or sent to the browser, only its last 4 characters.</span>
                    </div>

                    <div className="flex flex-wrap justify-end gap-2">
                        {status.credential && (
                            <AlertDialog>
                                <AlertDialogTrigger asChild>
                                    <Button variant="outline" disabled={pending} className="text-destructive hover:text-destructive">
                                        <Trash2 className="mr-2 h-4 w-4" />Remove key
                                    </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                    <AlertDialogHeader>
                                        <AlertDialogTitle>Remove the API key?</AlertDialogTitle>
                                        <AlertDialogDescription>AI replies, summaries and the other AI features stop until a new key is added.</AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                                        <AlertDialogAction onClick={remove}>Remove</AlertDialogAction>
                                    </AlertDialogFooter>
                                </AlertDialogContent>
                            </AlertDialog>
                        )}
                        <Button onClick={save} disabled={pending || !key.trim()}>
                            {pending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                            {status.configured ? "Check and replace" : "Check and save"}
                        </Button>
                    </div>
                </div>
            </section>

            {/* Models */}
            <section className="rounded-xl border border-border bg-card">
                <div className="border-b border-border px-5 py-4">
                    <h2 className="text-base font-semibold text-foreground">Models</h2>
                    <p className="text-sm text-muted-foreground">
                        {status.configured ? "Every model your key can use is listed." : "Add a key to pick from the models it can use."}
                    </p>
                </div>
                <div className="grid gap-4 px-5 py-4 md:grid-cols-2">
                    {SLOTS.map((slot) => {
                        const value = slot.key === "main" ? main : fast
                        const set = slot.key === "main" ? setMain : setFast
                        return (
                            <div key={slot.key} className="space-y-2 rounded-lg border border-border p-4">
                                <div className="flex items-center gap-2">
                                    <slot.icon className="h-4 w-4 text-primary" />
                                    <Label htmlFor={`model_${slot.key}`} className="text-sm font-semibold">{slot.title}</Label>
                                </div>
                                <p className="text-xs text-muted-foreground">{slot.uses}. {slot.tip}</p>
                                <Select value={value} onValueChange={set} disabled={!models || pending}>
                                    <SelectTrigger id={`model_${slot.key}`} className="w-full">
                                        <SelectValue placeholder={value} />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {options(value).map((m) => (
                                            <SelectItem key={m.id} value={m.id}>
                                                {m.name}
                                                {m.name !== m.id && <span className="ml-2 font-mono text-xs text-muted-foreground">{m.id}</span>}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        )
                    })}
                </div>
                {modelsError && <p className="px-5 pb-2 text-sm text-destructive">{modelsError}</p>}
                <div className="flex justify-end px-5 pb-4">
                    <Button onClick={saveModels} disabled={pending || !models || !modelsChanged}>
                        <Save className="mr-2 h-4 w-4" />Save models
                    </Button>
                </div>
            </section>
        </div>
    )
}
