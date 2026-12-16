"use client"

import { useEffect, useState } from "react"

const utc = (iso: string) => new Date(iso).toISOString().replace("T", " ").slice(0, 16) + " UTC"

/**
 * A timestamp in the viewer's own time zone. The server cannot know it, so the server-rendered text is the same fixed
 * UTC string the browser starts with (no hydration mismatch); once mounted it switches to local time.
 */
export function LocalTime({ iso }: { iso: string }) {
    const [text, setText] = useState(() => utc(iso))
    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- switches to the viewer's time zone after hydration
        setText(new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }))
    }, [iso])
    return <time dateTime={iso} suppressHydrationWarning>{text}</time>
}
