"use client"

// The AI assistant: a button in the top bar opens a panel on the right of every dashboard page. The owner asks about
// campaigns, chats and contacts or asks for something to be done; anything that sends or changes something shows as a
// card to approve or decline first. The server side is server/assistant (POST /api/assistant/...).

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"
import Link from "next/link"
import { notifyDataChanged } from "@/components/data-refresh"
import { ArrowUp, Check, CircleSlash, Loader2, PanelRight, PictureInPicture2, Plus, Sparkles, TriangleAlert, X } from "lucide-react"

type Item = { kind: "text"; text: string } | { kind: "tool"; name: string; title: string; status: "done" | "error" | "declined" }
type Pending = { id: string; name: string; title: string; level: "read" | "create" | "edit" | "delete"; input: Record<string, unknown> }
type Reply = { conversationId: string; items: Item[]; pending: Pending[]; error?: { code: string; message: string } }
type Entry =
    | { role: "user"; text: string }
    | { role: "assistant"; items: Item[] }
    | { role: "pending"; actions: Pending[]; decided?: Record<string, boolean> }
    | { role: "error"; code: string; text: string }

const SAVE_KEY = "nova-assistant"
const DOCK_KEY = "nova-assistant-docked"
const OPEN_KEY = "nova-assistant-open"
const SUGGESTIONS = [
    "How are things going this month?",
    "How did my last campaign do?",
    "Who is waiting for a reply?",
    "Any new leads or bookings?",
]

