"use client"

// The "update available" strip under the top bar. Hidden for a version once the owner closes it; it comes back when
// a newer one is out. Settings > System has the details and a "Check now" button.

import { useEffect, useState } from "react"
import Link from "next/link"
import { ArrowUpCircle, X } from "lucide-react"
import type { UpdateStatus } from "@/lib/update-check"

const KEY = "nova-relay:update-dismissed"

export function UpdateBanner({ status }: { status: UpdateStatus | null }) {
    // what the owner closed: the latest commit, or its version when GitHub only gave that
    const latest = status?.latest?.commit ?? status?.latest?.version ?? null
    const [hidden, setHidden] = useState(true)
    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- the closed banner is remembered in this browser only
        setHidden(!latest || localStorage.getItem(KEY) === latest)
    }, [latest])
    if (!status?.available || !latest || hidden) return null
    const version = status.latest?.version && status.latest.version !== status.current.version ? ` (v${status.latest.version})` : ""
    return (
        <div className="flex items-center gap-2 border-b border-[#4395F9]/30 bg-[#4395F9]/10 px-4 py-2 text-sm text-foreground" role="status">
            <ArrowUpCircle className="h-4 w-4 shrink-0 text-[#4395F9]" />
            <span className="min-w-0 flex-1">
                <strong>An update for Nova Relay is available{version}.</strong>{" "}
                <span className="text-muted-foreground">
                    Please update your code: run <code className="rounded bg-muted px-1 py-0.5 text-xs">{status.command}</code> in the app&apos;s folder{status.restartAfter ? ", then restart the app" : ""}.
                </span>{" "}
                <Link href="/system-settings#updates" className="font-medium text-[#4395F9] hover:underline">Details</Link>
            </span>
            <button
                type="button"
                onClick={() => {
                    localStorage.setItem(KEY, latest)
                    setHidden(true)
                }}
                className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                aria-label="Hide until the next update"
                title="Hide until the next update"
            >
                <X className="h-4 w-4" />
            </button>
        </div>
    )
}
