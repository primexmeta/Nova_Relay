"use client"

// "WhatsApp is disconnected" under the top bar, on every dashboard page but Connect. Checks the live session every
// 15 seconds (and when the tab comes back into view), so it shows within moments of the phone dropping off.

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { ArrowRight, Loader2, WifiOff } from "lucide-react"
import { getLiveWhatsAppStatus, type LiveWhatsAppStatus } from "@/app/connection-status-actions"
import { formatTs } from "@/components/log-table"

const EVERY_MS = 15_000

export function WhatsAppStatusBanner() {
    const [s, setS] = useState<LiveWhatsAppStatus | null>(null)
    const load = useCallback(async () => {
        if (document.visibilityState === "hidden") return
        setS(await getLiveWhatsAppStatus().catch(() => null))
    }, [])
    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- the first check on mount
        void load()
        const t = setInterval(() => void load(), EVERY_MS)
        const onShow = () => void load()
        document.addEventListener("visibilitychange", onShow)
        window.addEventListener("focus", onShow)
        return () => {
            clearInterval(t)
            document.removeEventListener("visibilitychange", onShow)
            window.removeEventListener("focus", onShow)
        }
    }, [load])

    if (!s || s.ready) return null

    // starting or linking: on its way back, not a problem yet
    if (s.status === "initializing" || s.status === "authenticated") {
        return (
            <Link href="/whatsapp/connect" role="status" className="flex items-center justify-center gap-2 bg-amber-100 px-4 py-2 text-sm font-medium text-amber-900 dark:bg-amber-500/15 dark:text-amber-200">
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                <span>{s.status === "authenticated" ? "Linking your WhatsApp…" : "Connecting to WhatsApp…"} Messages go out once it is connected.</span>
            </Link>
        )
    }

    const why =
        s.status === "qr"
            ? "The phone logged this device out. Scan the QR code again on Connect."
            : s.turned_off
              ? "It was turned off on the Connect page."
              : s.status === "error"
                ? "It stopped with an error. Reconnect on Connect."
                : "Reconnect on Connect."
    const since = s.last_ready_at ? ` Last connected ${formatTs(s.last_ready_at)}.` : ""
    return (
        <Link
            href="/whatsapp/connect"
            role="alert"
            className="group flex items-center justify-center gap-2 bg-red-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-red-700"
        >
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>
                <strong>WhatsApp is disconnected{s.phone_number ? ` (+${s.phone_number.replace(/\D/g, "")})` : ""}.</strong> Messages are not being sent or received. {why}
                {since}
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
        </Link>
    )
}
