"use client"

import { useState } from "react"
import { toast } from "sonner"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { inboxChatAction, setInboxBlocked, updateInboxConversation, type ChatAction } from "@/app/inbox-actions"
import { displayName, type Conversation } from "@/lib/inbox/types"
import { useInbox } from "./store"

export const MUTE_CHOICES = [
    { hours: 8, label: "8 hours" },
    { hours: 168, label: "1 week" },
    { hours: 0, label: "Always" },
]

type Confirm = "clear" | "delete" | "block" | "mute" | "rename" | null

/**
 * Chat options shared by the chat header menu and the Contact info panel: everything is done on WhatsApp itself
 * and mirrored here. `dialogs` must be rendered once wherever the hook is used.
 */
export function useChatOptions(conversation: Conversation) {
    const upsertConversation = useInbox((s) => s.upsertConversation)
    const removeConversation = useInbox((s) => s.removeConversation)
    const clearMessages = useInbox((s) => s.clearMessages)
    const select = useInbox((s) => s.select)
    const [confirm, setConfirm] = useState<Confirm>(null)
    const [busy, setBusy] = useState(false)
    const [muteHours, setMuteHours] = useState(8)
    const [name, setName] = useState(conversation.custom_name ?? "")

    const DONE: Partial<Record<ChatAction, string>> = {
        pin: "Chat pinned", unpin: "Chat unpinned", archive: "Chat archived", unarchive: "Chat unarchived",
        mute: "Notifications muted", unmute: "Notifications on", mark_unread: "Marked as unread", clear: "Chat cleared", delete: "Chat deleted",
    }

    const run = async (action: ChatAction, hours?: number) => {
        setBusy(true)
        const r = await inboxChatAction(conversation.id, action, hours)
        setBusy(false)
        if (!r.ok) { toast.error(r.error); return false }
        // marking the open chat unread closes it, as on the phone (otherwise it would be read again at once)
        if (action === "mark_unread" && useInbox.getState().selectedId === conversation.id) select(null)
        if (r.deleted) removeConversation(r.deleted)
        else if (r.conversation) upsertConversation(r.conversation)
        if (r.cleared) clearMessages(conversation.id)
        toast.success(DONE[action] ?? "Done")
        setConfirm(null)
        return true
    }

    const setBlocked = async (blocked: boolean) => {
        setBusy(true)
        const r = await setInboxBlocked(conversation.id, blocked)
        setBusy(false)
        if (!r.ok) { toast.error(r.error); return }
        upsertConversation(r.conversation)
        setConfirm(null)
        toast.success(blocked ? `${displayName(conversation)} blocked` : "Contact unblocked")
    }

    const toggleStatus = async () => {
        const status = conversation.status === "closed" ? "open" : "closed"
        const r = await updateInboxConversation(conversation.id, { status })
        if (!r.ok) { toast.error(r.error); return }
        upsertConversation(r.conversation)
        toast.success(status === "closed" ? "Chat closed" : "Chat reopened")
    }

    const saveName = async () => {
        setBusy(true)
        const r = await updateInboxConversation(conversation.id, { name: name.trim() })
        setBusy(false)
        if (!r.ok) { toast.error(r.error); return }
        upsertConversation(r.conversation)
        setConfirm(null)
        toast.success(name.trim() ? "Name saved" : "Your name removed; WhatsApp's name shows again")
    }

    const who = displayName(conversation)
    const dialogs = (
        <>
            <AlertDialog open={confirm === "clear" || confirm === "delete" || confirm === "block"} onOpenChange={(v) => !v && setConfirm(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {confirm === "clear" ? `Clear this chat?` : confirm === "delete" ? `Delete chat with ${who}?` : `Block ${who}?`}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {confirm === "clear" && "All messages in this chat are removed here and on your phone. The chat itself stays."}
                            {confirm === "delete" && "The chat and its messages are removed here and on your phone. It comes back if they message you again."}
                            {confirm === "block" && "They won't be able to message your WhatsApp number and you can't send to them until you unblock. This is done on WhatsApp itself."}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction disabled={busy} className="bg-red-600 text-white hover:bg-red-700"
                            onClick={(e) => { e.preventDefault(); if (confirm === "block") setBlocked(true); else run(confirm as ChatAction) }}>
                            {busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                            {confirm === "clear" ? "Clear chat" : confirm === "delete" ? "Delete chat" : "Block"}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <Dialog open={confirm === "mute"} onOpenChange={(v) => !v && setConfirm(null)}>
                <DialogContent className="sm:max-w-sm">
                    <DialogHeader>
                        <DialogTitle>Mute notifications</DialogTitle>
                        <DialogDescription>Your phone won&apos;t notify you about messages from {who}. They aren&apos;t told.</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-1">
                        {MUTE_CHOICES.map((c) => (
                            <label key={c.hours} className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-sm hover:bg-muted/60">
                                <input type="radio" name="mute" checked={muteHours === c.hours} onChange={() => setMuteHours(c.hours)} className="h-4 w-4 accent-[#128C7E]" />
                                {c.label}
                            </label>
                        ))}
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setConfirm(null)}>Cancel</Button>
                        <Button onClick={() => run("mute", muteHours)} disabled={busy}>{busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}Mute</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={confirm === "rename"} onOpenChange={(v) => !v && setConfirm(null)}>
                <DialogContent className="sm:max-w-sm">
                    <DialogHeader>
                        <DialogTitle>Rename contact</DialogTitle>
                        <DialogDescription>
                            Only you see this name, and WhatsApp never overwrites it. Leave it empty to show {conversation.name ? `“${conversation.name}” from your phone` : conversation.push_name ? `their WhatsApp name “${conversation.push_name}”` : "their number"} again.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-1">
                        <Label className="text-xs">Name</Label>
                        <Input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") saveName() }} maxLength={120} autoFocus className="h-9 text-sm" placeholder={conversation.name ?? conversation.push_name ?? ""} />
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setConfirm(null)}>Cancel</Button>
                        <Button onClick={saveName} disabled={busy}>{busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}Save</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    )

    return {
        busy,
        run,
        toggleStatus,
        unblock: () => setBlocked(false),
        askClear: () => setConfirm("clear"),
        askDelete: () => setConfirm("delete"),
        askBlock: () => setConfirm("block"),
        askMute: () => { setMuteHours(8); setConfirm("mute") },
        askRename: () => { setName(conversation.custom_name ?? ""); setConfirm("rename") },
        dialogs,
    }
}
