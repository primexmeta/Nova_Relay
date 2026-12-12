"use client"

import { useEffect, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Cloud, Copy, Loader2, Plug, RefreshCw, Save, CheckCircle2, XCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { getMetaApiSettings, getMetaWebhookUrl, saveMetaApiSettings, testMetaApi } from "@/app/wa-automation-actions"
import { randomVerifyToken, type MetaApiSettings, type MetaApiTestResult } from "@/lib/automations/meta-api"

const EMPTY: MetaApiSettings = { phone_number_id: "", verify_token: "", graph_version: "v22.0", access_token: "", access_token_hint: "", app_secret: "", app_secret_set: false }

/**
 * Connects the dashboard to a WhatsApp Business Platform number. Cards switched to
 * "Meta API" send through this number and receive through the webhook URL shown here.
 */
export function MetaApiSettingsDialog({ connected, variant = "dark" }: { connected: boolean; variant?: "dark" | "light" }) {
    const [open, setOpen] = useState(false)
    const [form, setForm] = useState<MetaApiSettings>(EMPTY)
    const [webhookUrl, setWebhookUrl] = useState("")
    const [loading, setLoading] = useState(false)
    const [test, setTest] = useState<MetaApiTestResult | null>(null)
    const [isSaving, startSaving] = useTransition()
    const [isTesting, startTesting] = useTransition()
    const router = useRouter()

    useEffect(() => {
        if (!open) return
        setLoading(true)
        setTest(null)
        Promise.all([getMetaApiSettings(), getMetaWebhookUrl()]).then(([s, url]) => {
            setForm(s.verify_token ? s : { ...s, verify_token: randomVerifyToken() })
            setWebhookUrl(url)
        }).finally(() => setLoading(false))
    }, [open])

    const set = <K extends keyof MetaApiSettings>(k: K, v: MetaApiSettings[K]) => setForm(f => ({ ...f, [k]: v }))

    const copy = (text: string, what: string) => navigator.clipboard.writeText(text).then(() => toast.success(`${what} copied`))

    function runTest() {
        startTesting(async () => {
            const r = await testMetaApi(form)
            setTest(r)
            if (r.ok) toast.success(`Connected: ${r.verified_name ?? ""} ${r.phone ?? ""}`.trim())
            else toast.error(r.error ?? "Could not reach the Meta API")
        })
    }

    function save() {
        startSaving(async () => {
            const res = await saveMetaApiSettings(form)
            if (res.error) { toast.error(res.error); return }
            toast.success(res.success!)
            setOpen(false)
            router.refresh()
        })
    }

    const triggerClass = variant === "dark"
        ? "bg-white/15 text-white border-white/20 hover:bg-white/25"
        : "bg-card text-muted-foreground border-border/60 hover:text-foreground"

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <button type="button" className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium ${triggerClass}`}>
                    <Cloud className="h-3.5 w-3.5" />
                    Meta API connection
                    <span className={`h-1.5 w-1.5 rounded-full ${connected ? "bg-emerald-400" : "bg-rose-400"}`} />
                </button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2"><Plug className="h-4 w-4 text-sky-600" />Meta API connection</DialogTitle>
                    <DialogDescription>
                        WhatsApp Business Platform (Cloud API). Cards switched to “Meta API” send and receive through this number instead of the QR-linked one.
                    </DialogDescription>
                </DialogHeader>

                {loading ? (
                    <div className="py-8 flex justify-center"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
                ) : (
                    <div className="space-y-4">
                        <div className="grid gap-3 sm:grid-cols-2">
                            <div className="space-y-1">
                                <Label className="text-xs">Phone number ID</Label>
                                <Input value={form.phone_number_id} onChange={e => set("phone_number_id", e.target.value)} placeholder="e.g. 123456789012345" className="h-9 text-sm font-mono" />
                            </div>
                            <div className="space-y-1">
                                <Label className="text-xs">Graph API version</Label>
                                <Input value={form.graph_version} onChange={e => set("graph_version", e.target.value)} placeholder="v22.0" className="h-9 text-sm font-mono" />
                            </div>
                        </div>
                        <div className="space-y-1">
                            <Label className="text-xs">Access token {form.access_token_hint && <span className="text-muted-foreground">(saved {form.access_token_hint} — leave empty to keep)</span>}</Label>
                            <Input type="password" value={form.access_token} onChange={e => set("access_token", e.target.value)} placeholder={form.access_token_hint ? "••••••••" : "System user token (never expires)"} className="h-9 text-sm font-mono" />
                        </div>
                        <div className="space-y-1">
                            <Label className="text-xs">App secret <span className="text-muted-foreground">(optional — verifies webhook signatures{form.app_secret_set ? ", saved" : ""})</span></Label>
                            <Input type="password" value={form.app_secret} onChange={e => set("app_secret", e.target.value)} placeholder={form.app_secret_set ? "••••••••" : "From Meta App → Settings → Basic"} className="h-9 text-sm font-mono" />
                        </div>

                        <div className="rounded-lg border border-border/60 bg-muted/30 p-3 space-y-2">
                            <p className="text-xs font-semibold">Webhook (Meta App → WhatsApp → Configuration)</p>
                            <div className="space-y-1">
                                <Label className="text-[11px] text-muted-foreground">Callback URL</Label>
                                <div className="flex gap-1.5">
                                    <Input readOnly value={webhookUrl} className="h-8 text-xs font-mono" />
                                    <Button type="button" variant="outline" size="sm" className="h-8 px-2" onClick={() => copy(webhookUrl, "Callback URL")}><Copy className="h-3.5 w-3.5" /></Button>
                                </div>
                            </div>
                            <div className="space-y-1">
                                <Label className="text-[11px] text-muted-foreground">Verify token</Label>
                                <div className="flex gap-1.5">
                                    <Input value={form.verify_token} onChange={e => set("verify_token", e.target.value)} className="h-8 text-xs font-mono" />
                                    <Button type="button" variant="outline" size="sm" className="h-8 px-2" onClick={() => set("verify_token", randomVerifyToken())} title="Generate"><RefreshCw className="h-3.5 w-3.5" /></Button>
                                    <Button type="button" variant="outline" size="sm" className="h-8 px-2" onClick={() => copy(form.verify_token, "Verify token")}><Copy className="h-3.5 w-3.5" /></Button>
                                </div>
                            </div>
                            <p className="text-[11px] text-muted-foreground">Subscribe to the <span className="font-mono">messages</span> field. The worker must be reachable from the internet at this URL (https).</p>
                        </div>

                        {test && (
                            <div className={`flex items-start gap-2 text-xs rounded-md border px-3 py-2 ${test.ok ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-rose-50 border-rose-200 text-rose-800"}`}>
                                {test.ok ? <CheckCircle2 className="h-3.5 w-3.5 mt-0.5 shrink-0" /> : <XCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" />}
                                <span>{test.ok ? `Connected to ${test.verified_name ?? "your number"} ${test.phone ?? ""} (quality: ${test.quality_rating ?? "unknown"})` : test.error}</span>
                            </div>
                        )}

                        <div className="flex flex-wrap justify-end gap-2 pt-1">
                            <Button type="button" variant="outline" size="sm" onClick={runTest} disabled={isTesting || isSaving} className="gap-1.5">
                                {isTesting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plug className="h-3.5 w-3.5" />}Test connection
                            </Button>
                            <Button type="button" size="sm" onClick={save} disabled={isSaving} className="gap-1.5">
                                {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}Save
                            </Button>
                        </div>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    )
}
