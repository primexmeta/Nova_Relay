import { describe, expect, test } from "bun:test";
import {
    assignableRoles, atLeast, canEditPageAccess, canInvite, canManage, canOpenPath, canOpenSection, minRoleFor,
    sectionOfPath, workspaceRoleOf, type WorkspaceRole,
} from "./permissions";

const ROLES: WorkspaceRole[] = ["owner", "admin", "member"];

describe("roles", () => {
    test("an unknown, missing or misspelt role is the lowest one", () => {
        for (const v of [undefined, null, "", "Owner", "super_admin", "root", 3, {}]) expect(workspaceRoleOf(v)).toBe("member");
        expect(workspaceRoleOf("owner")).toBe("owner");
    });

    test("rank", () => {
        expect(atLeast("owner", "admin")).toBe(true);
        expect(atLeast("admin", "admin")).toBe(true);
        expect(atLeast("member", "admin")).toBe(false);
    });

    test("nobody can hand out owner", () => {
        for (const r of ROLES) expect(assignableRoles(r)).not.toContain("owner");
    });

    test("who may assign what", () => {
        expect(assignableRoles("owner")).toEqual(["admin", "member"]);
        expect(assignableRoles("admin")).toEqual(["member"]);
        expect(assignableRoles("member")).toEqual([]);
    });

    test("manage: strictly senior, and the owner is untouchable", () => {
        const allowed: Array<[WorkspaceRole, WorkspaceRole]> = [["owner", "admin"], ["owner", "member"], ["admin", "member"]];
        for (const a of ROLES) for (const t of ROLES) {
            expect(canManage(a, t)).toBe(allowed.some(([x, y]) => x === a && y === t));
        }
        for (const a of ROLES) expect(canManage(a, "owner")).toBe(false);
    });

    test("only admins and up invite; only the owner edits page access", () => {
        expect(ROLES.map(canInvite)).toEqual([true, true, false]);
        expect(ROLES.map(canEditPageAccess)).toEqual([true, false, false]);
    });
});

describe("pages", () => {
    test("paths map to the longest matching section", () => {
        expect(sectionOfPath("/whatsapp/contact")).toBe("whatsapp");
        expect(sectionOfPath("/whatsapp-api/settings")).toBe("api");
        expect(sectionOfPath("/whatsapp-api")).toBe("api");
        expect(sectionOfPath("/email")).toBe("email");
        expect(sectionOfPath("/team")).toBe("team");
        expect(sectionOfPath("/profile")).toBeNull();
        expect(sectionOfPath("/emailx")).toBeNull();
    });

    test("defaults: members use the product, admins reach settings, API and MCP", () => {
        expect(canOpenSection("member", "whatsapp")).toBe(true);
        expect(canOpenSection("member", "api")).toBe(false);
        expect(canOpenSection("admin", "api")).toBe(true);
        expect(canOpenSection("member", "settings")).toBe(false);
        expect(canOpenSection("admin", "settings")).toBe(true);
    });

    test("the owner can tighten or loosen a page for the other roles, and always keeps access", () => {
        expect(canOpenSection("member", "sms", { sms: "admin" })).toBe(false);
        expect(canOpenSection("admin", "sms", { sms: "admin" })).toBe(true);
        expect(canOpenSection("member", "api", { api: "member" })).toBe(true);
        for (const s of ["email", "api", "settings", "team"] as const) expect(canOpenSection("owner", s, { [s]: "owner" })).toBe(true);
    });

    test("an owner-only setting can never lock admins out of team or settings", () => {
        expect(minRoleFor("team", { team: "owner" })).toBe("admin");
        expect(minRoleFor("settings", { settings: "owner" })).toBe("admin");
        expect(minRoleFor("sms", { sms: "owner" })).toBe("owner");
    });

    test("an unrecognised stored value falls back to member, not owner", () => {
        expect(minRoleFor("sms", { sms: "root" as unknown as WorkspaceRole })).toBe("member");
    });

    test("paths outside any section are open to everyone", () => {
        for (const r of ROLES) expect(canOpenPath(r, "/profile")).toBe(true);
    });
});
