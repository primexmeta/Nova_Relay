"use client"

import { useEffect, useState } from "react"
import type { DbClient } from "@/lib/db/remote"
import { toast } from "sonner"
import {
    ArrowLeft, MessageSquare, Archive, ArchiveRestore, BadgeCheck, Ban, BellOff, Briefcase, ChevronRight, Copy, FileText, Globe, Info, Lock, Mail,
    MapPin, Pencil, Pin, ShieldCheck, Star, Trash2, Users, X, XCircle, CheckCircle2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { inboxContactProfile } from "@/app/inbox-actions"
import { MESSAGE_COLS, dayLabel, displayName, formatBytes, isMuted, previewOf, timeLabel, type Conversation, type Message } from "@/lib/inbox/types"
import { useInbox } from "./store"
import { ContactAvatar } from "./contact-avatar"
import { ArchiveTrayIcon } from "./wa-icons"
import { useChatOptions } from "./chat-options"

type Tab = "media" | "links" | "docs"
const URL_RE = /(https?:\/\/[^\s<]+|www\.[^\s<]+)/i

/** WhatsApp's "Contact info": who they are, what you've shared, and every option for the chat. */
export function ContactInfo({ db, conversation, onBack }: { db: DbClient; conversation: Conversation; onBack?: () => void }) {
    const setInfoOpen = useInbox((s) => s.setInfoOpen)
    const openPerson = useInbox((s) => s.openPerson)
    const select = useInbox((s) => s.select)
    const requestJump = useInbox((s) => s.requestJump)
    const opts = useChatOptions(conversation)
    const [photo, setPhoto] = useState(false)
    const [tab, setTab] = useState<Tab>("media")
    const [media, setMedia] = useState<Message[]>([])
    const [links, setLinks] = useState<Message[]>([])
    const [docs, setDocs] = useState<Message[]>([])
    const [counts, setCounts] = useState({ media: 0, links: 0, docs: 0 })
    const [starred, setStarred] = useState<Message[]>([])
    const [groups, setGroups] = useState<{ id: string; name: string; participants: number | null }[] | null>(null)
    const [members, setMembers] = useState<{ list: { id: string; name: string; admin: boolean }[]; total: number } | null>(null)
    const [showAll, setShowAll] = useState(false)
    const id = conversation.id

    useEffect(() => {
        let gone = false
        const base = () => db.from("wa_messages").select(MESSAGE_COLS, { count: "exact" }).eq("conversation_id", id).is("deleted_at", null)
        Promise.all([
            base().in("type", ["image", "video"]).not("media_url", "is", null).order("created_at", { ascending: false }).limit(24),
            base().ilike("body", "%http%").order("created_at", { ascending: false }).limit(20),
            base().eq("type", "document").not("media_url", "is", null).order("created_at", { ascending: false }).limit(20),
            base().eq("starred", true).order("created_at", { ascending: false }).limit(30),
        ]).then(([m, l, d, s]) => {
            if (gone) return
            setMedia((m.data ?? []) as Message[])
            setLinks(((l.data ?? []) as Message[]).filter((x) => URL_RE.test(x.body ?? "")))
            setDocs((d.data ?? []) as Message[])
            setStarred((s.data ?? []) as Message[])
            setCounts({ media: m.count ?? 0, links: l.count ?? 0, docs: d.count ?? 0 })
        })
        // eslint-disable-next-line react-hooks/set-state-in-effect -- clears the previous contact's groups before loading the new ones
        setGroups(null)
        setMembers(null)
        inboxContactProfile(id).then((r) => {
            if (gone) return
            setGroups(r.ok ? r.common_groups : [])
            setMembers(r.ok && r.members ? { list: r.members, total: r.members_total ?? r.members.length } : null)
        })
        return () => { gone = true }
    }, [db, id])

    const name = displayName(conversation)
    const phone = conversation.phone ? `+${conversation.phone}` : null
    const bp = conversation.business_profile
    const muted = isMuted(conversation)
    const mutedLabel = conversation.muted_until === "infinity" ? "Always" : muted ? `Until ${dayLabel(conversation.muted_until!)} ${timeLabel(conversation.muted_until!)}` : "Off"

    return (
        <aside className="flex h-full flex-col bg-muted/30">
            <header className="flex items-center gap-3 border-b border-border/60 bg-card px-3 py-3">
                {onBack
                    ? <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onBack} aria-label="Back to group info"><ArrowLeft className="h-4 w-4" /></Button>
                    : <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setInfoOpen(false)} aria-label="Close contact info"><X className="h-4 w-4" /></Button>}
                <h2 className="text-sm font-semibold">{conversation.is_group ? "Group info" : "Contact info"}</h2>
            </header>

            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pb-6">
                {/* who */}
                <section className="flex flex-col items-center bg-card px-4 pb-5 pt-6 text-center">
                    <button type="button" onClick={() => conversation.avatar_url && setPhoto(true)} className="rounded-full" aria-label="View profile photo">
                        <ContactAvatar c={conversation} size={160} />
                    </button>
                    <p className="mt-4 flex items-center gap-1.5 text-lg font-semibold">
                        {name}
                        {conversation.is_business && <BadgeCheck className="h-4 w-4 text-[#25D366]" aria-label="Business account" />}
                    </p>
                    {conversation.is_group && <p className="mt-0.5 text-sm text-muted-foreground">Group · {conversation.participants_count ?? members?.total ?? "—"} members</p>}
                    {phone && phone !== name && <p className="mt-0.5 text-sm text-muted-foreground">{phone}</p>}
                    {conversation.push_name && conversation.push_name !== name && <p className="mt-0.5 text-xs text-muted-foreground">~{conversation.push_name}</p>}
                    {!phone && !conversation.is_group && <p className="mt-0.5 text-xs text-muted-foreground">Number hidden by WhatsApp</p>}
                    <div className="mt-4 flex gap-2">
                        {onBack && <ActionChip icon={MessageSquare} label="Message" onClick={() => select(conversation.id)} />}
                        {phone && <ActionChip icon={Copy} label="Copy" onClick={() => navigator.clipboard.writeText(phone).then(() => toast.success("Number copied"))} />}
                        {!conversation.is_group && <ActionChip icon={Pencil} label="Rename" onClick={opts.askRename} />}
                    </div>
                </section>

                {/* about / business */}
                <section className="space-y-3 bg-card px-5 py-4">
                    <div>
                        {conversation.is_group ? (<>
                            <p className="text-xs text-muted-foreground">Description</p>
                            <p className="mt-0.5 whitespace-pre-wrap text-sm">{conversation.group_description || <span className="text-muted-foreground">No description</span>}</p>
                        </>) : (<>
                        <p className="text-xs text-muted-foreground">About{conversation.about && conversation.about_set_at ? ` · ${dayLabel(conversation.about_set_at)}` : ""}</p>
                        <p className="mt-0.5 whitespace-pre-wrap text-sm">{conversation.about || <span className="text-muted-foreground">Hidden or not set</span>}</p>
                        </>)}
                    </div>
                    {conversation.is_business && (
                        <div className="space-y-2 border-t border-border/60 pt-3 text-sm">
                            <p className="flex items-center gap-2 text-xs font-medium text-[#128C7E] dark:text-[#25D366]"><Briefcase className="h-3.5 w-3.5" />Business account{bp?.categories?.length ? ` · ${bp.categories.join(", ")}` : ""}</p>
                            {bp?.description && <p className="whitespace-pre-wrap text-sm">{bp.description}</p>}
                            {bp?.address && <InfoLine icon={MapPin}>{bp.address}</InfoLine>}
                            {bp?.email && <InfoLine icon={Mail}><a href={`mailto:${bp.email}`} className="text-sky-600 hover:underline dark:text-sky-400">{bp.email}</a></InfoLine>}
                            {bp?.websites?.map((w) => (
                                <InfoLine key={w} icon={Globe}><a href={w.startsWith("http") ? w : `https://${w}`} target="_blank" rel="noopener noreferrer" className="break-all text-sky-600 hover:underline dark:text-sky-400">{w}</a></InfoLine>
                            ))}
                        </div>
                    )}
                </section>

                {/* media, links and docs */}
                <section className="bg-card px-5 py-4">
                    <p className="mb-2 flex items-center justify-between text-sm">
                        <span>Media, links and docs</span>
                        <span className="text-xs text-muted-foreground">{counts.media + counts.docs + links.length}</span>
                    </p>
                    <div className="mb-3 flex gap-1 rounded-lg bg-muted/60 p-0.5 text-xs">
                        {([["media", `Media ${counts.media}`], ["links", `Links ${links.length}`], ["docs", `Docs ${counts.docs}`]] as [Tab, string][]).map(([k, label]) => (
                            <button key={k} type="button" onClick={() => setTab(k)}
                                className={`flex-1 rounded-md py-1.5 font-medium transition-colors ${tab === k ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>{label}</button>
                        ))}
                    </div>
                    {tab === "media" && (media.length ? (
                        <div className="grid grid-cols-3 gap-1">
                            {media.map((m) => (
                                <button key={m.id} type="button" onClick={() => requestJump(m)} className="relative aspect-square overflow-hidden rounded-md bg-muted">
                                    {m.type === "image"
                                        // eslint-disable-next-line @next/next/no-img-element
                                        ? <img src={m.media_url!} alt="" loading="lazy" className="h-full w-full object-cover" />
                                        : <video src={m.media_url!} preload="metadata" muted className="h-full w-full object-cover" />}
                                    {m.type === "video" && <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1 text-[9px] text-white">Video</span>}
                                </button>
                            ))}
                        </div>
                    ) : <Empty>No photos or videos</Empty>)}
                    {tab === "links" && (links.length ? (
                        <ul className="space-y-1">
                            {links.map((m) => {
                                const url = (m.body ?? "").match(URL_RE)?.[0] ?? ""
                                return (
                                    <li key={m.id} className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-muted/60">
                                        <Globe className="h-4 w-4 shrink-0 text-muted-foreground" />
                                        <a href={url.startsWith("http") ? url : `https://${url}`} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate text-xs text-sky-600 hover:underline dark:text-sky-400">{url}</a>
                                        <span className="shrink-0 text-[10px] text-muted-foreground">{dayLabel(m.created_at)}</span>
                                    </li>
                                )
                            })}
                        </ul>
                    ) : <Empty>No links</Empty>)}
                    {tab === "docs" && (docs.length ? (
                        <ul className="space-y-1">
                            {docs.map((m) => (
                                <li key={m.id}>
                                    <a href={m.media_url!} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-muted/60">
                                        <FileText className="h-4 w-4 shrink-0 text-red-500" />
                                        <span className="min-w-0 flex-1 truncate text-xs">{m.media_name ?? "Document"}</span>
                                        <span className="shrink-0 text-[10px] text-muted-foreground">{m.media_size ? formatBytes(m.media_size) : dayLabel(m.created_at)}</span>
                                    </a>
                                </li>
                            ))}
                        </ul>
                    ) : <Empty>No documents</Empty>)}
                </section>

                {/* starred */}
                <section className="bg-card px-5 py-4">
                    <p className="mb-2 flex items-center gap-2 text-sm"><Star className="h-4 w-4 text-muted-foreground" />Starred messages<span className="ml-auto text-xs text-muted-foreground">{starred.length}</span></p>
                    {starred.length ? (
                        <ul className="space-y-1">
                            {starred.map((m) => (
                                <li key={m.id}>
                                    <button type="button" onClick={() => requestJump(m)} className="flex w-full items-baseline gap-2 rounded-md px-2 py-1.5 text-left hover:bg-muted/60">
                                        <span className="min-w-0 flex-1 truncate text-xs"><span className="text-muted-foreground">{m.direction === "out" ? "You: " : ""}</span>{previewOf(m)}</span>
                                        <span className="shrink-0 text-[10px] text-muted-foreground">{dayLabel(m.created_at)}</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    ) : <Empty>Star a message from its menu to keep it here</Empty>}
                </section>

                {/* chat settings */}
                <section className="bg-card py-1">
                    <ToggleRow icon={BellOff} label="Mute notifications" hint={mutedLabel} checked={muted} disabled={opts.busy}
                        onChange={(v) => (v ? opts.askMute() : opts.run("unmute"))} />
                    <ToggleRow icon={Pin} label="Pin chat" hint={conversation.pinned ? "Shown at the top of the list" : undefined} checked={conversation.pinned} disabled={opts.busy}
                        onChange={(v) => opts.run(v ? "pin" : "unpin")} />
                    <Row icon={conversation.archived ? ArchiveRestore : ArchiveTrayIcon} label={conversation.archived ? "Unarchive chat" : "Archive chat"} onClick={() => opts.run(conversation.archived ? "unarchive" : "archive")} />
                    <Row icon={conversation.status === "closed" ? CheckCircle2 : XCircle} label={conversation.status === "closed" ? "Reopen chat" : "Close chat"} hint="Inbox only: closed chats reopen when they write again" onClick={opts.toggleStatus} />
                    <Row icon={Lock} label="Encryption" hint="Messages are end-to-end encrypted on WhatsApp" />
                </section>

                {conversation.is_group ? (
                    <section className="bg-card px-5 py-4">
                        <p className="mb-2 flex items-center gap-2 text-sm"><Users className="h-4 w-4 text-muted-foreground" />{members ? `${members.total} members` : "Members"}</p>
                        {members === null ? <Empty>Loading…</Empty> : (
                            <ul className="space-y-0.5">
                                {members.list.slice(0, showAll ? undefined : 12).map((p) => (
                                    <li key={p.id}>
                                        <button type="button" disabled={p.name === "You"} onClick={() => openPerson(p.id)} title={p.name === "You" ? undefined : `View ${p.name}`}
                                            className="flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left enabled:hover:bg-muted/60">
                                            <ContactAvatar c={{ id: p.id, name: p.name.replace(/^~/, ""), phone: null, push_name: null, custom_name: null, avatar_url: null }} size={36} />
                                            <span className="min-w-0 flex-1 truncate text-sm">{p.name}</span>
                                            {p.admin && <span className="rounded bg-[#D9FDD3] px-1.5 py-px text-[10px] font-medium text-[#0A6B3A] dark:bg-[#103529] dark:text-[#25D366]">Group admin</span>}
                                        </button>
                                    </li>
                                ))}
                                {!showAll && members.list.length > 12 && (
                                    <li><button type="button" onClick={() => setShowAll(true)} className="w-full rounded-md px-2 py-2 text-left text-sm text-[#128C7E] hover:bg-muted/60 dark:text-[#25D366]">View all ({members.list.length - 12} more)</button></li>
                                )}
                            </ul>
                        )}
                    </section>
                ) : (
                <section className="bg-card px-5 py-4">
                    <p className="mb-2 flex items-center gap-2 text-sm"><Users className="h-4 w-4 text-muted-foreground" />Groups in common<span className="ml-auto text-xs text-muted-foreground">{groups?.length ?? ""}</span></p>
                    {groups === null ? <Empty>Loading…</Empty> : groups.length ? (
                        <ul className="space-y-1">
                            {groups.map((g) => (
                                <li key={g.id} className="flex items-center gap-3 rounded-md px-2 py-1.5">
                                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-muted"><Users className="h-4 w-4 text-muted-foreground" /></span>
                                    <span className="min-w-0 flex-1 truncate text-sm">{g.name}</span>
                                    {g.participants ? <span className="text-[10px] text-muted-foreground">{g.participants} members</span> : null}
                                </li>
                            ))}
                        </ul>
                    ) : <Empty>No groups in common</Empty>}
                </section>

                )}

                {/* danger */}
                <section className="bg-card py-1">
                    {!conversation.is_group && (conversation.blocked
                        ? <Row icon={ShieldCheck} label={`Unblock ${name}`} onClick={opts.unblock} />
                        : <Row icon={Ban} label={`Block ${name}`} danger onClick={opts.askBlock} />)}
                    <Row icon={XCircle} label="Clear chat" danger onClick={opts.askClear} />
                    {!conversation.is_group && <Row icon={Trash2} label="Delete chat" danger onClick={opts.askDelete} />}
                </section>
            </div>

            {opts.dialogs}
            <Dialog open={photo} onOpenChange={setPhoto}>
                <DialogContent className="max-w-lg border-0 bg-black/95 p-3">
                    <DialogTitle className="sr-only">Profile photo of {name}</DialogTitle>
                    {conversation.avatar_url && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={conversation.avatar_url} alt="" className="mx-auto max-h-[75vh] w-full rounded object-contain" />
                    )}
                </DialogContent>
            </Dialog>
        </aside>
    )
}