const post = async (path: string, body: unknown): Promise<Reply> => {
    const r = await fetch(`/api/assistant/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    if (r.status === 401) return { conversationId: "", items: [], pending: [], error: { code: "signed_out", message: "You were signed out. Reload the page and sign in." } }
    if (!r.ok) return { conversationId: "", items: [], pending: [], error: { code: "http", message: r.status === 429 ? "Too many requests. Wait a minute." : `The assistant answered ${r.status}.` } }
    return r.json()
}

/** The top bar's button and the panel it opens (Ctrl/Cmd + J too). */
export function AssistantLauncher() {
    const [open, setOpen] = useState(false)
    const [mounted, setMounted] = useState(false)
    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- the panel is portalled to <body>, which exists only in the browser
        setMounted(true)
        // a docked panel stays open across reloads in this tab
        try { if (localStorage.getItem(DOCK_KEY) === "1" && sessionStorage.getItem(OPEN_KEY) === "1") setOpen(true) } catch { /* private mode */ }
        const key = (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") { e.preventDefault(); setOpen((o) => !o) }
        }
        window.addEventListener("keydown", key)
        return () => window.removeEventListener("keydown", key)
    }, [])
    useEffect(() => {
        try { sessionStorage.setItem(OPEN_KEY, open ? "1" : "0") } catch { /* private mode */ }
    }, [open])
    return (
        <>
            <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="nova-assistant"
                title="AI assistant (Ctrl+J)"
                className={`flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-colors ${open
                    ? "border-[#4395F9]/40 bg-[#4395F9]/10 text-[#1D5FD6] dark:text-[#8bbcff]"
                    : "border-border bg-card text-foreground hover:border-[#4395F9]/40 hover:bg-[#4395F9]/5"}`}>
                <Sparkles className="h-4 w-4 text-[#4395F9]" />
                <span className="hidden sm:inline">Ask AI</span>
            </button>
            {mounted && createPortal(<AssistantPanel open={open} onClose={() => setOpen(false)} />, document.body)}
        </>
    )
}

function AssistantPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
    const [entries, setEntries] = useState<Entry[]>([])
    const [conversationId, setConversationId] = useState<string | undefined>()
    const [busy, setBusy] = useState(false)
    const [text, setText] = useState("")
    const [status, setStatus] = useState<{ ready: boolean; model?: string; provider?: string } | null>(null)
    const scroller = useRef<HTMLDivElement>(null)
    const input = useRef<HTMLTextAreaElement>(null)
    // docked: on wide screens the page makes room for the panel instead of sitting under it (kept in this browser)
    const [docked, setDocked] = useState(false)
    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is read once, in the browser
        try { setDocked(localStorage.getItem(DOCK_KEY) === "1") } catch { /* private mode */ }
    }, [])
    const toggleDock = () => setDocked((d) => {
        try { localStorage.setItem(DOCK_KEY, d ? "0" : "1") } catch { /* private mode */ }
        return !d
    })
    useEffect(() => {
        const html = document.documentElement
        if (open && docked) html.dataset.assistant = "docked"
        else delete html.dataset.assistant
        return () => { delete html.dataset.assistant }
    }, [open, docked])

    // the conversation survives page changes and reloads in this tab
    useEffect(() => {
        try {
            const saved = JSON.parse(sessionStorage.getItem(SAVE_KEY) ?? "null") as { id?: string; entries?: Entry[] } | null
            // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage is read once, in the browser
            if (saved?.entries) { setEntries(saved.entries); setConversationId(saved.id) }
        } catch { /* nothing saved */ }
    }, [])
    useEffect(() => {
        try { sessionStorage.setItem(SAVE_KEY, JSON.stringify({ id: conversationId, entries: entries.slice(-80) })) } catch { /* full */ }
    }, [entries, conversationId])

    useEffect(() => {
        if (!open) return
        fetch("/api/assistant/status").then((r) => (r.ok ? r.json() : null)).then(setStatus).catch(() => setStatus(null))
        setTimeout(() => input.current?.focus(), 150)
        const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose() }
        window.addEventListener("keydown", esc)
        return () => window.removeEventListener("keydown", esc)
    }, [open, onClose])

    useEffect(() => {
        const el = scroller.current
        if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" })
    }, [entries, busy])

    const take = useCallback((r: Reply) => {
        if (r.conversationId) setConversationId(r.conversationId)
        setEntries((prev) => {
            const next = [...prev]
            if (r.items.length) next.push({ role: "assistant", items: r.items })
            if (r.pending.length) next.push({ role: "pending", actions: r.pending })
            if (r.error) next.push({ role: "error", code: r.error.code, text: r.error.message })
            return next
        })
    }, [])

    const send = async (message: string) => {
        const m = message.trim()
        if (!m || busy) return
        setText("")
        // an action still waiting is declined by the server when a new message comes: show it
        setEntries((prev) => [...prev.map((e) => (e.role === "pending" && !e.decided ? { ...e, decided: Object.fromEntries(e.actions.map((a) => [a.id, false])) } : e)), { role: "user", text: m }])
        setBusy(true)
        try { take(await post("chat", { conversationId, message: m })) }
        catch { take({ conversationId: "", items: [], pending: [], error: { code: "network", message: "Could not reach the server." } }) }
        finally { setBusy(false); input.current?.focus() }
    }

    const decide = async (index: number, decided: Record<string, boolean>) => {
        const entry = entries[index]
        if (entry?.role !== "pending" || !conversationId) return
        setEntries((prev) => prev.map((e, i) => (i === index && e.role === "pending" ? { ...e, decided } : e)))
        if (entry.actions.some((a) => decided[a.id] === undefined)) return // more cards to answer
        setBusy(true)
        const approve = entry.actions.filter((a) => decided[a.id]).map((a) => a.id)
        try { take(await post("decide", { conversationId, approve })) }
        catch { take({ conversationId: "", items: [], pending: [], error: { code: "network", message: "Could not reach the server." } }) }
        finally {
            setBusy(false)
            // an approved action changed something: show it on the page behind the panel without a reload
            if (approve.length) notifyDataChanged()
        }
    }

    const reset = () => {
        if (conversationId) void post("reset", { conversationId }).catch(() => undefined)
        setEntries([]); setConversationId(undefined); setText("")
        input.current?.focus()
    }

    const noAi = status && !status.ready

    return (
        <>
            {/* a light veil on small screens, where the panel covers the page */}
            <div onClick={onClose} aria-hidden
                className={`fixed inset-0 z-[60] bg-black/20 transition-opacity lg:hidden ${open ? "opacity-100" : "pointer-events-none opacity-0"}`} />
            <aside id="nova-assistant" aria-label="AI assistant" aria-hidden={!open} inert={!open}
                className={`fixed right-0 top-0 z-[61] flex h-dvh w-full flex-col border-l border-border bg-card transition-transform ${docked ? "shadow-2xl lg:shadow-none" : "shadow-2xl"} duration-200 ease-out sm:w-[420px] ${open ? "translate-x-0" : "translate-x-full"}`}>
                <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border px-4">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#4395F9] to-[#128C7E] text-white">
                        <Sparkles className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold leading-tight">AI assistant</p>
                        <p className="truncate text-[11px] text-muted-foreground">
                            {status?.ready ? `${status.provider} · ${status.model}` : "Asks before it sends or changes anything"}
                        </p>
                    </div>
                    <button type="button" onClick={toggleDock} aria-pressed={docked}
                        title={docked ? "Float over the page" : "Dock beside the page"} aria-label={docked ? "Float the assistant over the page" : "Dock the assistant beside the page"}
                        className="hidden h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground lg:flex">
                        {docked ? <PictureInPicture2 className="h-4 w-4" /> : <PanelRight className="h-4 w-4" />}
                    </button>
                    <button type="button" onClick={reset} title="New chat" aria-label="New chat"
                        className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground">
                        <Plus className="h-4 w-4" />
                    </button>
                    <button type="button" onClick={onClose} title="Close (Esc)" aria-label="Close the assistant"
                        className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground">
                        <X className="h-4 w-4" />
                    </button>
                </header>

                <div ref={scroller} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4" aria-live="polite">
                    {entries.length === 0 && (
                        <div className="pt-6">
                            <p className="text-base font-semibold">Hi! What can I do for you?</p>
                            <p className="mt-1 text-sm text-muted-foreground">
                                Ask about your campaigns, chats, contacts and automations, or ask me to send a message, set up an audience or schedule a campaign. I show you exactly what I&apos;m about to do and wait for your OK.
                            </p>
                            {noAi ? <NoAi /> : (
                                <div className="mt-5 flex flex-col items-start gap-2">
                                    {SUGGESTIONS.map((s) => (
                                        <button key={s} type="button" onClick={() => void send(s)} disabled={busy}
                                            className="rounded-full border border-border bg-background px-3 py-1.5 text-left text-[13px] hover:border-[#4395F9]/50 hover:bg-[#4395F9]/5">
                                            {s}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {entries.map((e, i) => {
                        if (e.role === "user") return (
                            <div key={i} className="flex justify-end">
                                <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-[#128C7E] px-3.5 py-2 text-sm text-white">{e.text}</div>
                            </div>
                        )
                        if (e.role === "assistant") return (
                            <div key={i} className="space-y-2">
                                {e.items.map((it, j) => it.kind === "tool" ? <ToolLine key={j} item={it} /> : <Markdown key={j} text={it.text} />)}
                            </div>
                        )
                        if (e.role === "pending") return (
                            <div key={i} className="space-y-2">
                                {e.actions.map((a) => (
                                    <ActionCard key={a.id} action={a} decision={e.decided?.[a.id]} disabled={busy}
                                        onDecide={(yes) => void decide(i, { ...(e.decided ?? {}), [a.id]: yes })} />
                                ))}
                            </div>
                        )
                        return (
                            <div key={i} className="flex gap-2 rounded-lg border border-amber-300/60 bg-amber-50 px-3 py-2 text-[13px] text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                                <div>
                                    {e.text}
                                    {e.code === "no_ai" && <> <Link href="/ai-settings" className="font-medium underline" onClick={onClose}>Open the AI page</Link></>}
                                </div>
                            </div>
                        )
                    })}

                    {busy && (
                        <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
                            <Loader2 className="h-4 w-4 animate-spin text-[#4395F9]" /> Working on it…
                        </div>
                    )}
                </div>

                <form onSubmit={(ev) => { ev.preventDefault(); void send(text) }} className="shrink-0 border-t border-border p-3">
                    <div className="flex items-end gap-2 rounded-2xl border border-border bg-background px-3 py-2 focus-within:border-[#4395F9]/60 focus-within:ring-2 focus-within:ring-[#4395F9]/15">
                        <textarea ref={input} value={text} rows={1} maxLength={8000} placeholder={noAi ? "Set up AI on the AI page first" : "Ask anything, or tell me what to do…"}
                            onChange={(ev) => { setText(ev.target.value); ev.target.style.height = "auto"; ev.target.style.height = `${Math.min(160, ev.target.scrollHeight)}px` }}
                            onKeyDown={(ev) => { if (ev.key === "Enter" && !ev.shiftKey && !ev.nativeEvent.isComposing) { ev.preventDefault(); void send(text) } }}
                            className="max-h-40 min-h-[24px] flex-1 resize-none border-0 bg-transparent py-0.5 text-sm shadow-none outline-none ring-0 placeholder:text-muted-foreground focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0" />
                        <button type="submit" disabled={busy || !text.trim()} aria-label="Send"
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#128C7E] text-white transition-opacity disabled:opacity-40">
                            <ArrowUp className="h-4 w-4" />
                        </button>
                    </div>
                    <p className="mt-1.5 px-1 text-[11px] text-muted-foreground">Enter to send · Shift+Enter for a new line · AI can make mistakes: check before you approve.</p>
                </form>
            </aside>
        </>
    )
}

function NoAi() {
    return (
        <div className="mt-5 rounded-xl border border-border bg-secondary/60 p-4 text-sm">
            <p className="font-medium">Connect an AI model first</p>
            <p className="mt-1 text-muted-foreground">Add a key for Claude, OpenAI, Gemini or another provider on the AI page. The assistant uses the main model.</p>
            <Link href="/ai-settings" className="mt-3 inline-flex rounded-md bg-[#128C7E] px-3 py-1.5 text-[13px] font-medium text-white hover:bg-[#075E54]">Open the AI page</Link>
        </div>
    )
}

function ToolLine({ item }: { item: Extract<Item, { kind: "tool" }> }) {
    const icon = item.status === "done" ? <Check className="h-3.5 w-3.5 text-[#128C7E]" />
        : item.status === "declined" ? <CircleSlash className="h-3.5 w-3.5" /> : <TriangleAlert className="h-3.5 w-3.5 text-amber-600" />
    const verb = item.status === "declined" ? "Declined" : item.status === "error" ? "Failed" : "Checked"
    return (
        <div className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
            {icon}<span>{verb}: {item.title}</span>
        </div>
    )
}

const LABELS: Record<string, string> = {
    phoneNumber: "To", phone: "Phone", message: "Message", message_body: "Message", name: "Name", conversation_id: "Chat",
    audience_id: "Audience", template_id: "Template", campaign_id: "Campaign", scheduled_at: "When", status: "Status", enabled: "On",
}
const labelOf = (k: string) => LABELS[k] ?? k.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase())
const scalar = (v: unknown): string => (v === null || v === undefined || v === "" ? "–" : typeof v === "boolean" ? (v ? "Yes" : "No") : String(v))
/** Settings and flows read as an indented list ("Ask name: What's your name?"), not JSON. */
const outline = (v: unknown, depth = 0): string => {
    const pad = "  ".repeat(depth)
    if (Array.isArray(v)) {
        if (!v.length) return `${pad}(none)`
        return v.map((x) => (x && typeof x === "object" ? `${pad}-\n${outline(x, depth + 1)}` : `${pad}- ${scalar(x)}`)).join("\n")
    }
    if (v && typeof v === "object") {
        const entries = Object.entries(v as Record<string, unknown>)
        if (!entries.length) return `${pad}(none)`
        return entries.map(([k, x]) => (x && typeof x === "object" ? `${pad}${labelOf(k)}:\n${outline(x, depth + 1)}` : `${pad}${labelOf(k)}: ${scalar(x)}`)).join("\n")
    }
    return `${pad}${scalar(v)}`
}
const valueOf = (v: unknown): string => (v && typeof v === "object" ? outline(v) : scalar(v))

/** What the assistant wants to do, in full, with Approve and Decline. */
function ActionCard({ action, decision, disabled, onDecide }: { action: Pending; decision?: boolean; disabled: boolean; onDecide: (yes: boolean) => void }) {
    const text = (action.input.message ?? action.input.message_body ?? action.input.body) as string | undefined
    const rest = Object.entries(action.input).filter(([k]) => !(typeof text === "string" && ["message", "message_body", "body"].includes(k)))
    const danger = action.level === "delete"
    return (
        <div className={`overflow-hidden rounded-xl border ${decision === undefined ? (danger ? "border-destructive/50 shadow-sm" : "border-[#4395F9]/40 shadow-sm") : "border-border opacity-75"}`}>
            <div className={`flex items-center gap-2 border-b border-border px-3 py-2 ${danger ? "bg-destructive/5" : "bg-[#4395F9]/5"}`}>
                <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${danger ? "bg-destructive/15 text-destructive" : "bg-[#4395F9]/15 text-[#1D5FD6] dark:text-[#8bbcff]"}`}>
                    {danger ? "Delete" : action.level === "create" ? "Create / send" : "Change"}
                </span>
                <span className="text-[13px] font-semibold">{action.title}</span>
            </div>
            <div className="space-y-2 px-3 py-2.5 text-[13px]">
                {rest.length > 0 && (
                    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                        {rest.map(([k, v]) => (
                            <div key={k} className="contents">
                                <dt className="text-muted-foreground">{labelOf(k)}</dt>
                                <dd className={`whitespace-pre-wrap break-words font-medium ${v && typeof v === "object" ? "max-h-64 overflow-y-auto rounded-md bg-secondary/60 px-2 py-1.5 text-[12px] font-normal leading-relaxed" : ""}`}>{valueOf(v)}</dd>
                            </div>
                        ))}
                    </dl>
                )}
                {typeof text === "string" && (
                    <div className="whitespace-pre-wrap break-words rounded-lg rounded-tr-sm bg-[#d9fdd3] px-3 py-2 text-[#111b21] dark:bg-[#005c4b] dark:text-[#e9edef]">{text}</div>
                )}
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-border px-3 py-2">
                {decision === undefined ? (
                    <>
                        <button type="button" disabled={disabled} onClick={() => onDecide(false)}
                            className="rounded-md border border-border px-3 py-1.5 text-[13px] font-medium hover:bg-secondary disabled:opacity-50">Decline</button>
                        <button type="button" disabled={disabled} onClick={() => onDecide(true)}
                            className={`rounded-md px-3 py-1.5 text-[13px] font-medium text-white disabled:opacity-50 ${danger ? "bg-destructive hover:bg-destructive/90" : "bg-[#128C7E] hover:bg-[#075E54]"}`}>{danger ? "Delete" : "Approve"}</button>
                    </>
                ) : (
                    <span className={`flex items-center gap-1 text-[12px] font-medium ${decision ? "text-[#128C7E]" : "text-muted-foreground"}`}>
                        {decision ? <><Check className="h-3.5 w-3.5" /> Approved</> : <><CircleSlash className="h-3.5 w-3.5" /> Declined</>}
                    </span>
                )}
            </div>
        </div>
    )
}

