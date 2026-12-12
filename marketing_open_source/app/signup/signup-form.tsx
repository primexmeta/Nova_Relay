"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2, Mail, User } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { PasswordField } from "@/components/password-field"
import { signUp } from "@/app/workspace-actions"

export function SignupForm() {
    const router = useRouter()
    const [pending, start] = useTransition()
    const [sent, setSent] = useState<string | null>(null)

    if (sent) {
        return (
            <div className="space-y-2 text-center" role="status">
                <Mail className="mx-auto h-8 w-8 text-primary" aria-hidden />
                <p className="font-medium text-foreground">Check your email</p>
                <p className="text-sm text-muted-foreground">We sent a confirmation link to {sent}. Open it to finish creating your account.</p>
            </div>
        )
    }

    return (
        <form
            className="space-y-5"
            action={(formData) =>
                start(async () => {
                    const email = String(formData.get("email") ?? "")
                    const res = await signUp(email, String(formData.get("password") ?? ""), String(formData.get("fullName") ?? ""))
                    if (!res.ok) return void toast.error(res.error)
                    if (res.needsConfirmation) setSent(email)
                    else router.push("/")
                })
            }
        >
            <div className="space-y-2">
                <Label htmlFor="fullName" className="text-sm font-medium flex items-center gap-2">
                    <User className="h-4 w-4 text-muted-foreground" /> Your name
                </Label>
                <Input id="fullName" name="fullName" required disabled={pending} className="h-11" autoComplete="name" />
            </div>
            <div className="space-y-2">
                <Label htmlFor="email" className="text-sm font-medium flex items-center gap-2">
                    <Mail className="h-4 w-4 text-muted-foreground" /> Email address
                </Label>
                <Input id="email" name="email" type="email" required disabled={pending} className="h-11" autoComplete="email" placeholder="you@example.com" />
            </div>
            <PasswordField autoComplete="new-password" minLength={8} disabled={pending} placeholder="At least 8 characters" />
            <Button type="submit" className="w-full h-11 text-base font-medium" disabled={pending}>
                {pending ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Creating account…</> : "Create account"}
            </Button>
        </form>
    )
}
