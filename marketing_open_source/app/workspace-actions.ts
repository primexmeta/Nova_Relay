"use server"

import { createHash, randomBytes } from "node:crypto"
import { cookies, headers } from "next/headers"
import { revalidatePath } from "next/cache"
import { createSessionClient } from "@/utils/supabase/session"
import { rawAdmin } from "@/lib/supabase/admin"
import { ACTIVE_WORKSPACE_COOKIE, getSessionContext, requireWorkspace } from "@/lib/workspace"
import {
    SECTIONS, assignableRoles, canChangeSettings, canEditPageAccess, canInvite, canManage, workspaceRoleOf,
    type SectionKey, type WorkspaceRole,
} from "@/lib/permissions"

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string }

const fail = (error: unknown): { ok: false; error: string } => ({
    ok: false,
    error: error instanceof Error ? error.message : "Something went wrong",
})

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex")
const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)

async function appOrigin() {
    const fromEnv = process.env.NEXT_PUBLIC_APP_URL
    if (fromEnv) return fromEnv.replace(/\/+$/, "")
    const h = await headers()
    const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000"
    const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")
    return `${proto}://${host}`
}

// ---------------------------------------------------------------------------
// Switching workspace
// ---------------------------------------------------------------------------
export async function switchWorkspace(workspaceId: string): Promise<Result> {
    try {
        const { memberships } = await requireWorkspace()
        if (!memberships.some((m) => m.workspaceId === workspaceId)) throw new Error("You do not belong to that workspace")
        ;(await cookies()).set(ACTIVE_WORKSPACE_COOKIE, workspaceId, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 })
        revalidatePath("/", "layout")
        return { ok: true }
    } catch (e) {
        return fail(e)
    }
}

// ---------------------------------------------------------------------------
// Team
// ---------------------------------------------------------------------------
export interface TeamMember {
    userId: string
    email: string
    fullName: string | null
    role: WorkspaceRole
    isYou: boolean
    /** what the signed-in person may do to this row */
    canChangeRole: boolean
    canRemove: boolean
}
export interface PendingInvite {
    id: string
    email: string
    role: WorkspaceRole
    expiresAt: string
}
export interface TeamData {
    workspaceName: string
    you: WorkspaceRole
    members: TeamMember[]
    invites: PendingInvite[]
    assignable: WorkspaceRole[]
    canInvite: boolean
    canRename: boolean
    canEditPageAccess: boolean
}

export async function getTeam(): Promise<TeamData> {
    const { user, workspace } = await requireWorkspace()
    const db = rawAdmin()

    const { data: rows, error } = await db.from("workspace_members").select("user_id, role, created_at").eq("workspace_id", workspace.workspaceId).order("created_at")
    if (error) throw new Error(error.message)

    const ids = (rows ?? []).map((r) => r.user_id as string)
    const { data: profiles } = await db.from("users_profile").select("id, full_name").in("id", ids)
    const names = new Map((profiles ?? []).map((p) => [p.id as string, p.full_name as string | null]))

    const members: TeamMember[] = []
    for (const r of rows ?? []) {
        const { data } = await db.auth.admin.getUserById(r.user_id as string)
        const role = workspaceRoleOf(r.role)
        const isYou = r.user_id === user.id
        members.push({
            userId: r.user_id as string,
            email: data.user?.email ?? "",
            fullName: names.get(r.user_id as string) ?? null,
            role,
            isYou,
            canChangeRole: !isYou && canManage(workspace.role, role),
            canRemove: !isYou && canManage(workspace.role, role),
        })
    }

    let invites: PendingInvite[] = []
    if (canInvite(workspace.role)) {
        const { data } = await db
            .from("workspace_invites")
            .select("id, email, role, expires_at")
            .eq("workspace_id", workspace.workspaceId)
            .is("accepted_at", null)
            .gt("expires_at", new Date().toISOString())
            .order("created_at", { ascending: false })
        invites = (data ?? []).map((i) => ({ id: i.id, email: i.email, role: workspaceRoleOf(i.role), expiresAt: i.expires_at }))
    }

    return {
        workspaceName: workspace.name,
        you: workspace.role,
        members,
        invites,
        assignable: assignableRoles(workspace.role),
        canInvite: canInvite(workspace.role),
        canRename: canChangeSettings(workspace.role),
        canEditPageAccess: canEditPageAccess(workspace.role),
    }
}

