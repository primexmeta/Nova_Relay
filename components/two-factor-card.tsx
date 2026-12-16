"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"
import { KeyRound, Loader2, ShieldCheck, ShieldOff } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { getTwoFactor, replaceRecoveryCodes, turnOffTwoFactor } from "@/app/two-factor-actions"
import type { TwoFactorStatus } from "@/lib/auth/two-factor"
import { RecoveryCodes, TwoFactorSetup } from "@/components/two-factor-setup"

type Mode = "idle" | "setup" | "off" | "renew"

/** Profile: two-step sign-in on or off, and new recovery codes. Optional. */
export function TwoFactorCard() {
    const [status, setStatus] = useState<TwoFactorStatus | null>(null)
    const [mode, setMode] = useState<Mode>("idle")
    const [code, setCode] = useState("")
    const [busy, setBusy] = useState(false)
    const [codes, setCodes] = useState<string[] | null>(null)

    const refresh = () => getTwoFactor().then(setStatus).catch(() => undefined)
    useEffect(() => { void refresh() }, [])

    const reset = () => { setMode("idle"); setCode(""); setCodes(null) }

    const submit = async (e: React.FormEvent) => {
        e.preventDefault()
        setBusy(true)
        if (mode === "off") {
            const r = await turnOffTwoFactor(code)
            setBusy(false)
            if (r.error) return void toast.error(r.error)
            toast.success("Two-step sign-in is off")
            reset()
        } else {
            const r = await replaceRecoveryCodes(code)
            setBusy(false)
            if ("error" in r) return void toast.error(r.error)
            setCodes(r.recoveryCodes)
        }
        void refresh()
    }

    return (
        <div className="space-y-4 border-t pt-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h3 className="flex items-center gap-2 text-lg font-semibold">
                        Two-step sign-in
                        {status && (
                            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${status.enabled ? "bg-[#25D366]/15 text-[#075E54] dark:text-[#25D366]" : "bg-muted text-muted-foreground"}`}>
                                {status.enabled ? "On" : "Off"}
                            </span>
                        )}
                    </h3>
                    <p className="mt-1 text-sm text-muted-foreground">
                        Optional. After your password, sign-in also asks for a code from an authenticator app on your phone.
                        {status?.enabled && ` ${status.recoveryLeft} recovery code${status.recoveryLeft === 1 ? "" : "s"} left.`}
                    </p>
                </div>
                {status && mode === "idle" && (
                    status.enabled ? (
                        <div className="flex flex-wrap gap-2">
                            <Button type="button" variant="outline" onClick={() => setMode("renew")}><KeyRound className="mr-2 h-4 w-4" />New recovery codes</Button>
                            <Button type="button" variant="outline" onClick={() => setMode("off")}><ShieldOff className="mr-2 h-4 w-4" />Turn off</Button>
                        </div>
                    ) : (
                        <Button type="button" onClick={() => setMode("setup")}><ShieldCheck className="mr-2 h-4 w-4" />Turn on</Button>
                    )
                )}
            </div>

            {mode === "setup" && (
                <div className="rounded-xl border border-border p-4 sm:p-5">
                    <TwoFactorSetup
                        onDone={() => { toast.success("Two-step sign-in is on"); reset(); void refresh() }}
                        secondary={<Button type="button" variant="ghost" onClick={reset}>Cancel</Button>}
                    />
                </div>
            )}

            {(mode === "off" || mode === "renew") && (
                <div className="rounded-xl border border-border p-4 sm:p-5">
                    {codes ? (
                        <RecoveryCodes codes={codes} onDone={reset} />
                    ) : (
                        <form onSubmit={submit} className="space-y-2">
                            <Label htmlFor="totp_confirm">
                                {mode === "off" ? "Enter a code from your app (or a recovery code) to turn it off" : "Enter a code from your app to replace your recovery codes"}
                            </Label>
                            <div className="flex flex-wrap gap-2">
                                <Input id="totp_confirm" autoComplete="one-time-code" placeholder="123 456" value={code} onChange={(e) => setCode(e.target.value)} className="max-w-[200px] font-mono tracking-widest" />
                                <Button type="submit" variant={mode === "off" ? "destructive" : "default"} disabled={busy || !code.trim()}>
                                    {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{mode === "off" ? "Turn off" : "Get new codes"}
                                </Button>
                                <Button type="button" variant="ghost" onClick={reset}>Cancel</Button>
                            </div>
                        </form>
                    )}
                </div>
            )}
        </div>
    )
}
