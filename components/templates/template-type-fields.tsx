"use client"

import { BarChart3, CalendarDays, Contact, MapPin, MessageSquareText, Plus, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { POLL_LIMITS, TEMPLATE_TYPES, TEMPLATE_TYPE_LABELS, coordsFromText, type TemplateType } from "@/lib/templates/message-types"

// The template editor's type picker and the fields of each type. The draft keeps what the inputs show (dates as
// local "YYYY-MM-DDTHH:mm"); draftToPayload turns it into what the server stores.

export type Draft = Record<string, unknown>

const ICONS: Record<TemplateType, typeof MessageSquareText> = {
    text: MessageSquareText,
    poll: BarChart3,
    event: CalendarDays,
    location: MapPin,
    contact: Contact,
}

const HINTS: Record<TemplateType, string> = {
    text: "Text with an optional image or document",
    poll: "A question with up to 12 answers to tap",
    event: "An event people can add to their calendar",
    location: "A pin on the map",
    contact: "A contact card to save or message",
}

const s = (v: unknown) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "")

/** ISO → the value a datetime-local input shows, in this browser's time zone. */
const toLocalInput = (iso: unknown) => {
    const d = new Date(s(iso))
    if (Number.isNaN(d.getTime())) return ""
    const pad = (n: number) => String(n).padStart(2, "0")
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
const fromLocalInput = (v: unknown) => {
    const d = new Date(s(v))
    return Number.isNaN(d.getTime()) ? "" : d.toISOString()
}

export function draftFromPayload(type: TemplateType, payload: unknown): Draft {
    const p = (payload && typeof payload === "object" ? payload : {}) as Draft
    if (type === "poll") return { question: s(p.question), options: Array.isArray(p.options) && p.options.length ? p.options.map(s) : ["", ""], allow_multiple: p.allow_multiple === true }
    if (type === "event") return { ...p, start: toLocalInput(p.start), end: toLocalInput(p.end), call: s(p.call) || "none" }
    return { ...p }
}

export function emptyDraft(type: TemplateType): Draft {
    return draftFromPayload(type, null)
}

/** What is sent to the server; it checks it again. */
export function draftToPayload(type: TemplateType, d: Draft): Record<string, unknown> | null {
    if (type === "text") return null
    if (type === "poll") return { question: s(d.question), options: (Array.isArray(d.options) ? d.options : []).map(s).filter((o) => o.trim()), allow_multiple: d.allow_multiple === true }
    if (type === "event") return { name: s(d.name), start: fromLocalInput(d.start), end: s(d.end) ? fromLocalInput(d.end) : null, description: s(d.description), location: s(d.location), call: s(d.call) || "none" }
    if (type === "location") return { latitude: s(d.latitude), longitude: s(d.longitude), name: s(d.name), address: s(d.address), url: s(d.url) }
    return { name: s(d.name), phone: s(d.phone), company: s(d.company), email: s(d.email) }
}

export function TemplateTypePicker({ value, onChange, disabled }: { value: TemplateType; onChange: (t: TemplateType) => void; disabled?: boolean }) {
    return (
        <div className="space-y-1.5">
            <Label className="text-sm font-medium">Message type</Label>
            <div role="radiogroup" aria-label="Message type" className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {TEMPLATE_TYPES.map((t) => {
                    const Icon = ICONS[t]
                    const on = t === value
                    return (
                        <button
                            key={t}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            disabled={disabled}
                            onClick={() => onChange(t)}
                            title={HINTS[t]}
                            className={`flex flex-col items-center gap-1 rounded-lg border px-2 py-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                                on ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:border-primary/40 hover:text-foreground"
                            }`}
                        >
                            <Icon className="h-4 w-4" />
                            {TEMPLATE_TYPE_LABELS[t]}
                        </button>
                    )
                })}
            </div>
            <p className="text-[10px] text-muted-foreground">{HINTS[value]}</p>
        </div>
    )
}

function Field({ id, label, required, children, hint }: { id: string; label: string; required?: boolean; children: React.ReactNode; hint?: string }) {
    return (
        <div className="space-y-1.5">
            <Label htmlFor={id} className="text-sm font-medium">
                {label} {required ? <span className="text-red-500">*</span> : <span className="text-xs text-muted-foreground">(optional)</span>}
            </Label>
            {children}
            {hint && <p className="text-[10px] text-muted-foreground">{hint}</p>}
        </div>
    )
}

export function TemplateTypeFields({ type, draft, onChange, disabled }: { type: TemplateType; draft: Draft; onChange: (d: Draft) => void; disabled?: boolean }) {
    const set = (key: string, value: unknown) => onChange({ ...draft, [key]: value })
    const text = (key: string) => ({ value: s(draft[key]), onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(key, e.target.value), disabled })

    if (type === "poll") {
        const options = (Array.isArray(draft.options) ? draft.options : []).map(s)
        const setOption = (i: number, v: string) => set("options", options.map((o, j) => (j === i ? v : o)))
        return (
            <div className="space-y-4">
                <Field id="poll-question" label="Question" required hint="{{name}} and the other placeholders work here">
                    <Input id="poll-question" placeholder="Which flavour should we bake on Saturday?" maxLength={POLL_LIMITS.question} className="h-9" {...text("question")} />
                </Field>
                <div className="space-y-1.5">
                    <Label className="text-sm font-medium">Options <span className="text-red-500">*</span></Label>
                    <div className="space-y-2">
                        {options.map((o, i) => (
                            <div key={i} className="flex items-center gap-2">
                                <Input
                                    aria-label={`Option ${i + 1}`}
                                    placeholder={`Option ${i + 1}`}
                                    value={o}
                                    maxLength={POLL_LIMITS.option}
                                    onChange={(e) => setOption(i, e.target.value)}
                                    disabled={disabled}
                                    className="h-9"
                                />
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 shrink-0"
                                    aria-label={`Remove option ${i + 1}`}
                                    disabled={disabled || options.length <= POLL_LIMITS.minOptions}
                                    onClick={() => set("options", options.filter((_, j) => j !== i))}
                                >
                                    <X className="h-3.5 w-3.5" />
                                </Button>
                            </div>
                        ))}
                    </div>
                    <div className="flex items-center justify-between">
                        <Button type="button" variant="outline" size="sm" className="h-8 text-xs gap-1" disabled={disabled || options.length >= POLL_LIMITS.maxOptions} onClick={() => set("options", [...options, ""])}>
                            <Plus className="h-3.5 w-3.5" /> Add option
                        </Button>
                        <span className="text-[10px] text-muted-foreground">{options.length} of {POLL_LIMITS.maxOptions}</span>
                    </div>
                </div>
                <label className="flex items-center justify-between gap-3 rounded-lg border border-border/60 px-3 py-2.5">
                    <span>
                        <span className="block text-sm font-medium">Allow more than one answer</span>
                        <span className="block text-[11px] text-muted-foreground">People can tick several options</span>
                    </span>
                    <Switch checked={draft.allow_multiple === true} onCheckedChange={(v) => set("allow_multiple", v)} disabled={disabled} aria-label="Allow more than one answer" />
                </label>
                <p className="text-[11px] text-muted-foreground">Votes show up on the campaign&apos;s page.</p>
            </div>
        )
    }

    if (type === "event") {
        return (
            <div className="space-y-4">
                <Field id="event-name" label="Event name" required>
                    <Input id="event-name" placeholder="Saturday tasting at Bloom Bakery" maxLength={200} className="h-9" {...text("name")} />
                </Field>
                <div className="grid gap-3 sm:grid-cols-2">
                    <Field id="event-start" label="Starts" required>
                        <Input id="event-start" type="datetime-local" className="h-9" {...text("start")} />
                    </Field>
                    <Field id="event-end" label="Ends">
                        <Input id="event-end" type="datetime-local" className="h-9" {...text("end")} />
                    </Field>
                </div>
                <Field id="event-location" label="Place">
                    <Input id="event-location" placeholder="12 Baker Street" maxLength={300} className="h-9" {...text("location")} />
                </Field>
                <Field id="event-description" label="Description">
                    <Textarea id="event-description" rows={3} maxLength={2000} className="text-sm resize-none" {...text("description")} />
                </Field>
                <Field id="event-call" label="WhatsApp call link">
                    <select
                        id="event-call"
                        value={s(draft.call) || "none"}
                        onChange={(e) => set("call", e.target.value)}
                        disabled={disabled}
                        className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                        <option value="none">No call</option>
                        <option value="voice">Voice call</option>
                        <option value="video">Video call</option>
                    </select>
                </Field>
                <p className="text-[11px] text-muted-foreground">Times are in your time zone. People see them in theirs.</p>
            </div>
        )
    }

    if (type === "location") {
        return (
            <div className="space-y-4">
                <Field id="location-paste" label="Paste a map link" hint="A Google Maps or Apple Maps link, or “12.9716, 77.5946”, fills in the coordinates">
                    <Input
                        id="location-paste"
                        placeholder="https://maps.google.com/…"
                        className="h-9"
                        disabled={disabled}
                        onChange={(e) => {
                            const c = coordsFromText(e.target.value)
                            if (c) onChange({ ...draft, ...c })
                        }}
                    />
                </Field>
                <div className="grid gap-3 sm:grid-cols-2">
                    <Field id="location-lat" label="Latitude" required>
                        <Input id="location-lat" inputMode="decimal" placeholder="12.9716" className="h-9" {...text("latitude")} />
                    </Field>
                    <Field id="location-lng" label="Longitude" required>
                        <Input id="location-lng" inputMode="decimal" placeholder="77.5946" className="h-9" {...text("longitude")} />
                    </Field>
                </div>
                <Field id="location-name" label="Name">
                    <Input id="location-name" placeholder="Bloom Bakery" maxLength={200} className="h-9" {...text("name")} />
                </Field>
                <Field id="location-address" label="Address">
                    <Input id="location-address" placeholder="12 Baker Street" maxLength={300} className="h-9" {...text("address")} />
                </Field>
                <Field id="location-url" label="Website">
                    <Input id="location-url" type="url" placeholder="https://" className="h-9" {...text("url")} />
                </Field>
            </div>
        )
    }

    if (type === "contact") {
        return (
            <div className="space-y-4">
                <Field id="contact-name" label="Name" required>
                    <Input id="contact-name" placeholder="Bloom Bakery orders" maxLength={200} className="h-9" {...text("name")} />
                </Field>
                <Field id="contact-phone" label="Phone number" required hint="With the country code, e.g. +91 98000 00001">
                    <Input id="contact-phone" type="tel" placeholder="+91 98000 00001" className="h-9" {...text("phone")} />
                </Field>
                <Field id="contact-company" label="Company">
                    <Input id="contact-company" maxLength={200} className="h-9" {...text("company")} />
                </Field>
                <Field id="contact-email" label="Email">
                    <Input id="contact-email" type="email" maxLength={200} className="h-9" {...text("email")} />
                </Field>
            </div>
        )
    }

    return null
}