/** Creates an invite and returns its link. The link is shown to the inviter to send; it is never stored, only its hash is. */
export async function inviteMember(email: string, role: WorkspaceRole): Promise<Result<{ link: string }>> {
    try {
        const { user, workspace } = await requireWorkspace()
        const clean = email.trim().toLowerCase()
        if (!isEmail(clean)) throw new Error("Enter a valid email address")
        if (!canInvite(workspace.role)) throw new Error("You cannot invite people to this workspace")
        if (!assignableRoles(workspace.role).includes(role)) throw new Error("You cannot give that role")

        const db = rawAdmin()
        // already a member?
        const { data: existing } = await db.from("workspace_members").select("user_id").eq("workspace_id", workspace.workspaceId)
        for (const m of existing ?? []) {
            const { data } = await db.auth.admin.getUserById(m.user_id as string)
            if (data.user?.email?.toLowerCase() === clean) throw new Error("That person is already in this workspace")
        }

        const token = randomBytes(32).toString("base64url")
        const { error } = await db.from("workspace_invites").insert({
            workspace_id: workspace.workspaceId,
            email: clean,
            role,
            token_hash: hashToken(token),
            invited_by: user.id,
        })
        if (error) throw new Error(error.code === "23505" ? "There is already an open invite for that email" : error.message)

        revalidatePath("/team")
        return { ok: true, link: `${await appOrigin()}/invite/${token}` }
    } catch (e) {
        return fail(e)
    }
}

export async function revokeInvite(inviteId: string): Promise<Result> {
    try {
        const { workspace } = await requireWorkspace()
        if (!canInvite(workspace.role)) throw new Error("You cannot manage invites")
        const { error } = await rawAdmin().from("workspace_invites").delete().eq("id", inviteId).eq("workspace_id", workspace.workspaceId).is("accepted_at", null)
        if (error) throw new Error(error.message)
        revalidatePath("/team")
        return { ok: true }
    } catch (e) {
        return fail(e)
    }
}

async function targetMember(workspaceId: string, userId: string) {
    const { data } = await rawAdmin().from("workspace_members").select("user_id, role").eq("workspace_id", workspaceId).eq("user_id", userId).maybeSingle()
    if (!data) throw new Error("That person is not in this workspace")
    return { userId: data.user_id as string, role: workspaceRoleOf(data.role) }
}

export async function changeMemberRole(userId: string, role: WorkspaceRole): Promise<Result> {
    try {
        const { user, workspace } = await requireWorkspace()
        if (userId === user.id) throw new Error("You cannot change your own role")
        const target = await targetMember(workspace.workspaceId, userId)
        if (!canManage(workspace.role, target.role)) throw new Error("You cannot change this person's role")
        if (!assignableRoles(workspace.role).includes(role)) throw new Error("You cannot give that role")
        const { error } = await rawAdmin().from("workspace_members").update({ role }).eq("workspace_id", workspace.workspaceId).eq("user_id", userId)
        if (error) throw new Error(error.message)
        revalidatePath("/team")
        return { ok: true }
    } catch (e) {
        return fail(e)
    }
}

export async function removeMember(userId: string): Promise<Result> {
    try {
        const { user, workspace } = await requireWorkspace()
        if (userId === user.id) throw new Error("You cannot remove yourself")
        const target = await targetMember(workspace.workspaceId, userId)
        if (!canManage(workspace.role, target.role)) throw new Error("You cannot remove this person")
        const { error } = await rawAdmin().from("workspace_members").delete().eq("workspace_id", workspace.workspaceId).eq("user_id", userId)
        if (error) throw new Error(error.message)
        revalidatePath("/team")
        return { ok: true }
    } catch (e) {
        return fail(e)
    }
}

