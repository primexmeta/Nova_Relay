import type { WorkerStatus } from "@/lib/automations/prompt-based"

const Dot = ({ ok }: { ok: boolean }) => (
    <span className={`h-1.5 w-1.5 rounded-full ${ok ? "bg-emerald-400" : "bg-rose-400"}`} />
)

/** Shows whether the worker (which actually runs automations) is reachable and which connections are ready. */
export function WorkerStatusBadge({ status, variant = "light" }: { status: WorkerStatus; variant?: "light" | "dark" }) {
    const online = status.worker === "online"
    const base = variant === "dark"
        ? "bg-white/15 text-white border-white/20"
        : "bg-card text-muted-foreground border-border/60"

    const items: Array<[string, boolean]> = online
        ? [["Worker", true], ["WhatsApp Web", !!status.whatsapp_ready], ["Meta API", !!status.meta_configured], ["AI key", !!status.ai_configured]]
        : [["Worker offline", false]]

    return (
        <div className={`flex flex-wrap items-center gap-3 rounded-full border px-3 py-1.5 text-[11px] font-medium ${base}`} title={status.error}>
            {items.map(([label, ok]) => (
                <span key={label} className="inline-flex items-center gap-1.5"><Dot ok={ok} />{label}</span>
            ))}
        </div>
    )
}
