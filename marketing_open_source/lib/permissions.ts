// What a person may do inside a workspace. One file, shared by the server (which enforces it) and the forms (which
// only decide what to show), so a button is never offered that the server would refuse. No server-only imports.
//
// Modelled on Ochra Flow's staff-roles.ts:
//  - the lowest role is the default: a missing or misspelt role is `member`, never the powerful one;
//  - rank makes "senior to" one comparison;
//  - strictly senior, never a peer, and never yourself;
//  - `owner` is created with the workspace and cannot be handed out here.

export const WORKSPACE_ROLES = {
    owner: "Owner",
    admin: "Admin",
    member: "Member",
} as const;
export type WorkspaceRole = keyof typeof WORKSPACE_ROLES;

export const WORKSPACE_ROLE_HINTS: Record<WorkspaceRole, string> = {
    owner: "Everything, including who can open which page. Created with the workspace; there is one.",
    admin: "Everything except changing owners. Can invite people, manage members and change settings.",
    member: "Uses the product. Cannot invite people or change settings.",
};

export const workspaceRoleOf = (value: unknown): WorkspaceRole =>
    typeof value === "string" && Object.hasOwn(WORKSPACE_ROLES, value) ? (value as WorkspaceRole) : "member";

const RANK: Record<WorkspaceRole, number> = { owner: 3, admin: 2, member: 1 };

export const atLeast = (role: WorkspaceRole, min: WorkspaceRole): boolean => RANK[role] >= RANK[min];

/** The roles `actor` may give to someone else (when inviting, or changing a role). Never `owner`. */
export function assignableRoles(actor: WorkspaceRole): WorkspaceRole[] {
    if (actor === "owner") return ["admin", "member"];
    if (actor === "admin") return ["member"];
    return [];
}

/**
 * Whether `actor` may change or remove `target`. Strictly senior, so an admin cannot touch another admin or the
 * owner, and the owner cannot be changed by anyone. Callers must also refuse when the two are the same person.
 */
export const canManage = (actor: WorkspaceRole, target: WorkspaceRole): boolean =>
    target !== "owner" && RANK[actor] > RANK[target] && assignableRoles(actor).length > 0;

export const canInvite = (actor: WorkspaceRole): boolean => assignableRoles(actor).length > 0;

export const canChangeSettings = (actor: WorkspaceRole): boolean => atLeast(actor, "admin");

/** Who decides which role may open which page: the owner only. */
export const canEditPageAccess = (actor: WorkspaceRole): boolean => actor === "owner";

// ---------------------------------------------------------------------------
// Pages
// ---------------------------------------------------------------------------

/** The sections of the product that can be restricted. Anything not listed (the profile, the sign-in pages) is open to every member. */
export const SECTIONS = {
    email: { label: "Email", prefixes: ["/email"], default: "member" },
    whatsapp: { label: "WhatsApp", prefixes: ["/whatsapp"], default: "member" },
    instagram: { label: "Instagram", prefixes: ["/instagram"], default: "member" },
    sms: { label: "SMS", prefixes: ["/sms"], default: "member" },
    logs: { label: "System logs", prefixes: ["/logs"], default: "member" },
    leads: { label: "Leads extractor", prefixes: ["/leads-extractor"], default: "member" },
    api: { label: "WhatsApp API", prefixes: ["/whatsapp-api"], default: "admin" },
    mcp: { label: "MCP servers", prefixes: ["/mcp"], default: "admin" },
    team: { label: "Team", prefixes: ["/team"], default: "member" },
    settings: { label: "Settings", prefixes: ["/system-settings"], default: "admin" },
    support: { label: "Support", prefixes: ["/support"], default: "member" },
} as const satisfies Record<string, { label: string; prefixes: readonly string[]; default: WorkspaceRole }>;
export type SectionKey = keyof typeof SECTIONS;
export const SECTION_KEYS = Object.keys(SECTIONS) as SectionKey[];

/** A role's ceiling on how strict a page can be made: the owner always keeps access to everything. */
export type PageAccess = Partial<Record<SectionKey, WorkspaceRole>>;

/** Sections where a restriction would lock the owner out of managing their own workspace. These always stay open to admins and up. */
const ALWAYS_ADMIN: SectionKey[] = ["team", "settings"];

export function minRoleFor(section: SectionKey, overrides: PageAccess = {}): WorkspaceRole {
    const set = overrides[section];
    const min = set ? workspaceRoleOf(set) : SECTIONS[section].default;
    // the owner may open the sections up or tighten them, but never above `admin` for these two, so a workspace can't be locked
    return ALWAYS_ADMIN.includes(section) && min === "owner" ? "admin" : min;
}

export function canOpenSection(role: WorkspaceRole, section: SectionKey, overrides: PageAccess = {}): boolean {
    if (role === "owner") return true;
    return atLeast(role, minRoleFor(section, overrides));
}

/** Which section a path belongs to, if any. `/whatsapp-api` is checked before `/whatsapp`. */
export function sectionOfPath(pathname: string): SectionKey | null {
    let best: { key: SectionKey; length: number } | null = null;
    for (const key of SECTION_KEYS) {
        for (const prefix of SECTIONS[key].prefixes) {
            const hit = pathname === prefix || pathname.startsWith(prefix + "/");
            if (hit && (!best || prefix.length > best.length)) best = { key, length: prefix.length };
        }
    }
    return best?.key ?? null;
}

export function canOpenPath(role: WorkspaceRole, pathname: string, overrides: PageAccess = {}): boolean {
    const section = sectionOfPath(pathname);
    return section ? canOpenSection(role, section, overrides) : true;
}
