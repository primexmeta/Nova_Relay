import { CalendarDays, MapPin, Phone, UserRound, Video } from "lucide-react"
import type { TemplateType } from "@/lib/templates/message-types"

// How a poll, event, location or contact card looks in a WhatsApp chat, for the template preview. Reads the draft
// payload loosely (fields may be half filled in while the owner types).

type Draft = Record<string, unknown>

const s = (v: unknown) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "")

function fmt(iso: string) {
    const d = new Date(iso)
    return Number.isNaN(d.getTime()) ? "" : d.toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })
}

export function TemplateItemBubble({ type, payload, time, fill = (t) => t }: { type: TemplateType; payload: Draft; time: string; fill?: (s: string) => string }) {
    const stamp = <span className="text-xs text-gray-400">{time}</span>

    if (type === "poll") {
        const options = (Array.isArray(payload.options) ? payload.options : []).map(s).filter((o) => o.trim())
        return (
            <div className="p-3 space-y-2 min-w-[220px]">
                <p className="text-sm font-semibold text-gray-900 break-words">{fill(s(payload.question)) || "Your question"}</p>
                <p className="text-[11px] text-gray-500">{payload.allow_multiple ? "Select one or more" : "Select one"}</p>
                <div className="space-y-2">
                    {(options.length ? options : ["Option 1", "Option 2"]).map((o, i) => (
                        <div key={i} className="flex items-center gap-2">
                            <span className={`h-4 w-4 shrink-0 border-2 border-gray-300 ${payload.allow_multiple ? "rounded" : "rounded-full"}`} />
                            <span className="flex-1 text-sm text-gray-800 break-words">{o}</span>
                            <span className="text-xs text-gray-400">0</span>
                        </div>
                    ))}
                </div>
                <div className="flex justify-end">{stamp}</div>
                <div className="border-t border-gray-100 pt-2 text-center text-sm font-medium text-[#008069]">View votes</div>
            </div>
        )
    }

    if (type === "event") {
        const start = fmt(s(payload.start))
        const end = s(payload.end) ? fmt(s(payload.end)) : ""
        const call = s(payload.call)
        return (
            <div className="p-3 space-y-2 min-w-[220px]">
                <div className="flex items-start gap-3">
                    <div className="h-10 w-10 shrink-0 rounded-lg bg-[#25D366]/15 text-[#008069] flex items-center justify-center">
                        <CalendarDays className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                        <p className="text-sm font-semibold text-gray-900 break-words">{fill(s(payload.name)) || "Event name"}</p>
                        <p className="text-xs text-gray-600">{start || "Pick a date and time"}{end ? ` – ${end}` : ""}</p>
                    </div>
                </div>
                {s(payload.location) && (
                    <p className="flex items-center gap-1.5 text-xs text-gray-600"><MapPin className="h-3.5 w-3.5 shrink-0" />{s(payload.location)}</p>
                )}
                {(call === "voice" || call === "video") && (
                    <p className="flex items-center gap-1.5 text-xs text-gray-600">
                        {call === "video" ? <Video className="h-3.5 w-3.5" /> : <Phone className="h-3.5 w-3.5" />}WhatsApp {call} call
                    </p>
                )}
                {s(payload.description) && <p className="text-xs text-gray-700 whitespace-pre-wrap break-words">{fill(s(payload.description))}</p>}
                <div className="flex justify-end">{stamp}</div>
                <div className="border-t border-gray-100 pt-2 text-center text-sm font-medium text-[#008069]">Join</div>
            </div>
        )
    }

    if (type === "location") {
        const lat = s(payload.latitude)
        const lng = s(payload.longitude)
        return (
            <div className="min-w-[220px]">
                <div className="h-28 bg-[#d9e8d2] flex items-center justify-center relative">
                    <div className="absolute inset-0 opacity-40" style={{ backgroundImage: "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)", backgroundSize: "22px 22px" }} />
                    <MapPin className="h-8 w-8 text-red-500 relative" fill="currentColor" stroke="white" />
                </div>
                <div className="p-3 space-y-0.5">
                    <p className="text-sm font-medium text-gray-900 break-words">{s(payload.name) || (lat && lng ? `${lat}, ${lng}` : "Location")}</p>
                    {s(payload.address) && <p className="text-xs text-gray-500 break-words">{s(payload.address)}</p>}
                    {s(payload.url) && <p className="text-xs text-[#027EB5] truncate">{s(payload.url)}</p>}
                    <div className="flex justify-end">{stamp}</div>
                </div>
            </div>
        )
    }

    // contact card
    const phone = s(payload.phone).replace(/[^\d]/g, "")
    return (
        <div className="min-w-[220px]">
            <div className="p-3 flex items-center gap-3">
                <div className="h-10 w-10 shrink-0 rounded-full bg-gray-200 text-gray-500 flex items-center justify-center"><UserRound className="h-5 w-5" /></div>
                <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-gray-900 break-words">{s(payload.name) || "Contact name"}</p>
                    <p className="text-xs text-gray-500">{phone ? `+${phone}` : "Phone number"}{s(payload.company) ? ` · ${s(payload.company)}` : ""}</p>
                </div>
                {stamp}
            </div>
            <div className="border-t border-gray-100 py-2 text-center text-sm font-medium text-[#008069]">Message</div>
        </div>
    )
}
