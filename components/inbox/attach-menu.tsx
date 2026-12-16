"use client"

// The composer's attach menu, laid out like WhatsApp's: Document, Photos & videos, Camera, Audio, Contact, Poll,
// Event and New sticker. Files go through the normal attachment flow; contact, poll and event have their own dialogs.

import { useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import { BarChart3, Calendar, Camera, FileText, Headphones, Image as ImageIcon, Loader2, Paperclip, Plus, Search, Sticker, Trash2, User } from "lucide-react"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { displayName, type Conversation } from "@/lib/inbox/types"
import type { ComposeInput } from "@/app/inbox-actions"
import { useInbox } from "./store"
import { ContactAvatar } from "./contact-avatar"

type Pick = (file: File, opts?: { sticker?: boolean }) => void

const ITEMS = [
    { key: "document", label: "Document", icon: FileText, color: "#7F66FF", accept: ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,.rar,.json,application/*" },
    { key: "media", label: "Photos & videos", icon: ImageIcon, color: "#007BFC", accept: "image/*,video/*" },
    { key: "camera", label: "Camera", icon: Camera, color: "#FF2E74" },
    { key: "audio", label: "Audio", icon: Headphones, color: "#FA6533", accept: "audio/*" },
    { key: "contact", label: "Contact", icon: User, color: "#009DE2" },
    { key: "poll", label: "Poll", icon: BarChart3, color: "#FFBC38" },
    { key: "event", label: "Event", icon: Calendar, color: "#FF2E74" },
    { key: "sticker", label: "New sticker", icon: Sticker, color: "#02A698", accept: "image/png,image/jpeg,image/webp,image/gif" },
] as const

type Key = (typeof ITEMS)[number]["key"]

export function AttachMenu({ disabled, isGroup, onFile, onCompose }: {
    disabled?: boolean
    isGroup: boolean
    onFile: Pick
    onCompose: (input: ComposeInput) => Promise<boolean>
}) {
    const inputRef = useRef<HTMLInputElement>(null)
    const [accept, setAccept] = useState("")
    const sticker = useRef(false)
    const [dialog, setDialog] = useState<"camera" | "contact" | "poll" | "event" | null>(null)

    const choose = (key: Key) => {
        const item = ITEMS.find((i) => i.key === key)!
        if ("accept" in item) {
            sticker.current = key === "sticker"
            setAccept(item.accept)
            // the input's accept must change before the picker opens
            setTimeout(() => inputRef.current?.click(), 0)
            return
        }
        setDialog(key as "camera" | "contact" | "poll" | "event")
    }

    return (
        <>
            <input ref={inputRef} type="file" className="hidden" accept={accept}
                onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onFile(f, { sticker: sticker.current }) }} />
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-10 w-10 shrink-0 rounded-full text-muted-foreground data-[state=open]:bg-muted" disabled={disabled} aria-label="Attach" title="Attach">
                        <Paperclip className="h-5 w-5" />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent side="top" align="start" sideOffset={8} className="w-52 rounded-2xl p-2">
                    {ITEMS.map((i) => (
                        <DropdownMenuItem key={i.key} onClick={() => choose(i.key)} className="gap-3 rounded-lg px-3 py-2 text-[14.5px]">
                            <i.icon className="h-5 w-5" style={{ color: i.color }} />{i.label}
                        </DropdownMenuItem>
                    ))}
                </DropdownMenuContent>
            </DropdownMenu>
            {dialog === "camera" && <CameraDialog onClose={() => setDialog(null)} onShot={(f) => { setDialog(null); onFile(f) }} />}
            {dialog === "contact" && <ContactDialog onClose={() => setDialog(null)} onSend={onCompose} />}
            {dialog === "poll" && <PollDialog onClose={() => setDialog(null)} onSend={onCompose} />}
            {dialog === "event" && <EventDialog onClose={() => setDialog(null)} onSend={onCompose} isGroup={isGroup} />}
        </>
    )
}

function CameraDialog({ onClose, onShot }: { onClose: () => void; onShot: (f: File) => void }) {
    const video = useRef<HTMLVideoElement>(null)
    const [error, setError] = useState<string | null>(null)
    const [shot, setShot] = useState<{ url: string; blob: Blob } | null>(null)
    useEffect(() => {
        let stream: MediaStream | null = null
        navigator.mediaDevices?.getUserMedia({ video: true, audio: false })
            .then((s) => { stream = s; if (video.current) { video.current.srcObject = s; void video.current.play() } })
            .catch(() => setError("Camera not available. Allow camera access in the browser, or use Photos & videos."))
        return () => { stream?.getTracks().forEach((t) => t.stop()) }
    }, [])
    useEffect(() => () => { if (shot) URL.revokeObjectURL(shot.url) }, [shot])
    const take = () => {
        const v = video.current
        if (!v || !v.videoWidth) return
        const c = document.createElement("canvas")
        c.width = v.videoWidth; c.height = v.videoHeight
        c.getContext("2d")!.drawImage(v, 0, 0)
        c.toBlob((b) => { if (b) setShot({ url: URL.createObjectURL(b), blob: b }) }, "image/jpeg", 0.92)
    }
    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="sm:max-w-xl">
                <DialogHeader><DialogTitle>Take photo</DialogTitle><DialogDescription className="sr-only">Use your camera to take a photo</DialogDescription></DialogHeader>
                <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-lg bg-black">
                    {error ? <p className="p-6 text-center text-sm text-white/80">{error}</p> : shot
                        // eslint-disable-next-line @next/next/no-img-element
                        ? <img src={shot.url} alt="Your photo" className="h-full w-full object-contain" />
                        : <video ref={video} muted playsInline className="h-full w-full -scale-x-100 object-cover" />}
                </div>
                <DialogFooter>
                    {shot ? (
                        <>
                            <Button variant="outline" onClick={() => setShot(null)}>Retake</Button>
                            <Button className="bg-[#128C7E] text-white hover:bg-[#0f7a6d]" onClick={() => onShot(new File([shot.blob], `photo-${Date.now()}.jpg`, { type: "image/jpeg" }))}>Use photo</Button>
                        </>
                    ) : (
                        <Button className="bg-[#128C7E] text-white hover:bg-[#0f7a6d]" onClick={take} disabled={!!error}><Camera className="h-4 w-4" />Take photo</Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

function ContactDialog({ onClose, onSend }: { onClose: () => void; onSend: (i: ComposeInput) => Promise<boolean> }) {
    const conversations = useInbox((s) => s.conversations)
    const [q, setQ] = useState("")
    const [busy, setBusy] = useState<string | null>(null)
    const people = useMemo(() => {
        const needle = q.trim().toLowerCase()
        return Object.values(conversations)
            .filter((c) => !c.is_group && !c.is_self && (c.custom_name || c.name || c.phone))
            .filter((c) => !needle || `${c.custom_name ?? ""} ${c.name ?? ""} ${c.push_name ?? ""} ${c.phone ?? ""}`.toLowerCase().includes(needle))
            .sort((a, b) => displayName(a).localeCompare(displayName(b)))
            .slice(0, 200)
    }, [conversations, q])
    const send = async (c: Conversation) => {
        setBusy(c.id)
        const ok = await onSend({ kind: "contact", contact_conversation_id: c.id })
        setBusy(null)
        if (ok) onClose()
    }
    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader><DialogTitle>Send contact</DialogTitle><DialogDescription>Pick someone to share as a contact card.</DialogDescription></DialogHeader>
                <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or number" className="pl-9" />
                </div>
                <ul className="-mx-2 max-h-80 overflow-y-auto">
                    {people.map((c) => (
                        <li key={c.id}>
                            <button type="button" disabled={!!busy} onClick={() => send(c)} className="flex w-full items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-muted/60 disabled:opacity-60">
                                <ContactAvatar c={c} size={36} />
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-sm">{displayName(c)}</span>
                                    {c.phone && <span className="block text-xs text-muted-foreground">+{c.phone}</span>}
                                </span>
                                {busy === c.id && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                            </button>
                        </li>
                    ))}
                    {!people.length && <li className="px-2 py-6 text-center text-sm text-muted-foreground">No contacts match</li>}
                </ul>
            </DialogContent>
        </Dialog>
    )
}

function PollDialog({ onClose, onSend }: { onClose: () => void; onSend: (i: ComposeInput) => Promise<boolean> }) {
    const [question, setQuestion] = useState("")
    const [options, setOptions] = useState(["", ""])
    const [multiple, setMultiple] = useState(true)
    const [busy, setBusy] = useState(false)
    const filled = options.map((o) => o.trim()).filter(Boolean)
    const dupes = new Set(filled).size !== filled.length
    const valid = question.trim() && filled.length >= 2 && !dupes
    const setOption = (i: number, v: string) => {
        const next = [...options]
        next[i] = v
        // a fresh empty row appears once the last one is used, like WhatsApp
        if (i === next.length - 1 && v.trim() && next.length < 12) next.push("")
        setOptions(next)
    }
    const submit = async () => {
        if (!valid) return
        setBusy(true)
        const ok = await onSend({ kind: "poll", question: question.trim(), options: filled, multiple })
        setBusy(false)
        if (ok) onClose()
    }
    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader><DialogTitle>Create poll</DialogTitle><DialogDescription className="sr-only">Ask a question with options</DialogDescription></DialogHeader>
                <div className="space-y-4">
                    <div className="space-y-1.5">
                        <Label htmlFor="poll-q">Question</Label>
                        <Input id="poll-q" autoFocus value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask question" maxLength={255} />
                    </div>
                    <div className="space-y-1.5">
                        <Label>Options</Label>
                        <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                            {options.map((o, i) => (
                                <div key={i} className="flex items-center gap-2">
                                    <Input value={o} onChange={(e) => setOption(i, e.target.value)} placeholder="Add" maxLength={100} />
                                    {options.length > 2 && (
                                        <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" onClick={() => setOptions(options.filter((_, j) => j !== i))} aria-label="Remove option"><Trash2 className="h-4 w-4" /></Button>
                                    )}
                                </div>
                            ))}
                        </div>
                        {dupes && <p className="text-xs text-red-600">Options must be different</p>}
                        {options.length >= 12 && <p className="text-xs text-muted-foreground">12 options at most</p>}
                    </div>
                    <label className="flex items-center justify-between gap-3 text-sm">
                        Allow multiple answers
                        <Switch checked={multiple} onCheckedChange={setMultiple} />
                    </label>
                </div>
                <DialogFooter>
                    <Button className="bg-[#128C7E] text-white hover:bg-[#0f7a6d]" disabled={!valid || busy} onClick={submit}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}Send</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

const localInput = (d: Date) => {
    const p = (n: number) => String(n).padStart(2, "0")
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

function EventDialog({ onClose, onSend, isGroup }: { onClose: () => void; onSend: (i: ComposeInput) => Promise<boolean>; isGroup: boolean }) {
    const [name, setName] = useState("")
    const [description, setDescription] = useState("")
    const [start, setStart] = useState(() => { const d = new Date(Date.now() + 3600_000); d.setMinutes(0, 0, 0); return localInput(d) })
    const [end, setEnd] = useState("")
    const [location, setLocation] = useState("")
    const [busy, setBusy] = useState(false)
    const endBad = !!end && new Date(end) <= new Date(start)
    const valid = name.trim() && start && !endBad
    const submit = async () => {
        if (!valid) return
        setBusy(true)
        const ok = await onSend({
            kind: "event", name: name.trim(), start: new Date(start).toISOString(), end: end ? new Date(end).toISOString() : undefined,
            description: description.trim() || undefined, location: location.trim() || undefined
        })
        setBusy(false)
        if (ok) onClose()
    }
    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader><DialogTitle>Create event</DialogTitle><DialogDescription>{isGroup ? "Members can reply going or not going." : "They can reply going or not going."}</DialogDescription></DialogHeader>
                <div className="space-y-3">
                    <div className="space-y-1.5"><Label htmlFor="ev-name">Event name</Label><Input id="ev-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={255} /></div>
                    <div className="space-y-1.5"><Label htmlFor="ev-desc">Description (optional)</Label><Input id="ev-desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2048} /></div>
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5"><Label htmlFor="ev-start">Starts</Label><Input id="ev-start" type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} /></div>
                        <div className="space-y-1.5"><Label htmlFor="ev-end">Ends (optional)</Label><Input id="ev-end" type="datetime-local" value={end} min={start} onChange={(e) => setEnd(e.target.value)} /></div>
                    </div>
                    {endBad && <p className="text-xs text-red-600">The end must be after the start</p>}
                    <div className="space-y-1.5"><Label htmlFor="ev-loc">Location (optional)</Label><Input id="ev-loc" value={location} onChange={(e) => setLocation(e.target.value)} maxLength={255} /></div>
                </div>
                <DialogFooter>
                    <Button className="bg-[#128C7E] text-white hover:bg-[#0f7a6d]" disabled={!valid || busy} onClick={submit}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}Send event</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
