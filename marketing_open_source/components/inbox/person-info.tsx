"use client"

import { useEffect, useState } from "react"
import type { DbClient } from "@/lib/db/remote"
import { toast } from "sonner"
import { ArrowLeft, BadgeCheck, Briefcase, Copy, Globe, Loader2, Mail, MapPin, MessageSquare, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { inboxPerson, startInboxChatWith, type PersonProfile } from "@/app/inbox-actions"
import { CONVERSATION_COLS, dayLabel, type Conversation } from "@/lib/inbox/types"
import { useInbox } from "./store"
import { ContactAvatar } from "./contact-avatar"
import { ContactInfo } from "./contact-info"

/**
 * A group member's profile, opened from their name or photo in the chat or from the members list.
 * With a chat already open with them it is that chat's Contact info; otherwise their details come live from
 * WhatsApp, and "Message" starts the private chat.
 */
export function PersonInfo({ db, id }: { db: DbClient; id: string }) {
    const openPerson = useInbox((s) => s.openPerson)
    const upsertConversation = useInbox((s) => s.upsertConversation)
    const [convId, setConvId] = useState<string | null>(null)
    const conversation = useInbox((s) => (convId ? s.conversations[convId] : undefined))
    const [person, setPerson] = useState<PersonProfile | null>(null)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        let gone = false
        inboxPerson(id).then(async (r) => {
            if (gone) return
            if (!r.ok) return setError(r.error)
            if (r.conversation_id) {
                // their chat may not be in the loaded list yet
                if (!useInbox.getState().conversations[r.conversation_id]) {
                    const { data } = await db.from("wa_conversations").select(CONVERSATION_COLS).eq("id", r.conversation_id).maybeSingle()
                    if (gone) return
                    if (data) upsertConversation(data as Conversation)
                }
                setConvId(r.conversation_id)
            } else if (r.person) setPerson(r.person)
        })
        return () => { gone = true }
    }, [id, db, upsertConversation])

    const back = () => openPerson(null)
    if (conversation) return <ContactInfo db={db} conversation={conversation} onBack={back} />
    return (
        <aside className="flex h-full flex-col bg-muted/30">
            <header className="flex items-center gap-3 border-b border-border/60 bg-card px-3 py-3">
                <Button variant="ghost" size="icon" className="h-8 w-8" onClick={back} aria-label="Back to group info"><ArrowLeft className="h-4 w-4" /></Button>
                <h2 className="text-sm font-semibold">Contact info</h2>
            </header>
            {person ? <Profile p={person} /> : (
                <div className="flex flex-1 items-center justify-center p-6 text-center text-sm text-muted-foreground">
                    {error ?? <Loader2 className="h-5 w-5 animate-spin" aria-label="Loading profile" />}
                </div>
            )}
        </aside>
    )
}