// ---- a small Markdown renderer: paragraphs, lists, tables, **bold**, *italic*, `code`. Builds React elements, no HTML.

const inline = (s: string): ReactNode[] => {
    const out: ReactNode[] = []
    const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)/g
    let last = 0
    let m: RegExpExecArray | null
    while ((m = re.exec(s))) {
        if (m.index > last) out.push(s.slice(last, m.index))
        const t = m[0]
        if (t.startsWith("**")) out.push(<strong key={m.index}>{t.slice(2, -2)}</strong>)
        else if (t.startsWith("`")) out.push(<code key={m.index} className="rounded bg-secondary px-1 py-0.5 text-[12px]">{t.slice(1, -1)}</code>)
        else out.push(<em key={m.index}>{t.slice(1, -1)}</em>)
        last = m.index + t.length
    }
    if (last < s.length) out.push(s.slice(last))
    return out
}

const cells = (row: string) => row.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim())

export function Markdown({ text }: { text: string }) {
    const lines = text.replace(/\r\n/g, "\n").split("\n")
    const blocks: ReactNode[] = []
    let i = 0
    while (i < lines.length) {
        const line = lines[i]!
        if (!line.trim()) { i++; continue }
        if (/^\s*\|.*\|\s*$/.test(line) && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1] ?? "")) {
            const head = cells(line)
            const rows: string[][] = []
            i += 2
            while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i]!)) rows.push(cells(lines[i++]!))
            blocks.push(
                <div key={i} className="overflow-x-auto rounded-lg border border-border">
                    <table className="w-full text-[12.5px]">
                        <thead className="bg-secondary/70"><tr>{head.map((h, j) => <th key={j} className={`px-2.5 py-1.5 font-semibold ${j ? "text-center" : "text-left"}`}>{inline(h)}</th>)}</tr></thead>
                        <tbody>{rows.map((r, k) => <tr key={k} className="border-t border-border">{r.map((c, j) => <td key={j} className={`px-2.5 py-1.5 ${j ? "text-center" : "text-left"}`}>{inline(c)}</td>)}</tr>)}</tbody>
                    </table>
                </div>,
            )
            continue
        }
        const bullet = /^\s*[-*•]\s+/
        const numbered = /^\s*\d+[.)]\s+/
        if (bullet.test(line) || numbered.test(line)) {
            const ordered = numbered.test(line)
            const re = ordered ? numbered : bullet
            const items: string[] = []
            while (i < lines.length && re.test(lines[i]!)) items.push(lines[i++]!.replace(re, ""))
            const List = ordered ? "ol" : "ul"
            blocks.push(<List key={i} className={`space-y-0.5 pl-5 ${ordered ? "list-decimal" : "list-disc"}`}>{items.map((t, k) => <li key={k}>{inline(t)}</li>)}</List>)
            continue
        }
        const h = /^#{1,4}\s+(.*)$/.exec(line)
        if (h) { blocks.push(<p key={i} className="font-semibold">{inline(h[1]!)}</p>); i++; continue }
        const para: string[] = []
        while (i < lines.length && lines[i]!.trim() && !bullet.test(lines[i]!) && !numbered.test(lines[i]!) && !/^\s*\|/.test(lines[i]!) && !/^#{1,4}\s/.test(lines[i]!)) para.push(lines[i++]!)
        blocks.push(<p key={i} className="whitespace-pre-wrap">{para.map((p, k) => <span key={k}>{k > 0 && "\n"}{inline(p)}</span>)}</p>)
    }
    return <div className="space-y-2 break-words text-sm leading-relaxed">{blocks}</div>
}
