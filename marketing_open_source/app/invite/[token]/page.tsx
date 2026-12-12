import Link from "next/link"
import { lookupInvite } from "@/app/workspace-actions"
import { AuthShell } from "@/components/auth-shell"
import { WORKSPACE_ROLES } from "@/lib/permissions"
import { InviteForm } from "./invite-form"

export const dynamic = "force-dynamic"

const WHY = {
    unknown: "This invite link is not valid. Ask the person who invited you for a new one.",
    expired: "This invite has expired. Ask the person who invited you for a new one.",
    used: "This invite has already been used. If that was you, sign in to open the workspace.",
} as const

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
    const { token } = await params
    const invite = await lookupInvite(token)

    if (!invite.valid) {
        return (
            <AuthShell tagline="Workspace invite" title="Invite unavailable" footer={<Link href="/login" className="font-medium text-primary hover:underline">Go to sign in</Link>}>
                <p className="text-sm text-muted-foreground text-center">{WHY[invite.reason ?? "unknown"]}</p>
            </AuthShell>
        )
    }

    return (
        <AuthShell
            tagline="Workspace invite"
            title={`Join ${invite.workspaceName}`}
            subtitle={`You were invited as ${WORKSPACE_ROLES[invite.role!].toLowerCase()} with ${invite.email}`}
        >
            <InviteForm token={token} email={invite.email!} signedInAs={invite.signedInAs ?? null} />
        </AuthShell>
    )
}