function Profile({ p }: { p: PersonProfile }) {
    const select = useInbox((s) => s.select)
    const upsertConversation = useInbox((s) => s.upsertConversation)
    const [photo, setPhoto] = useState(false)
    const [busy, setBusy] = useState(false)
    const phone = p.phone ? `+${p.phone}` : null
    const name = p.name || (p.push_name ? `~${p.push_name}` : phone) || "WhatsApp user"
    const bp = p.business_profile

    const message = async () => {
        setBusy(true)
        const r = await startInboxChatWith(p.chat_id, p.push_name, p.phone)
        setBusy(false)
        if (!r.ok) return toast.error(r.error)
        upsertConversation(r.conversation)
        select(r.conversation.id)
    }

    return (
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pb-6">
            <section className="flex flex-col items-center bg-card px-4 pb-5 pt-6 text-center">
                <button type="button" onClick={() => p.avatar_url && setPhoto(true)} className="rounded-full" aria-label="View profile photo">
                    <ContactAvatar c={{ id: p.chat_id, name: p.name, phone: p.phone, push_name: p.push_name, custom_name: null, avatar_url: p.avatar_url }} size={160} />
                </button>
                <p className="mt-4 flex items-center gap-1.5 text-lg font-semibold">
                    {name}
                    {p.is_business && <BadgeCheck className="h-4 w-4 text-[#25D366]" aria-label="Business account" />}
                </p>
                {phone && phone !== name && <p className="mt-0.5 text-sm text-muted-foreground">{phone}</p>}
                {p.name && p.push_name && p.push_name !== p.name && <p className="mt-0.5 text-xs text-muted-foreground">~{p.push_name}</p>}
                {!phone && <p className="mt-0.5 text-xs text-muted-foreground">Number hidden by WhatsApp</p>}
                <div className="mt-4 flex gap-2">
                    {!p.is_self && (
                        <Chip label="Message" onClick={message} disabled={busy}>
                            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageSquare className="h-4 w-4" />}
                        </Chip>
                    )}
                    {phone && <Chip label="Copy" onClick={() => navigator.clipboard.writeText(phone).then(() => toast.success("Number copied"))}><Copy className="h-4 w-4" /></Chip>}
                </div>
            </section>

            <section className="space-y-3 bg-card px-5 py-4">
                <div>
                    <p className="text-xs text-muted-foreground">About{p.about && p.about_set_at ? ` · ${dayLabel(p.about_set_at)}` : ""}</p>
                    <p className="mt-0.5 whitespace-pre-wrap text-sm">{p.about || <span className="text-muted-foreground">Hidden or not set</span>}</p>
                </div>
                {p.is_business && (
                    <div className="space-y-2 border-t border-border/60 pt-3 text-sm">
                        <p className="flex items-center gap-2 text-xs font-medium text-[#128C7E] dark:text-[#25D366]"><Briefcase className="h-3.5 w-3.5" />Business account{bp?.categories?.length ? ` · ${bp.categories.join(", ")}` : ""}</p>
                        {bp?.description && <p className="whitespace-pre-wrap text-sm">{bp.description}</p>}
                        {bp?.address && <Line icon={MapPin}>{bp.address}</Line>}
                        {bp?.email && <Line icon={Mail}><a href={`mailto:${bp.email}`} className="text-sky-600 hover:underline dark:text-sky-400">{bp.email}</a></Line>}
                        {bp?.websites?.map((w) => (
                            <Line key={w} icon={Globe}><a href={w.startsWith("http") ? w : `https://${w}`} target="_blank" rel="noopener noreferrer" className="break-all text-sky-600 hover:underline dark:text-sky-400">{w}</a></Line>
                        ))}
                    </div>
                )}
            </section>

            <section className="bg-card px-5 py-4">
                <p className="mb-2 flex items-center gap-2 text-sm"><Users className="h-4 w-4 text-muted-foreground" />Groups in common<span className="ml-auto text-xs text-muted-foreground">{p.common_groups.length || ""}</span></p>
                {p.common_groups.length ? (
                    <ul className="space-y-1">
                        {p.common_groups.map((g) => (
                            <li key={g.id} className="flex items-center gap-3 rounded-md px-2 py-1.5">
                                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-muted"><Users className="h-4 w-4 text-muted-foreground" /></span>
                                <span className="min-w-0 flex-1 truncate text-sm">{g.name}</span>
                                {g.participants ? <span className="text-[10px] text-muted-foreground">{g.participants} members</span> : null}
                            </li>
                        ))}
                    </ul>
                ) : <p className="py-3 text-center text-xs text-muted-foreground">No groups in common</p>}
            </section>

            <Dialog open={photo} onOpenChange={setPhoto}>
                <DialogContent className="max-w-lg border-0 bg-black/95 p-3">
                    <DialogTitle className="sr-only">Profile photo of {name}</DialogTitle>
                    {p.avatar_url && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.avatar_url} alt="" className="mx-auto max-h-[75vh] w-full rounded object-contain" />
                    )}
                </DialogContent>
            </Dialog>
        </div>
    )
}

function Chip({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
    return (
        <button type="button" onClick={onClick} disabled={disabled} className="flex w-20 flex-col items-center gap-1 rounded-lg border border-border/60 py-2 text-[11px] text-[#128C7E] transition-colors hover:bg-muted/60 disabled:opacity-60 dark:text-[#25D366]">
            {children}{label}
        </button>
    )
}

function Line({ icon: Icon, children }: { icon: typeof MapPin; children: React.ReactNode }) {
    return <p className="flex items-start gap-2 text-xs"><Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" /><span className="min-w-0">{children}</span></p>
}
