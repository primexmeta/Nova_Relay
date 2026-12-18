"use server"

// Bot replies for one chat, from the Inbox: see server/data/src/chatAi/chatAi.ts.

import { requireOwner } from "@/lib/require-user"
import { getChatAi, setChatAi, type ChatAi } from "@/server/data/src/chatAi/chatAi"

export async function getChatAiAction(phoneOrChat: string): Promise<ChatAi | null> {
    await requireOwner()
    return getChatAi(phoneOrChat)
}

/** on: bot replies on (also ends a pause). off: off for this chat until turned back on. */
export async function setChatAiAction(phoneOrChat: string, on: boolean): Promise<ChatAi | null> {
    await requireOwner()
    return setChatAi(phoneOrChat, on)
}
