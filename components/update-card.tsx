"use client"

// Settings > System: this install's version, the latest on GitHub, and "Check now".

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { ArrowUpCircle, CheckCircle2, Copy, Loader2, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { checkForUpdateNow } from "@/app/update-actions"
import type { UpdateStatus } from "@/lib/update-check"
import { formatTs } from "@/components/log-table"

const short = (sha: string | null | undefined) => (sha ? sha.slice(0, 7) : "unknown")

export function UpdateCard({ initial, version }: { initial: UpdateStatus | null; version: string }) {
    const [status, setStatus] = useState(initial)
    const [pending, start] = useTransition()
    const check = () =>
        start(async () => {
            const s = await checkForUpdateNow()
            setStatus(s)
            if (s.error) toast.error(s.error)
            else toast.success(s.available ? "An update is available" : "You are on the latest version")
        })
    const copy = async (text: string) => {
        await navigator.clipboard.writeText(text)
        toast.success("Command copied")
    }
    return (
        <div id="updates" className="bg-card rounded-xl border border-border overflow-hidden scroll-mt-20">
            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-5 border-b border-border">
                <div>
                    <h2 className="text-lg font-semibold text-foreground">Updates</h2>
                    <p className="text-sm text-muted-foreground mt-0.5">
                        The server compares this install with the public Nova Relay code on GitHub every 6 hours. Nothing is changed for you.
                    </p>
                </div>
                <Button variant="outline" size="sm" onClick={check} disabled={pending || status?.disabled}>
                    {pending ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <RefreshCw className="h-4 w-4 mr-1.5" />}
                    Check now
                </Button>
            </div>
            <div className="px-6 py-5 space-y-4 text-sm">
                {status?.disabled ? (
                    <p className="text-muted-foreground">The check is off (<code>UPDATE_CHECK=0</code> in <code>.env.local</code>).</p>
                ) : status?.available ? (
                    <div className="flex items-start gap-2 rounded-lg border border-[#4395F9]/30 bg-[#4395F9]/10 p-3">
                        <ArrowUpCircle className="h-5 w-5 shrink-0 text-[#4395F9]" />
                        <div>
                            <p className="font-medium text-foreground">
                                An update is available{status.behindBy ? `: ${status.behindBy} change${status.behindBy === 1 ? "" : "s"} since your copy` : ""}.
                            </p>
                            {status.latest?.message && <p className="text-muted-foreground mt-0.5">Latest: {status.latest.message}</p>}
                        </div>
                    </div>
                ) : status && !status.error ? (
                    <p className="flex items-center gap-2 text-foreground"><CheckCircle2 className="h-4 w-4 text-primary" />You are on the latest version.</p>
                ) : null}
                {status?.error && <p className="text-destructive">{status.error}</p>}

                <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5">
                    <dt className="text-muted-foreground">This install</dt>
                    <dd className="font-mono text-xs self-center">v{status?.current.version ?? version} · {short(status?.current.commit)}</dd>
                    <dt className="text-muted-foreground">Latest on GitHub</dt>
                    <dd className="font-mono text-xs self-center">
                        {status?.latest ? [status.latest.version && `v${status.latest.version}`, status.latest.commit && short(status.latest.commit), status.latest.date && formatTs(status.latest.date)].filter(Boolean).join(" · ") : "not checked yet"}
                    </dd>
                    <dt className="text-muted-foreground">Last checked</dt>
                    <dd className="text-xs self-center">{status?.checkedAt ? formatTs(status.checkedAt) : "not yet (the first check runs a minute after start)"}</dd>
                </dl>

                {status && !status.disabled && (
                    <div>
                        <p className="text-muted-foreground mb-1.5">To update, run this in the app&apos;s folder:</p>
                        <div className="flex items-center gap-2">
                            <code className="flex-1 rounded-lg bg-muted px-3 py-2 font-mono text-xs">{status.command}</code>
                            <Button variant="outline" size="icon" onClick={() => copy(status.command)} aria-label="Copy the command">
                                <Copy className="h-4 w-4" />
                            </Button>
                        </div>
                        {status.restartAfter && <p className="text-xs text-muted-foreground mt-1.5">Then restart the app (stop it and run <code>npm start</code>, or <code>npm run restart</code> if it runs as a service).</p>}
                    </div>
                )}
            </div>
        </div>
    )
}
