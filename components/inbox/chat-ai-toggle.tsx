"use client"

// Bot replies for the open chat: a pill in the chat header (AI on / paused / off, with a menu to change it) and a note
// above the message box while the bots are quiet. The bots pause on their own when you reply in a chat.

import { useCallback, useEffect, useState } from "react"
import { Bot, BotOff, Pause, Play } from "lucide-react"
import { toast } from "sonner"
import { getChatAiAction, setChatAiAction } from "@/app/chat-ai-actions"
import type { ChatAi } from "@/server/data/src/chatAi/chatAi"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"

const POLL_MS = 10_000

const until = (iso: string | null) => {
    if (!iso) return ""
    const d = new Date(iso)
    const sameDay = d.toDateString() === new Date().toDateString()
    return d.toLocaleString(undefined, sameDay ? { hour: "numeric", minute: "2-digit" } : { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })
}

/** The chat's bot state, refreshed every 10 s (a reply you send pauses it a few seconds later). */
export function useChatAi(key: string | null) {
    const [ai, setAi] = useState<ChatAi | null>(null)
    const load = useCallback(async () => {
        if (!key || document.visibilityState === "hidden") return
        setAi(await getChatAiAction(key).catch(() => null))
    }, [key])
    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- a new chat starts unknown, then loads
        setAi(null)
        void load()
        const t = setInterval(() => void load(), POLL_MS)
        return () => clearInterval(t)
    }, [load])
    const set = useCallback(
        async (on: boolean) => {
            if (!key) return
            const next = await setChatAiAction(key, on).catch(() => null)
            if (!next) return void toast.error("Could not change bot replies for this chat")
            setAi(next)
            toast.success(on ? "Bot replies are on for this chat" : "Bot replies are off for this chat")
        },
        [key],
    )
    return { ai, set, reload: load }
}

export function ChatAiPill({ chat }: { chat: ReturnType<typeof useChatAi> }) {
    const { ai, set } = chat
    if (!ai) return null
    const label = ai.state === "on" ? "AI on" : ai.state === "off" ? "AI off" : "AI paused"
    const Icon = ai.state === "on" ? Bot : ai.state === "off" ? BotOff : Pause
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <button
                    type="button"
                    className={cn(
                        "flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors",
                        ai.state === "on" && "border-[#25D366]/40 bg-[#25D366]/10 text-[#128C7E] hover:bg-[#25D366]/20 dark:text-[#25D366]",
                        ai.state === "paused" && "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200",
                        ai.state === "off" && "border-border bg-muted text-muted-foreground hover:bg-muted/80",
                    )}
                    title="Bot replies in this chat (AI, FAQ, flows and other automations)"
                    aria-label={`Bot replies: ${label}. Change`}
                >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{label}</span>
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72">
                <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                    {ai.state === "on" && "Bots (AI, FAQ, flows) answer this chat. They pause by themselves when you reply."}
                    {ai.state === "paused" && `Paused until ${until(ai.paused_until)}${ai.pause_reason ? `: ${ai.pause_reason.toLowerCase()}` : ""}.`}
                    {ai.state === "off" && "Bots stay quiet in this chat until you turn them back on."}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {ai.state !== "on" && (
                    <DropdownMenuItem onClick={() => void set(true)}>
                        <Play className="h-4 w-4" />
                        {ai.state === "paused" ? "Resume AI replies now" : "Turn AI replies on"}
                    </DropdownMenuItem>
                )}
                {ai.state !== "off" && (
                    <DropdownMenuItem onClick={() => void set(false)}>
                        <BotOff className="h-4 w-4" />
                        Turn AI replies off for this chat
                    </DropdownMenuItem>
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    )
}

/** Above the message box: why the bots are quiet, with a one-click way back; or, when on, a quick way to turn them off. */
export function ChatAiNote({ chat }: { chat: ReturnType<typeof useChatAi> }) {
    const { ai, set } = chat
    if (!ai) return null
    if (ai.state === "on") {
        return (
            <div className="flex items-center justify-end gap-2 px-4 pt-1 text-[11px] text-muted-foreground">
                <Bot className="h-3 w-3" />
                <span>AI replies are on here; your reply pauses them.</span>
                <button type="button" onClick={() => void set(false)} className="font-medium text-[#128C7E] hover:underline dark:text-[#25D366]">
                    Turn off for this chat
                </button>
            </div>
        )
    }
    return (
        <div className="flex items-center justify-center gap-2 border-t border-border/60 bg-amber-50 px-4 py-1.5 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
            {ai.state === "off" ? <BotOff className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            <span>
                {ai.state === "off"
                    ? "AI replies are off for this chat."
                    : `AI replies are paused until ${until(ai.paused_until)}${ai.pause_reason ? ` (${ai.pause_reason.toLowerCase()})` : ""}.`}
            </span>
            <button type="button" onClick={() => void set(true)} className="font-medium underline-offset-2 hover:underline">
                {ai.state === "off" ? "Turn on" : "Resume now"}
            </button>
        </div>
    )
}