function ActionChip({ icon: Icon, label, onClick }: { icon: typeof Copy; label: string; onClick: () => void }) {
    return (
        <button type="button" onClick={onClick} className="flex w-20 flex-col items-center gap-1 rounded-lg border border-border/60 py-2 text-[11px] text-[#128C7E] transition-colors hover:bg-muted/60 dark:text-[#25D366]">
            <Icon className="h-4 w-4" />{label}
        </button>
    )
}

function InfoLine({ icon: Icon, children }: { icon: typeof MapPin; children: React.ReactNode }) {
    return <p className="flex items-start gap-2 text-xs"><Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" /><span className="min-w-0">{children}</span></p>
}

function Row({ icon: Icon, label, hint, danger, onClick }: { icon: React.ComponentType<{ className?: string }>; label: string; hint?: string; danger?: boolean; onClick?: () => void }) {
    const inner = (
        <>
            <Icon className={`h-4 w-4 shrink-0 ${danger ? "text-red-600" : "text-muted-foreground"}`} />
            <span className="min-w-0 flex-1">
                <span className={`block text-sm ${danger ? "text-red-600" : ""}`}>{label}</span>
                {hint && <span className="block text-[11px] text-muted-foreground">{hint}</span>}
            </span>
            {onClick && !danger && <ChevronRight className="h-4 w-4 text-muted-foreground" />}
        </>
    )
    return onClick
        ? <button type="button" onClick={onClick} className="flex w-full items-center gap-4 px-5 py-3 text-left hover:bg-muted/60">{inner}</button>
        : <div className="flex items-center gap-4 px-5 py-3">{inner}</div>
}

function ToggleRow({ icon: Icon, label, hint, checked, disabled, onChange }: { icon: typeof Info; label: string; hint?: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
    return (
        <label className="flex cursor-pointer items-center gap-4 px-5 py-3 hover:bg-muted/60">
            <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1">
                <span className="block text-sm">{label}</span>
                {hint && <span className="block text-[11px] text-muted-foreground">{hint}</span>}
            </span>
            <Switch checked={checked} disabled={disabled} onCheckedChange={onChange} aria-label={label} />
        </label>
    )
}

function Empty({ children }: { children: React.ReactNode }) {
    return <p className="py-3 text-center text-xs text-muted-foreground">{children}</p>
}

