import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import * as svc from "../whatsappService";
import { run, type McpContext } from "../helpers";

/**
 * Group admin tools — wraps the unused GroupChat whatsapp-web.js methods
 * (create, participants, settings, invites, membership requests).
 */
export const registerGroupTools = (server: McpServer, ctx: McpContext): void => {
    server.registerTool(
        "wa_create_group",
        {
            title: "Create group",
            description: "Create a new WhatsApp group with a title and initial participant IDs.",
            inputSchema: {
                title: z.string(),
                participantIds: z.array(z.string()).min(1),
            },
            annotations: { openWorldHint: true },
        },
        async ({ title, participantIds }) => run(() => svc.createGroup(ctx.resolveClient(), title, participantIds))
    );

    server.registerTool(
        "wa_get_group",
        {
            title: "Get group",
            description: "Fetch group metadata including participants, owner and description.",
            inputSchema: { groupId: z.string() },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ groupId }) => run(() => svc.getGroup(ctx.resolveClient(), groupId))
    );

    server.registerTool(
        "wa_add_participants",
        {
            title: "Add group participants",
            description: "Add one or more participants to a group (requires admin).",
            inputSchema: { groupId: z.string(), participantIds: z.array(z.string()).min(1) },
            annotations: { openWorldHint: true },
        },
        async ({ groupId, participantIds }) =>
            run(() => svc.addParticipants(ctx.resolveClient(), groupId, participantIds))
    );

    server.registerTool(
        "wa_remove_participants",
        {
            title: "Remove group participants",
            description: "Remove one or more participants from a group (requires admin). Outward-facing.",
            inputSchema: { groupId: z.string(), participantIds: z.array(z.string()).min(1) },
            annotations: { destructiveHint: true, openWorldHint: true },
        },
        async ({ groupId, participantIds }) =>
            run(() => svc.removeParticipants(ctx.resolveClient(), groupId, participantIds))
    );

    server.registerTool(
        "wa_promote_participants",
        {
            title: "Promote participants to admin",
            description: "Promote one or more participants to group admin.",
            inputSchema: { groupId: z.string(), participantIds: z.array(z.string()).min(1) },
            annotations: { openWorldHint: true },
        },
        async ({ groupId, participantIds }) =>
            run(() => svc.promoteParticipants(ctx.resolveClient(), groupId, participantIds))
    );

    server.registerTool(
        "wa_demote_participants",
        {
            title: "Demote participants",
            description: "Demote one or more group admins back to regular members.",
            inputSchema: { groupId: z.string(), participantIds: z.array(z.string()).min(1) },
            annotations: { openWorldHint: true },
        },
        async ({ groupId, participantIds }) =>
            run(() => svc.demoteParticipants(ctx.resolveClient(), groupId, participantIds))
    );

    server.registerTool(
        "wa_set_group_subject",
        {
            title: "Set group subject",
            description: "Update a group's subject/title.",
            inputSchema: { groupId: z.string(), subject: z.string() },
            annotations: { openWorldHint: true },
        },
        async ({ groupId, subject }) => run(() => svc.setGroupSubject(ctx.resolveClient(), groupId, subject))
    );

    server.registerTool(
        "wa_set_group_description",
        {
            title: "Set group description",
            description: "Update a group's description.",
            inputSchema: { groupId: z.string(), description: z.string() },
            annotations: { openWorldHint: true },
        },
        async ({ groupId, description }) =>
            run(() => svc.setGroupDescription(ctx.resolveClient(), groupId, description))
    );

    server.registerTool(
        "wa_set_messages_admins_only",
        {
            title: "Restrict messaging to admins",
            description: "Toggle whether only admins can send messages in a group.",
            inputSchema: { groupId: z.string(), adminsOnly: z.boolean() },
            annotations: { openWorldHint: true },
        },
        async ({ groupId, adminsOnly }) =>
            run(() => svc.setMessagesAdminsOnly(ctx.resolveClient(), groupId, adminsOnly))
    );

    server.registerTool(
        "wa_set_info_admins_only",
        {
            title: "Restrict group info edits to admins",
            description: "Toggle whether only admins can edit group info (title, description, photo).",
            inputSchema: { groupId: z.string(), adminsOnly: z.boolean() },
            annotations: { openWorldHint: true },
        },
        async ({ groupId, adminsOnly }) => run(() => svc.setInfoAdminsOnly(ctx.resolveClient(), groupId, adminsOnly))
    );

    server.registerTool(
        "wa_set_add_members_admins_only",
        {
            title: "Restrict adding members to admins",
            description: "Toggle whether only admins can add new members to a group.",
            inputSchema: { groupId: z.string(), adminsOnly: z.boolean() },
            annotations: { openWorldHint: true },
        },
        async ({ groupId, adminsOnly }) =>
            run(() => svc.setAddMembersAdminsOnly(ctx.resolveClient(), groupId, adminsOnly))
    );

    server.registerTool(
        "wa_get_group_invite_code",
        {
            title: "Get group invite link",
            description: "Get the invite code and shareable link for a group.",
            inputSchema: { groupId: z.string() },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ groupId }) => run(() => svc.getGroupInviteCode(ctx.resolveClient(), groupId))
    );

    server.registerTool(
        "wa_revoke_group_invite",
        {
            title: "Revoke group invite",
            description: "Invalidate the current group invite link and generate a new one.",
            inputSchema: { groupId: z.string() },
            annotations: { openWorldHint: true },
        },
        async ({ groupId }) => run(() => svc.revokeGroupInvite(ctx.resolveClient(), groupId))
    );

    server.registerTool(
        "wa_leave_group",
        {
            title: "Leave group",
            description: "Make the connected account leave a group. Irreversible without a new invite.",
            inputSchema: { groupId: z.string() },
            annotations: { destructiveHint: true, openWorldHint: true },
        },
        async ({ groupId }) => run(() => svc.leaveGroup(ctx.resolveClient(), groupId))
    );

    server.registerTool(
        "wa_list_membership_requests",
        {
            title: "List membership requests",
            description: "List pending join requests for a group.",
            inputSchema: { groupId: z.string() },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ groupId }) => run(() => svc.listMembershipRequests(ctx.resolveClient(), groupId))
    );

    server.registerTool(
        "wa_approve_membership_requests",
        {
            title: "Approve membership requests",
            description: "Approve join requests. Omit requesterIds to approve all pending requests.",
            inputSchema: { groupId: z.string(), requesterIds: z.array(z.string()).optional() },
            annotations: { openWorldHint: true },
        },
        async ({ groupId, requesterIds }) =>
            run(() => svc.approveMembershipRequests(ctx.resolveClient(), groupId, requesterIds))
    );

    server.registerTool(
        "wa_reject_membership_requests",
        {
            title: "Reject membership requests",
            description: "Reject join requests. Omit requesterIds to reject all pending requests.",
            inputSchema: { groupId: z.string(), requesterIds: z.array(z.string()).optional() },
            annotations: { destructiveHint: true, openWorldHint: true },
        },
        async ({ groupId, requesterIds }) =>
            run(() => svc.rejectMembershipRequests(ctx.resolveClient(), groupId, requesterIds))
    );

    server.registerTool(
        "wa_accept_group_invite",
        {
            title: "Join group via invite",
            description: "Join a group using an invite code.",
            inputSchema: { inviteCode: z.string() },
            annotations: { openWorldHint: true },
        },
        async ({ inviteCode }) => run(() => svc.acceptGroupInvite(ctx.resolveClient(), inviteCode))
    );

    server.registerTool(
        "wa_get_group_invite_info",
        {
            title: "Get group invite info",
            description: "Inspect a group invite code without joining.",
            inputSchema: { inviteCode: z.string() },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ inviteCode }) => run(() => svc.getGroupInviteInfo(ctx.resolveClient(), inviteCode))
    );
};
