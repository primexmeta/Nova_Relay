"use client"

import { useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2, User } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { PasswordField } from "@/components/password-field"
import { acceptInvite, acceptInviteWithNewAccount } from "@/app/workspace-actions"

export function InviteForm({ token, email, signedInAs }: { token: string; email: string; signedInAs: string | null }) {
    const router = useRouter()
    const [pending, start] = useTransition()

    // signed in as the invited person: one click
    if (signedInAs && signedInAs.toLowerCase() === email.toLowerCase()) {
        return (
            <Button
                className="w-full h-11 text-base font-medium"
                disabled={pending}
                onClick={() =>
                    start(async () => {
                        const res = await acceptInvite(token)
                        if (!res.ok) return void toast.error(res.error)
                        router.push("/")
                        router.refresh()
                    })
                }
            >
                {pending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Join workspace
            </Button>
        )
    }

    // signed in as somebody else
    if (signedInAs) {
        return (
            <p className="text-sm text-muted-foreground text-center">
                You are signed in as <span className="font-medium text-foreground">{signedInAs}</span>, but this invite is for <span className="font-medium text-foreground">{email}</span>. Sign out, then open this link again.
            </p>
        )
    }

    // not signed in: make an account for the invited address, or sign in if one exists
    return (
        <div className="space-y-5">
            <form
                className="space-y-5"
                action={(formData) =>
                    start(async () => {
                        const res = await acceptInviteWithNewAccount(token, String(formData.get("fullName") ?? ""), String(formData.get("password") ?? ""))
                        if (!res.ok) return void toast.error(res.error)
                        router.push("/")
                        router.refresh()
                    })
                }
            >
                <div className="space-y-2">
                    <Label htmlFor="fullName" className="text-sm font-medium flex items-center gap-2">
                        <User className="h-4 w-4 text-muted-foreground" /> Your name
                    </Label>
                    <Input id="fullName" name="fullName" required disabled={pending} className="h-11" autoComplete="name" />
                </div>
                <PasswordField autoComplete="new-password" minLength={8} disabled={pending} label="Choose a password" placeholder="At least 8 characters" />
                <Button type="submit" className="w-full h-11 text-base font-medium" disabled={pending}>
                    {pending ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Joining…</> : "Create account and join"}
                </Button>
            </form>
            <p className="text-center text-sm text-muted-foreground">
                Already have an account? <Link href={`/login?next=/invite/${token}`} className="font-medium text-primary hover:underline">Sign in</Link>
            </p>
        </div>
    )
}
