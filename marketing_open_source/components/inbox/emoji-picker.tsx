"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { Car, Clock, Flag, Lightbulb, Search, Smile, Trophy, Utensils, Leaf, Heart } from "lucide-react"

type EmojiData = {
    categories: { id: string; emojis: string[] }[]
    emojis: Record<string, { id: string; name: string; keywords: string[]; skins: { native: string }[] }>
}

const CATEGORY_ICON: Record<string, typeof Smile> = {
    people: Smile, nature: Leaf, foods: Utensils, activity: Trophy, places: Car, objects: Lightbulb, symbols: Heart, flags: Flag,
}
const RECENT_KEY = "inbox-recent-emoji"
const DEFAULT_RECENT = ["👍", "❤️", "😂", "😮", "😢", "🙏", "🎉", "🔥"]

let cache: EmojiData | null = null

/** Emoji panel for the composer: categories, search, recently used. The data loads the first time it opens. */
export function EmojiPicker({ onPick, onClose }: { onPick: (emoji: string) => void; onClose: () => void }) {
    const [data, setData] = useState<EmojiData | null>(cache)
    const [query, setQuery] = useState("")
    const [cat, setCat] = useState("recent")
    const [recent, setRecent] = useState<string[]>(DEFAULT_RECENT)
    const ref = useRef<HTMLDivElement>(null)

    useEffect(() => {
        if (!cache) import("@emoji-mart/data").then((m) => { cache = (m.default ?? m) as unknown as EmojiData; setData(cache) })
        try {
            const saved = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "null")
            // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is only readable after mount
            if (Array.isArray(saved) && saved.length) setRecent(saved)
        } catch { /* ignore */ }
    }, [])

    useEffect(() => {
        const down = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose() }
        const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose() }
        document.addEventListener("mousedown", down)
        document.addEventListener("keydown", key)
        return () => { document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key) }
    }, [onClose])

    const pick = (e: string) => {
        const next = [e, ...recent.filter((r) => r !== e)].slice(0, 24)
        setRecent(next)
        try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)) } catch { /* ignore */ }
        onPick(e)
    }

    const list = useMemo(() => {
        if (!data) return []
        const q = query.trim().toLowerCase()
        if (q) {
            return Object.values(data.emojis)
                .filter((e) => e.id.includes(q) || e.name.toLowerCase().includes(q) || e.keywords.some((k) => k.includes(q)))
                .slice(0, 120)
                .map((e) => e.skins[0]!.native)
        }
        if (cat === "recent") return recent
        return (data.categories.find((c) => c.id === cat)?.emojis ?? []).map((id) => data.emojis[id]?.skins[0]?.native).filter(Boolean) as string[]
    }, [data, query, cat, recent])

    return (
        <div ref={ref} className="absolute bottom-full left-0 z-30 mb-2 w-[320px] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-xl border border-border/60 bg-popover shadow-xl">
            <div className="flex items-center gap-0.5 border-b border-border/60 px-1.5 py-1">
                <TabButton active={cat === "recent" && !query} onClick={() => { setCat("recent"); setQuery("") }} label="Recent"><Clock className="h-4 w-4" /></TabButton>
                {(data?.categories ?? []).map((c) => {
                    const Icon = CATEGORY_ICON[c.id] ?? Smile
                    return <TabButton key={c.id} active={cat === c.id && !query} onClick={() => { setCat(c.id); setQuery("") }} label={c.id}><Icon className="h-4 w-4" /></TabButton>
                })}
            </div>
            <div className="relative px-2 pt-2">
                <Search className="pointer-events-none absolute left-4 top-1/2 mt-1 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search emoji" autoFocus
                    className="h-8 w-full rounded-md border border-border/60 bg-muted/40 pl-7 pr-2 text-xs outline-none focus:border-primary" />
            </div>
            <div className="grid h-60 grid-cols-8 content-start gap-0.5 overflow-y-auto p-2">
                {!data && cat !== "recent" ? <p className="col-span-8 p-4 text-center text-xs text-muted-foreground">Loading…</p> : null}
                {list.map((e, i) => (
                    <button key={`${e}-${i}`} type="button" onClick={() => pick(e)} className="flex h-9 w-9 items-center justify-center rounded-md text-xl hover:bg-muted">{e}</button>
                ))}
                {data && list.length === 0 && <p className="col-span-8 p-4 text-center text-xs text-muted-foreground">No emoji found</p>}
            </div>
        </div>
    )
}

function TabButton({ active, onClick, label, children }: { active: boolean; onClick: () => void; label: string; children: React.ReactNode }) {
    return (
        <button type="button" onClick={onClick} aria-label={label} title={label}
            className={`flex h-8 flex-1 items-center justify-center rounded-md transition-colors ${active ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground"}`}>
            {children}
        </button>
    )
}
