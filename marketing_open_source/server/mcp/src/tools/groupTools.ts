import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import * as svc from "../whatsappService";
import { defineTool, type McpContext } from "../helpers";
import { errResult } from "../../../config/src/apiResult";
import { patchConversation } from "../../../inbox";
import { inboxConversation } from "./whatsappShared";

const ids = z.array(z.string()).min(1);

/** Requests to act on: the ids given, or every pending one when all is true. */
const requestTarget = (requesterIds: string[] | undefined, all: boolean | undefined) => {
    if (requesterIds?.length && all) return errResult("invalid_input", "Pass requesterIds or all: true, not both.");
    if (requesterIds?.length) return { requesterIds };
    if (all === true) return { requesterIds: undefined };
    return errResult("invalid_input", "Pass requesterIds, or all: true to act on every pending request.");
};

/** Group admin tools: create, members, settings, invites, join requests. */
export const registerGroupTools = (server: McpServer, ctx: McpContext): void => {
    defineTool(server, {
        name: "wa_create_group",
        title: "Create group",
        description: "Create a WhatsApp group with a title and the first members. The members are notified.",
        scope: "write",
        sends: true,
        inputSchema: { title: z.string(), participantIds: ids },
        handler: ({ title, participantIds }) => svc.createGroup(ctx.resolveClient(), title, participantIds),
    });

    defineTool(server, {
        name: "wa_get_group",
        title: "Get group",
        description: "Group details: members, owner and description.",
        scope: "read",
        inputSchema: { groupId: z.string() },
        handler: ({ groupId }) => svc.getGroup(ctx.resolveClient(), groupId),
    });

    defineTool(server, {
        name: "wa_add_participants",
        title: "Add group participants",
        description: "Add people to a group (you must be an admin). They are notified.",
        scope: "write",
        sends: true,
        inputSchema: { groupId: z.string(), participantIds: ids },
        handler: ({ groupId, participantIds }) => svc.addParticipants(ctx.resolveClient(), groupId, participantIds),
    });

    defineTool(server, {
        name: "wa_remove_participants",
        title: "Remove group participants",
        description: "Remove people from a group (you must be an admin).",
        scope: "admin",
        destructive: true,
        sends: true,
        inputSchema: { groupId: z.string(), participantIds: ids },
        handler: ({ groupId, participantIds }) => svc.removeParticipants(ctx.resolveClient(), groupId, participantIds),
    });

    defineTool(server, {
        name: "wa_promote_participants",
        title: "Promote participants to admin",
        description: "Make members group admins.",
        scope: "write",
        sends: true,
        inputSchema: { groupId: z.string(), participantIds: ids },
        handler: ({ groupId, participantIds }) => svc.promoteParticipants(ctx.resolveClient(), groupId, participantIds),
    });

    defineTool(server, {
        name: "wa_demote_participants",
        title: "Demote participants",
        description: "Turn group admins back into regular members.",
        scope: "write",
        sends: true,
        inputSchema: { groupId: z.string(), participantIds: ids },
        handler: ({ groupId, participantIds }) => svc.demoteParticipants(ctx.resolveClient(), groupId, participantIds),
    });

    defineTool(server, {
        name: "wa_set_group_subject",
        title: "Set group subject",
        description: "Rename a group. Members see it.",
        scope: "write",
        sends: true,
        inputSchema: { groupId: z.string(), subject: z.string() },
        handler: ({ groupId, subject }) => svc.setGroupSubject(ctx.resolveClient(), groupId, subject),
    });

    defineTool(server, {
        name: "wa_set_group_description",
        title: "Set group description",
        description: "Change a group's description. Members see it.",
        scope: "write",
        sends: true,
        inputSchema: { groupId: z.string(), description: z.string() },
        handler: ({ groupId, description }) => svc.setGroupDescription(ctx.resolveClient(), groupId, description),
    });

    defineTool(server, {
        name: "wa_set_messages_admins_only",
        title: "Restrict messaging to admins",
        description: "Choose whether only admins can send messages in a group.",
        scope: "write",
        inputSchema: { groupId: z.string(), adminsOnly: z.boolean() },
        handler: ({ groupId, adminsOnly }) => svc.setMessagesAdminsOnly(ctx.resolveClient(), groupId, adminsOnly),
    });

    defineTool(server, {
        name: "wa_set_info_admins_only",
        title: "Restrict group info edits to admins",
        description: "Choose whether only admins can edit group info (title, description, photo).",
        scope: "write",
        inputSchema: { groupId: z.string(), adminsOnly: z.boolean() },
        handler: ({ groupId, adminsOnly }) => svc.setInfoAdminsOnly(ctx.resolveClient(), groupId, adminsOnly),
    });

    defineTool(server, {
        name: "wa_set_add_members_admins_only",
        title: "Restrict adding members to admins",
        description: "Choose whether only admins can add new members to a group.",
        scope: "write",
        inputSchema: { groupId: z.string(), adminsOnly: z.boolean() },
        handler: ({ groupId, adminsOnly }) => svc.setAddMembersAdminsOnly(ctx.resolveClient(), groupId, adminsOnly),
    });

    defineTool(server, {
        name: "wa_get_group_invite_code",
        title: "Get group invite link",
        description: "The invite code and link for a group.",
        scope: "read",
        inputSchema: { groupId: z.string() },
        handler: ({ groupId }) => svc.getGroupInviteCode(ctx.resolveClient(), groupId),
    });

    defineTool(server, {
        name: "wa_revoke_group_invite",
        title: "Revoke group invite",
        description: "Stop the current invite link working and make a new one.",
        scope: "write",
        inputSchema: { groupId: z.string() },
        handler: ({ groupId }) => svc.revokeGroupInvite(ctx.resolveClient(), groupId),
    });

    defineTool(server, {
        name: "wa_leave_group",
        title: "Leave group",
        description: "Leave a group. Rejoining needs a new invite. The dashboard inbox marks the chat closed.",
        scope: "admin",
        destructive: true,
        sends: true,
        inputSchema: { groupId: z.string() },
        handler: async ({ groupId }) => {
            const result = await svc.leaveGroup(ctx.resolveClient(), groupId);
            const conv = await inboxConversation(groupId);
            if (conv) await patchConversation(conv.id, { status: "closed" }).catch(() => null);
            return result;
        },
    });

    defineTool(server, {
        name: "wa_list_membership_requests",
        title: "List membership requests",
        description: "Pending requests to join a group.",
        scope: "read",
        inputSchema: { groupId: z.string() },
        handler: ({ groupId }) => svc.listMembershipRequests(ctx.resolveClient(), groupId),
    });

    defineTool(server, {
        name: "wa_approve_membership_requests",
        title: "Approve membership requests",
        description: "Approve join requests: pass requesterIds, or all: true for every pending request.",
        scope: "write",
        sends: true,
        inputSchema: { groupId: z.string(), requesterIds: z.array(z.string()).optional(), all: z.boolean().optional() },
        handler: ({ groupId, requesterIds, all }) => {
            const target = requestTarget(requesterIds, all);
            if ("error" in target) return target;
            return svc.approveMembershipRequests(ctx.resolveClient(), groupId, target.requesterIds);
        },
    });

    defineTool(server, {
        name: "wa_reject_membership_requests",
        title: "Reject membership requests",
        description: "Reject join requests: pass requesterIds, or all: true for every pending request.",
        scope: "write",
        inputSchema: { groupId: z.string(), requesterIds: z.array(z.string()).optional(), all: z.boolean().optional() },
        handler: ({ groupId, requesterIds, all }) => {
            const target = requestTarget(requesterIds, all);
            if ("error" in target) return target;
            return svc.rejectMembershipRequests(ctx.resolveClient(), groupId, target.requesterIds);
        },
    });

    defineTool(server, {
        name: "wa_accept_group_invite",
        title: "Join group via invite",
        description: "Join a group with an invite code. Members see you join.",
        scope: "write",
        sends: true,
        inputSchema: { inviteCode: z.string() },
        handler: ({ inviteCode }) => svc.acceptGroupInvite(ctx.resolveClient(), inviteCode),
    });

    defineTool(server, {
        name: "wa_get_group_invite_info",
        title: "Get group invite info",
        description: "Look at a group invite code without joining.",
        scope: "read",
        inputSchema: { inviteCode: z.string() },
        handler: ({ inviteCode }) => svc.getGroupInviteInfo(ctx.resolveClient(), inviteCode),
    });
};