export async function renameWorkspace(name: string): Promise<Result> {
    try {
        const { workspace } = await requireWorkspace()
        if (!canChangeSettings(workspace.role)) throw new Error("Only admins can rename the workspace")
        const clean = name.trim()
        if (clean.length < 2 || clean.length > 80) throw new Error("Use between 2 and 80 characters")
        const { error } = await rawAdmin().from("workspaces").update({ name: clean }).eq("id", workspace.workspaceId)
        if (error) throw new Error(error.message)
        revalidatePath("/", "layout")
        return { ok: true }
    } catch (e) {
        return fail(e)
    }
}

// ---------------------------------------------------------------------------
// Which role may open which page (owner only)
// ---------------------------------------------------------------------------
export async function getPageAccess(): Promise<Array<{ section: SectionKey; label: string; minRole: WorkspaceRole; isDefault: boolean }>> {
    const { workspace } = await requireWorkspace()
    const { data } = await rawAdmin().from("workspace_route_access").select("section, min_role").eq("workspace_id", workspace.workspaceId)
    const saved = new Map((data ?? []).map((r) => [r.section as string, workspaceRoleOf(r.min_role)]))
    return (Object.keys(SECTIONS) as SectionKey[]).map((section) => ({
        section,
        label: SECTIONS[section].label,
        minRole: saved.get(section) ?? SECTIONS[section].default,
        isDefault: !saved.has(section),
    }))
}

export async function setPageAccess(section: SectionKey, minRole: WorkspaceRole): Promise<Result> {
    try {
        const { workspace } = await requireWorkspace()
        if (!canEditPageAccess(workspace.role)) throw new Error("Only the owner can change page access")
        if (!Object.hasOwn(SECTIONS, section)) throw new Error("Unknown section")
        if (!["member", "admin", "owner"].includes(minRole)) throw new Error("Unknown role")
        const db = rawAdmin()
        if (minRole === SECTIONS[section].default) {
            await db.from("workspace_route_access").delete().eq("workspace_id", workspace.workspaceId).eq("section", section)
        } else {
            const { error } = await db.from("workspace_route_access").upsert(
                { workspace_id: workspace.workspaceId, section, min_role: minRole, updated_at: new Date().toISOString() },
                { onConflict: "workspace_id,section" },
            )
            if (error) throw new Error(error.message)
        }
        revalidatePath("/", "layout")
        return { ok: true }
    } catch (e) {
        return fail(e)
    }
}

// ---------------------------------------------------------------------------
// Joining by invite (the page is public; the token is the credential)
// ---------------------------------------------------------------------------
export interface InviteInfo {
    valid: boolean
    reason?: "unknown" | "expired" | "used"
    email?: string
    role?: WorkspaceRole
    workspaceName?: string
    signedInAs?: string | null
}

export async function lookupInvite(token: string): Promise<InviteInfo> {
    const db = rawAdmin()
    const { data } = await db
        .from("workspace_invites")
        .select("email, role, expires_at, accepted_at, workspace:workspaces(name)")
        .eq("token_hash", hashToken(token))
        .maybeSingle()
    if (!data) return { valid: false, reason: "unknown" }
    if (data.accepted_at) return { valid: false, reason: "used" }
    if (new Date(data.expires_at).getTime() < Date.now()) return { valid: false, reason: "expired" }
    const ws = (Array.isArray(data.workspace) ? data.workspace[0] : data.workspace) as { name: string } | null
    const ctx = await getSessionContext()
    return { valid: true, email: data.email, role: workspaceRoleOf(data.role), workspaceName: ws?.name ?? "a workspace", signedInAs: ctx?.user.email ?? null }
}

