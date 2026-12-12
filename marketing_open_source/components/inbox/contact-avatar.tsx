"use client"

import { useEffect, useState } from "react"
import { initialsOf, type Conversation } from "@/lib/inbox/types"

/** The contact's WhatsApp photo; their initials (or the number's last digits) when there is none or it fails to load. */
export function ContactAvatar({ c, size = 40 }: { c: Pick<Conversation, "name" | "phone" | "push_name" | "custom_name" | "avatar_url">; size?: number }) {
    const [broken, setBroken] = useState(false)
    useEffect(() => { setBroken(false) }, [c.avatar_url])
    const style = { width: size, height: size, fontSize: Math.round(size * 0.36) }
    if (c.avatar_url && !broken) {
        return (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={c.avatar_url} alt="" style={style} loading="lazy" onError={() => setBroken(true)}
                className="shrink-0 rounded-full bg-muted object-cover" />
        )
    }
    return (
        <span style={style} className="flex shrink-0 items-center justify-center rounded-full bg-emerald-100 font-semibold text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200">
            {initialsOf(c)}
        </span>
    )
}
