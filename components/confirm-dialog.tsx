"use client"

// A proper "Are you sure?" pop-up for anywhere in the app, instead of the browser's own confirm box:
//   if (!(await confirmAction({ title: "Delete this command?", danger: true }))) return
// <ConfirmHost /> sits once in the root layout and draws whichever question is open.

import { useEffect, useState } from "react"
import { TriangleAlert } from "lucide-react"
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
    AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"

export type ConfirmOptions = {
    title: string
    description?: string
    /** the button that goes ahead; "Delete" by default when danger, else "Continue" */
    confirmLabel?: string
    cancelLabel?: string
    /** red button and a warning icon: for deleting, resetting or sending for real */
    danger?: boolean
}

type Open = ConfirmOptions & { resolve: (yes: boolean) => void }

let show: ((o: Open) => void) | null = null

/** Asks the owner in a pop-up; resolves true when they go ahead. Falls back to the browser box if no host is mounted. */
export function confirmAction(options: ConfirmOptions | string): Promise<boolean> {
    const o: ConfirmOptions = typeof options === "string" ? { title: options } : options
    if (!show) return Promise.resolve(window.confirm([o.title, o.description].filter(Boolean).join("\n\n")))
    return new Promise((resolve) => show!({ ...o, resolve }))
}

export function ConfirmHost() {
    const [open, setOpen] = useState<Open | null>(null)
    useEffect(() => {
        show = (o) => setOpen((prev) => {
            prev?.resolve(false) // a second question replaces the first: the first counts as "no"
            return o
        })
        return () => { show = null }
    }, [])

    const answer = (yes: boolean) => {
        open?.resolve(yes)
        setOpen(null)
    }

    const danger = Boolean(open?.danger)
    return (
        <AlertDialog open={Boolean(open)} onOpenChange={(o) => { if (!o) answer(false) }}>
            <AlertDialogContent className="sm:max-w-md">
                <AlertDialogHeader>
                    <div className="flex items-start gap-3">
                        {danger && (
                            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                                <TriangleAlert className="h-4.5 w-4.5" />
                            </span>
                        )}
                        <div className="space-y-1.5 text-left">
                            <AlertDialogTitle>{open?.title}</AlertDialogTitle>
                            {open?.description ? <AlertDialogDescription>{open.description}</AlertDialogDescription> : <AlertDialogDescription className="sr-only">Confirm this action</AlertDialogDescription>}
                        </div>
                    </div>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel onClick={() => answer(false)}>{open?.cancelLabel ?? "Cancel"}</AlertDialogCancel>
                    <AlertDialogAction
                        onClick={() => answer(true)}
                        className={danger ? "bg-destructive text-white hover:bg-destructive/90" : undefined}
                    >
                        {open?.confirmLabel ?? (danger ? "Delete" : "Continue")}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    )
}
