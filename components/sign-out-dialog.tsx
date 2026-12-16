"use client"

// "Sign out?" before signing out, from the sidebar and the top bar alike.

import { useState, useTransition, type ReactNode } from "react"
import { Loader2, LogOut } from "lucide-react"
import {
    AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader,
    AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { logout } from "@/lib/auth.actions"

/** With children: they open it. Without: controlled by `open` and `onOpenChange` (for a trigger inside a menu that closes). */
export function SignOutDialog({ children, open: openProp, onOpenChange }: { children?: ReactNode; open?: boolean; onOpenChange?: (open: boolean) => void }) {
    const [openState, setOpenState] = useState(false)
    const open = openProp ?? openState
    const setOpen = onOpenChange ?? setOpenState
    const [pending, start] = useTransition()
    return (
        <AlertDialog open={open} onOpenChange={(o) => { if (!pending) setOpen(o) }}>
            {children && <AlertDialogTrigger asChild>{children}</AlertDialogTrigger>}
            <AlertDialogContent className="sm:max-w-sm">
                <AlertDialogHeader>
                    <AlertDialogTitle>Sign out?</AlertDialogTitle>
                    <AlertDialogDescription>
                        You will need your email and password (and your sign-in code, if two-step sign-in is on) to come back.
                        WhatsApp stays connected, and automations and scheduled campaigns keep running.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel disabled={pending}>Stay signed in</AlertDialogCancel>
                    <button type="button" disabled={pending} onClick={() => start(async () => { await logout() })}
                        className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-destructive px-4 text-sm font-medium text-white hover:bg-destructive/90 disabled:opacity-70">
                        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}
                        Sign out
                    </button>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    )
}
