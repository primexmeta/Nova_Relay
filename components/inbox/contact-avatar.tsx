"use client"

import { useState } from "react"
import { Users } from "lucide-react"
import { refreshInboxContact } from "@/app/inbox-actions"
import { initialsOf, type Conversation } from "@/lib/inbox/types"
import { useInbox } from "./store"

// photos already re-fetched after failing to load, so a dead link is retried once per page view
const retried = new Set<string>()

/** The contact's WhatsApp photo; their initials (or the number's last digits) when there is none or it fails to load, and then a fresh copy is fetched. */
export function ContactAvatar({ c, size = 40 }: { c: Pick<Conversation, "id" | "name" | "phone" | "push_name" | "custom_name" | "avatar_url"> & Partial<Pick<Conversation, "is_group">>; size?: number }) {
    // the photo URL that failed to load; a new URL gets a fresh try
    const [brokenUrl, setBrokenUrl] = useState<string | null>(null)
    const broken = !!c.avatar_url && brokenUrl === c.avatar_url
    const upsertConversation = useInbox((s) => s.upsertConversation)
    const onError = () => {
        setBrokenUrl(c.avatar_url ?? null)
        // the stored copy is gone or changed: fetch the current photo from WhatsApp (the new URL arrives live)
        if (c.id && !retried.has(c.id)) {
            retried.add(c.id)
            refreshInboxContact(c.id, true).then((r) => { if (r.ok && r.conversation) upsertConversation(r.conversation) })
        }
    }
    const style = { width: size, height: size, fontSize: Math.round(size * 0.36) }
    if (c.avatar_url && !broken) {
        return (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={c.avatar_url} alt="" style={style} loading="lazy" onError={onError}
                className="shrink-0 rounded-full bg-muted object-cover" />
        )
    }
    return (
        <span style={style} className="flex shrink-0 items-center justify-center rounded-full bg-emerald-100 font-semibold text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200">
            {c.is_group ? <Users style={{ width: size * 0.45, height: size * 0.45 }} /> : initialsOf(c)}
        </span>
    )
}
