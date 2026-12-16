"use client"

import { useEffect, useState } from "react"
import QRCode from "react-qr-code"
import { Check, Copy, Download, Loader2, ShieldCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { confirmTwoFactor, startTwoFactor } from "@/app/two-factor-actions"

/** The recovery codes, shown once, with copy and download. Used after setup and after "New recovery codes". */
export function RecoveryCodes({ codes, onDone, doneLabel = "Done" }: { codes: string[]; onDone: () => void; doneLabel?: string }) {
    const [saved, setSaved] = useState(false)
    const [copied, setCopied] = useState(false)
    const text = `Nova Relay recovery codes\nEach code works once, when you cannot use your authenticator app.\n\n${codes.join("\n")}\n`
    const copy = async () => {
        await navigator.clipboard.writeText(text).catch(() => undefined)
        setCopied(true)
        setTimeout(() => setCopied(false), 1500)
    }
    const download = () => {
        const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }))
        const a = Object.assign(document.createElement("a"), { href: url, download: "nova-relay-recovery-codes.txt" })
        a.click()
        URL.revokeObjectURL(url)
    }
    return (
        <div className="space-y-4">
            <div className="rounded-xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200">
                Save these recovery codes somewhere safe. If you lose your phone, each one lets you sign in once.
                They are not shown again.
            </div>
            <ul className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-muted/40 p-4 font-mono text-sm tracking-wide">
                {codes.map((c) => <li key={c} className="text-center">{c}</li>)}
            </ul>
            <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" onClick={copy}>
                    {copied ? <Check className="mr-2 h-4 w-4" /> : <Copy className="mr-2 h-4 w-4" />}{copied ? "Copied" : "Copy"}
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={download}><Download className="mr-2 h-4 w-4" />Download</Button>
            </div>
            <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="h-4 w-4 accent-[#128C7E]" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
                I saved my recovery codes
            </label>
            <div className="flex justify-end">
                <Button type="button" disabled={!saved} onClick={onDone}>{doneLabel}</Button>
            </div>
        </div>
    )
}

/**
 * Turning on two-step sign-in: scan the QR code (or type the key), enter a code to confirm, save the recovery codes.
 * `secondary` is the way out (Skip on the welcome screen, Cancel in Profile).
 */
export function TwoFactorSetup({ onDone, secondary }: { onDone: () => void; secondary?: React.ReactNode }) {
    const [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [code, setCode] = useState("")
    const [busy, setBusy] = useState(false)
    const [codes, setCodes] = useState<string[] | null>(null)
    const [copied, setCopied] = useState(false)

    useEffect(() => {
        startTwoFactor()
            .then((r) => ("error" in r ? setError(r.error) : setSetup(r)))
            .catch(() => setError("Could not start setup. Reload and try again."))
    }, [])

    const confirm = async (e: React.FormEvent) => {
        e.preventDefault()
        setBusy(true)
        setError(null)
        const r = await confirmTwoFactor(code).catch(() => ({ error: "Could not check the code. Try again." }))
        setBusy(false)
        if ("error" in r) return setError(r.error)
        setCodes(r.recoveryCodes)
    }

    if (codes) return <RecoveryCodes codes={codes} onDone={onDone} />

    const grouped = setup?.secret.match(/.{1,4}/g)?.join(" ") ?? ""
    return (
        <div className="space-y-5">
            {error && <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div>}
            <div className="grid items-center gap-5 sm:grid-cols-[auto_1fr]">
                <div className="mx-auto rounded-xl border border-border bg-white p-3">
                    {setup ? <QRCode value={setup.uri} size={168} /> : <div className="flex h-[168px] w-[168px] items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>}
                </div>
                <ol className="space-y-3 text-sm">
                    <li><span className="font-semibold">1.</span> Open an authenticator app on your phone: Google Authenticator, Microsoft Authenticator, 1Password, Authy or similar.</li>
                    <li><span className="font-semibold">2.</span> Scan this QR code. Can&apos;t scan? Enter this key instead:</li>
                    <li className="flex items-center gap-2">
                        <code className="rounded-md bg-muted px-2 py-1 font-mono text-xs tracking-wider break-all">{grouped || "…"}</code>
                        {setup && (
                            <button type="button" aria-label="Copy key" className="text-muted-foreground hover:text-foreground" onClick={() => { void navigator.clipboard.writeText(setup.secret).catch(() => undefined); setCopied(true); setTimeout(() => setCopied(false), 1500) }}>
                                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                            </button>
                        )}
                    </li>
                    <li><span className="font-semibold">3.</span> Type the 6-digit code the app shows.</li>
                </ol>
            </div>
            <form onSubmit={confirm} className="space-y-2">
                <Label htmlFor="totp_code">Code from the app</Label>
                <div className="flex gap-2">
                    <Input id="totp_code" inputMode="numeric" autoComplete="one-time-code" placeholder="123 456" maxLength={7} value={code} onChange={(e) => setCode(e.target.value)} className="max-w-[160px] font-mono tracking-widest" />
                    <Button type="submit" disabled={busy || !setup || code.replace(/\s/g, "").length !== 6}>
                        {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ShieldCheck className="mr-2 h-4 w-4" />}Turn on
                    </Button>
                </div>
            </form>
            {secondary && <div className="flex justify-start border-t border-border pt-4">{secondary}</div>}
        </div>
    )
}
