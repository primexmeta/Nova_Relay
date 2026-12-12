import Link from "next/link"
import { notFound } from "next/navigation"
import { isSignupOpen } from "@/app/workspace-actions"
import { AuthShell } from "@/components/auth-shell"
import { SignupForm } from "./signup-form"

export const dynamic = "force-dynamic"

export default async function SignupPage() {
    // Sign-up exists on the hosted cloud only; a self-hosted install has no such page.
    if (!(await isSignupOpen())) notFound()
    return (
        <AuthShell
            tagline="Start your own workspace"
            title="Create your account"
            subtitle="You get a workspace of your own, and can invite your team later"
            footer={<>Already have an account? <Link href="/login" className="font-medium text-primary hover:underline">Sign in</Link></>}
        >
            <SignupForm />
        </AuthShell>
    )
}