async function consumeInvite(token: string, userId: string, userEmail: string) {
    const db = rawAdmin()
    const { data: invite } = await db.from("workspace_invites").select("id, workspace_id, email, role, expires_at, accepted_at").eq("token_hash", hashToken(token)).maybeSingle()
    if (!invite) throw new Error("This invite link is not valid")
    if (invite.accepted_at) throw new Error("This invite has already been used")
    if (new Date(invite.expires_at).getTime() < Date.now()) throw new Error("This invite has expired")
    if (invite.email.toLowerCase() !== userEmail.toLowerCase()) throw new Error(`This invite is for ${invite.email}`)

    // claim the invite first so two clicks cannot both succeed, then add the membership
    const { data: claimed, error: claimError } = await db
        .from("workspace_invites")
        .update({ accepted_at: new Date().toISOString(), accepted_by: userId })
        .eq("id", invite.id)
        .is("accepted_at", null)
        .select("id")
    if (claimError || !claimed?.length) throw new Error("This invite has already been used")

    const { error } = await db.from("workspace_members").upsert(
        { workspace_id: invite.workspace_id, user_id: userId, role: workspaceRoleOf(invite.role) },
        { onConflict: "workspace_id,user_id", ignoreDuplicates: true },
    )
    if (error) throw new Error(error.message)
    return invite.workspace_id as string
}

/** For someone who is already signed in with the invited email. */
export async function acceptInvite(token: string): Promise<Result<{ workspaceId: string }>> {
    try {
        const ctx = await getSessionContext()
        if (!ctx) throw new Error("Sign in first")
        const workspaceId = await consumeInvite(token, ctx.user.id, ctx.user.email ?? "")
        ;(await cookies()).set(ACTIVE_WORKSPACE_COOKIE, workspaceId, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 })
        return { ok: true, workspaceId }
    } catch (e) {
        return fail(e)
    }
}

/** For someone with no account: creates it for the invited email (the invite proves they own it), joins, signs in. */
export async function acceptInviteWithNewAccount(token: string, fullName: string, password: string): Promise<Result<{ workspaceId: string }>> {
    try {
        if (password.length < 8) throw new Error("Use at least 8 characters for the password")
        const db = rawAdmin()
        const { data: invite } = await db.from("workspace_invites").select("email, workspace_id, accepted_at, expires_at").eq("token_hash", hashToken(token)).maybeSingle()
        if (!invite || invite.accepted_at || new Date(invite.expires_at).getTime() < Date.now()) throw new Error("This invite link is not valid")

        const { data: created, error: createError } = await db.auth.admin.createUser({
            email: invite.email,
            password,
            email_confirm: true,
            user_metadata: { full_name: fullName.trim() || invite.email.split("@")[0], invited_workspace_id: invite.workspace_id },
        })
        if (createError || !created.user) throw new Error(createError?.message.includes("already") ? "An account with that email already exists. Sign in to accept the invite." : (createError?.message ?? "Could not create the account"))

        const workspaceId = await consumeInvite(token, created.user.id, invite.email)
        const session = await createSessionClient()
        const { error: signInError } = await session.auth.signInWithPassword({ email: invite.email, password })
        if (signInError) throw new Error(signInError.message)
        ;(await cookies()).set(ACTIVE_WORKSPACE_COOKIE, workspaceId, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 })
        return { ok: true, workspaceId }
    } catch (e) {
        return fail(e)
    }
}

// ---------------------------------------------------------------------------
// Self-service sign-up (hosted cloud only)
// ---------------------------------------------------------------------------
export async function isSignupOpen(): Promise<boolean> {
    const { data } = await rawAdmin().from("platform_settings").select("value").eq("key", "signup_creates_workspace").maybeSingle()
    return data?.value === true
}

export async function signUp(email: string, password: string, fullName: string): Promise<Result<{ needsConfirmation: boolean }>> {
    try {
        if (!(await isSignupOpen())) throw new Error("Sign-up is not open on this installation")
        const clean = email.trim().toLowerCase()
        if (!isEmail(clean)) throw new Error("Enter a valid email address")
        if (password.length < 8) throw new Error("Use at least 8 characters for the password")

        const session = await createSessionClient()
        const { data, error } = await session.auth.signUp({
            email: clean,
            password,
            options: { data: { full_name: fullName.trim() || clean.split("@")[0] } },
        })
        if (error) throw new Error(error.message)
        // with email confirmation switched on there is no session yet
        return { ok: true, needsConfirmation: !data.session }
    } catch (e) {
        return fail(e)
    }
}
