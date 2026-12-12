"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Check, Copy, Crown, Link2, Shield, Trash2, User, UserPlus, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
    changeMemberRole, inviteMember, removeMember, renameWorkspace, revokeInvite, setPageAccess,
    type PendingInvite, type TeamData, type TeamMember,
} from "@/app/workspace-actions"
import { SECTIONS, WORKSPACE_ROLES, WORKSPACE_ROLE_HINTS, type SectionKey, type WorkspaceRole } from "@/lib/permissions"

interface Props {
    team: TeamData
    pageAccess: Array<{ section: SectionKey; label: string; minRole: WorkspaceRole; isDefault: boolean }>
}

const ROLE_ICON: Record<WorkspaceRole, typeof User> = { owner: Crown, admin: Shield, member: User }

const ROLE_STYLE: Record<WorkspaceRole, string> = {
    owner: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30",
    admin: "bg-primary/10 text-primary border-primary/30",
    member: "bg-muted text-muted-foreground border-border",
}

function RoleBadge({ role }: { role: WorkspaceRole }) {
    const Icon = ROLE_ICON[role]
    return (
        <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${ROLE_STYLE[role]}`}>
            <Icon className="h-3 w-3" aria-hidden />
            {WORKSPACE_ROLES[role]}
        </span>
    )
}

function Card({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
    return (
        <section className="mb-5 rounded-xl border border-border bg-card">
            <div className="border-b border-border px-5 py-4">
                <h2 className="text-base font-semibold text-foreground">{title}</h2>
                {hint && <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p>}
            </div>
            <div className="p-5">{children}</div>
        </section>
    )
}

export function TeamView({ team, pageAccess }: Props) {
    const router = useRouter()
    const [pending, start] = useTransition()
    const [name, setName] = useState(team.workspaceName)
    const [email, setEmail] = useState("")
    const [role, setRole] = useState<WorkspaceRole>(team.assignable.at(-1) ?? "member")
    const [link, setLink] = useState<string | null>(null)
    const [copied, setCopied] = useState(false)

    const run = (fn: () => Promise<{ ok: boolean; error?: string }>, done?: string) =>
        start(async () => {
            const res = await fn()
            if (!res.ok) toast.error(res.error ?? "Something went wrong")
            else {
                if (done) toast.success(done)
                router.refresh()
            }
        })

    const copy = async (text: string) => {
        await navigator.clipboard.writeText(text)
        setCopied(true)
        setTimeout(() => setCopied(false), 1500)
    }

    return (
        <>
            {team.canRename && (
                <Card title="Workspace name" hint="Shown in the sidebar and to the people you invite.">
                    <form
                        className="flex max-w-md gap-2"
                        onSubmit={(e) => {
                            e.preventDefault()
                            run(() => renameWorkspace(name), "Workspace renamed")
                        }}
                    >
                        <Input value={name} onChange={(e) => setName(e.target.value)} aria-label="Workspace name" maxLength={80} />
                        <Button type="submit" disabled={pending || name.trim() === team.workspaceName || name.trim().length < 2}>
                            Save
                        </Button>
                    </form>
                </Card>
            )}

            <Card title="Members" hint={`${team.members.length} ${team.members.length === 1 ? "person" : "people"} · you are ${WORKSPACE_ROLES[team.you].toLowerCase()}`}>
                <div className="divide-y divide-border">
                    {team.members.map((m: TeamMember) => (
                        <div key={m.userId} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                                {(m.fullName || m.email || "?").charAt(0).toUpperCase()}
                            </div>
                            <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-medium text-foreground">
                                    {m.fullName || m.email}
                                    {m.isYou && <span className="ml-2 text-xs font-normal text-muted-foreground">(you)</span>}
                                </p>
                                <p className="truncate text-xs text-muted-foreground">{m.email}</p>
                            </div>
                            {m.canChangeRole ? (
                                <Select value={m.role} disabled={pending} onValueChange={(v) => run(() => changeMemberRole(m.userId, v as WorkspaceRole), "Role updated")}>
                                    <SelectTrigger className="h-9 w-32" aria-label={`Role for ${m.email}`}>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {team.assignable.map((r) => (
                                            <SelectItem key={r} value={r}>
                                                {WORKSPACE_ROLES[r]}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            ) : (
                                <RoleBadge role={m.role} />
                            )}
                            {m.canRemove && (
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    disabled={pending}
                                    aria-label={`Remove ${m.email}`}
                                    onClick={() => {
                                        if (confirm(`Remove ${m.fullName || m.email} from ${team.workspaceName}?`)) run(() => removeMember(m.userId), "Removed")
                                    }}
                                >
                                    <Trash2 className="h-4 w-4 text-destructive" />
                                </Button>
                            )}
                        </div>
                    ))}
                </div>
                <dl className="mt-5 grid gap-2 border-t border-border pt-4 text-xs text-muted-foreground sm:grid-cols-3">
                    {(Object.keys(WORKSPACE_ROLES) as WorkspaceRole[]).map((r) => (
                        <div key={r}>
                            <dt className="mb-0.5 font-medium text-foreground">{WORKSPACE_ROLES[r]}</dt>
                            <dd>{WORKSPACE_ROLE_HINTS[r]}</dd>
                        </div>
                    ))}
                </dl>
            </Card>

            {team.canInvite && (
                <Card title="Invite someone" hint="They get a link that works for 7 days. The link is shown once; send it to them yourself.">
                    <form
                        className="flex flex-wrap items-end gap-2"
                        onSubmit={(e) => {
                            e.preventDefault()
                            start(async () => {
                                const res = await inviteMember(email, role)
                                if (!res.ok) return void toast.error(res.error)
                                setLink(res.link)
                                setEmail("")
                                router.refresh()
                            })
                        }}
                    >
                        <label className="flex-1 min-w-[220px] text-sm">
                            <span className="mb-1 block text-xs font-medium text-muted-foreground">Email</span>
                            <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" />
                        </label>
                        <div className="text-sm">
                            <span className="mb-1 block text-xs font-medium text-muted-foreground">Role</span>
                            <Select value={role} onValueChange={(v) => setRole(v as WorkspaceRole)}>
                                <SelectTrigger className="h-9 w-32" aria-label="Role for the invite">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {team.assignable.map((r) => (
                                        <SelectItem key={r} value={r}>
                                            {WORKSPACE_ROLES[r]}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <Button type="submit" disabled={pending || !email}>
                            <UserPlus className="mr-2 h-4 w-4" /> Create invite
                        </Button>
                    </form>

                    {link && (
                        <div className="mt-4 flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 p-3">
                            <Link2 className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                            <code className="min-w-0 flex-1 truncate text-xs text-foreground">{link}</code>
                            <Button size="sm" variant="outline" onClick={() => copy(link)}>
                                {copied ? <Check className="mr-1 h-3.5 w-3.5" /> : <Copy className="mr-1 h-3.5 w-3.5" />}
                                {copied ? "Copied" : "Copy"}
                            </Button>
                        </div>
                    )}

                    {team.invites.length > 0 && (
                        <div className="mt-5">
                            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Waiting to join</p>
                            <ul className="divide-y divide-border rounded-lg border border-border">
                                {team.invites.map((i: PendingInvite) => (
                                    <li key={i.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                                        <span className="min-w-0 flex-1 truncate">{i.email}</span>
                                        <RoleBadge role={i.role} />
                                        <span className="hidden text-xs text-muted-foreground sm:inline">expires {new Date(i.expiresAt).toLocaleDateString()}</span>
                                        <Button variant="ghost" size="icon" disabled={pending} aria-label={`Cancel invite for ${i.email}`} onClick={() => run(() => revokeInvite(i.id), "Invite cancelled")}>
                                            <X className="h-4 w-4" />
                                        </Button>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </Card>
            )}

            {team.canEditPageAccess && (
                <Card title="Page access" hint="The lowest role that can open each section. Owners always can. Team and Settings always stay open to admins.">
                    <div className="divide-y divide-border">
                        {pageAccess.map((p) => (
                            <div key={p.section} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                                <div className="min-w-0 flex-1">
                                    <p className="text-sm font-medium text-foreground">{p.label}</p>
                                    <p className="text-xs text-muted-foreground">{SECTIONS[p.section].prefixes.join(", ")}</p>
                                </div>
                                <Select value={p.minRole} disabled={pending} onValueChange={(v) => run(() => setPageAccess(p.section, v as WorkspaceRole), "Page access updated")}>
                                    <SelectTrigger className="h-9 w-60" aria-label={`Lowest role for ${p.label}`}>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="member">Everyone (members and up)</SelectItem>
                                        <SelectItem value="admin">Admins and owner</SelectItem>
                                        <SelectItem value="owner">Owner only</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        ))}
                    </div>
                </Card>
            )}
        </>
    )
}
