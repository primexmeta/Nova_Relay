import { fetchAbout } from "../../inbox/contacts";
import { Location, Poll } from "whatsapp-web.js";
import type { Client, Chat, GroupChat, Contact, Message, Label } from "whatsapp-web.js";

/**
 * whatsappService
 * ----------------
 * Thin, pure wrappers around the `whatsapp-web.js` Client methods that the rest
 * of the backend does not yet use (Phase 2). Every function takes an already
 * resolved, ready `Client` as its first argument so it stays trivially testable
 * with a fake client. Functions return plain, JSON-serialisable DTOs — never the
 * raw library objects (which carry methods and circular references).
 *
 * Errors from the underlying library are allowed to propagate; the MCP tool
 * layer is responsible for catching and formatting them for the caller.
 */

// ---------------------------------------------------------------------------
// DTO mappers
// ---------------------------------------------------------------------------

export const mapContact = (c: Contact) => ({
    id: c.id?._serialized ?? null,
    number: c.number ?? null,
    name: c.name ?? null,
    pushname: c.pushname ?? null,
    shortName: c.shortName ?? null,
    isMe: c.isMe,
    isMyContact: c.isMyContact,
    isUser: c.isUser,
    isGroup: c.isGroup,
    isWAContact: c.isWAContact,
    isBusiness: c.isBusiness,
    isEnterprise: c.isEnterprise,
    isBlocked: c.isBlocked,
    labels: c.labels ?? [],
});

export const mapChat = (c: Chat) => ({
    id: c.id?._serialized ?? null,
    name: c.name,
    isGroup: c.isGroup,
    isReadOnly: c.isReadOnly,
    isMuted: c.isMuted,
    muteExpiration: c.muteExpiration,
    unreadCount: c.unreadCount,
    timestamp: c.timestamp,
    archived: c.archived,
    pinned: c.pinned,
    isLocked: c.isLocked,
    lastMessage: c.lastMessage
        ? { body: c.lastMessage.body, timestamp: c.lastMessage.timestamp, fromMe: c.lastMessage.fromMe }
        : null,
});

export const mapMessage = (m: Message) => ({
    id: m.id?._serialized ?? null,
    body: m.body,
    type: m.type,
    from: m.from,
    to: m.to,
    author: m.author ?? null,
    fromMe: m.fromMe,
    hasMedia: m.hasMedia,
    hasQuotedMsg: m.hasQuotedMsg,
    hasReaction: m.hasReaction,
    isForwarded: m.isForwarded,
    isStarred: m.isStarred,
    ack: m.ack,
    timestamp: m.timestamp,
    mentionedIds: m.mentionedIds ?? [],
    links: m.links ?? [],
});

export const mapGroup = (g: GroupChat) => ({
    ...mapChat(g),
    owner: g.owner?._serialized ?? null,
    description: g.description ?? null,
    createdAt: g.createdAt ?? null,
    participants: (g.participants ?? []).map((p: any) => ({
        id: p?.id?._serialized ?? null,
        isAdmin: p?.isAdmin ?? false,
        isSuperAdmin: p?.isSuperAdmin ?? false,
    })),
});

export const mapLabel = (l: Label) => ({
    id: l.id,
    name: l.name,
    hexColor: l.hexColor,
});

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/** Resolve a chat and assert it is a group, returning it typed as GroupChat. */
const requireGroup = async (client: Client, groupId: string): Promise<GroupChat> => {
    const chat = await client.getChatById(groupId);
    if (!chat.isGroup) throw new Error(`Chat ${groupId} is not a group`);
    return chat as GroupChat;
};

// ---------------------------------------------------------------------------
// Contacts
// ---------------------------------------------------------------------------

export const listContacts = async (client: Client, limit?: number) => {
    const contacts = await client.getContacts();
    const sliced = typeof limit === "number" ? contacts.slice(0, limit) : contacts;
    return sliced.map(mapContact);
};

export const getContact = async (client: Client, contactId: string) =>
    mapContact(await client.getContactById(contactId));

export const getProfilePicUrl = async (client: Client, contactId: string) => {
    const url = await client.getProfilePicUrl(contactId);
    return { contactId, profilePicUrl: url ?? null };
};

export const isRegisteredUser = async (client: Client, contactId: string) => ({
    contactId,
    isRegistered: await client.isRegisteredUser(contactId),
});

export const listBlockedContacts = async (client: Client) =>
    (await client.getBlockedContacts()).map(mapContact);

export const blockContact = async (client: Client, contactId: string) => {
    const contact = await client.getContactById(contactId);
    return { contactId, blocked: await contact.block() };
};

export const unblockContact = async (client: Client, contactId: string) => {
    const contact = await client.getContactById(contactId);
    return { contactId, unblocked: await contact.unblock() };
};

export const getCommonGroups = async (client: Client, contactId: string) => {
    const groups = await client.getCommonGroups(contactId);
    return groups.map((g) => g._serialized);
};

export const getCountryCode = async (client: Client, number: string) => ({
    number,
    countryCode: await client.getCountryCode(number),
});

export const getFormattedNumber = async (client: Client, number: string) => ({
    number,
    formatted: await client.getFormattedNumber(number),
});

export const getContactAbout = async (client: Client, contactId: string) => {
    const about = await fetchAbout(client, contactId);
    return { contactId, about: about?.text ?? null, set_at: about?.setAt ?? null };
};

export const getContactDeviceCount = async (client: Client, userId: string) => ({
    userId,
    deviceCount: await client.getContactDeviceCount(userId),
});

export const setCustomerNote = async (client: Client, contactId: string, note: string) => {
    await client.addOrEditCustomerNote(contactId, note);
    return { contactId, saved: true };
};

// WhatsApp Web internals change under whatsapp-web.js; turn their raw errors into plain words.
const insideWhatsAppWeb = (e: unknown) => /is not a function|Cannot read properties of undefined|^t$/.test(e instanceof Error ? e.message : String(e));
const plainWaError = async <T>(fn: () => Promise<T>, message: string): Promise<T> => {
    try {
        return await fn();
    } catch (e) {
        throw insideWhatsAppWeb(e) ? new Error(message) : e;
    }
};

export const getCustomerNote = async (client: Client, contactId: string) =>
    plainWaError(() => client.getCustomerNote(contactId), "Customer notes are not available: they need a WhatsApp Business account, and this WhatsApp Web version does not offer them.");

export const saveAddressbookContact = async (
    client: Client,
    phoneNumber: string,
    firstName: string,
    lastName: string,
    syncToAddressbook?: boolean
) => {
    await client.saveOrEditAddressbookContact(phoneNumber, firstName, lastName, syncToAddressbook ?? false);
    return { phoneNumber, saved: true };
};

export const deleteAddressbookContact = async (client: Client, phoneNumber: string) => {
    await client.deleteAddressbookContact(phoneNumber);
    return { phoneNumber, deleted: true };
};

// ---------------------------------------------------------------------------
// Chats
// ---------------------------------------------------------------------------

export const listChats = async (client: Client, limit?: number) => {
    const chats = await client.getChats();
    const sliced = typeof limit === "number" ? chats.slice(0, limit) : chats;
    return sliced.map(mapChat);
};

export const getChat = async (client: Client, chatId: string) => {
    const chat = await client.getChatById(chatId);
    return chat.isGroup ? mapGroup(chat as GroupChat) : mapChat(chat);
};

export const archiveChat = async (client: Client, chatId: string) => ({
    chatId,
    archived: await client.archiveChat(chatId),
});

export const unarchiveChat = async (client: Client, chatId: string) => ({
    chatId,
    archived: await client.unarchiveChat(chatId),
});

export const pinChat = async (client: Client, chatId: string) => ({
    chatId,
    pinned: await client.pinChat(chatId),
});

export const unpinChat = async (client: Client, chatId: string) => ({
    chatId,
    pinned: await client.unpinChat(chatId),
});

export const muteChat = async (client: Client, chatId: string, unmuteDateIso?: string) => {
    const unmuteDate = unmuteDateIso ? new Date(unmuteDateIso) : undefined;
    return client.muteChat(chatId, unmuteDate);
};

export const unmuteChat = async (client: Client, chatId: string) => client.unmuteChat(chatId);

export const markChatUnread = async (client: Client, chatId: string) => {
    await client.markChatUnread(chatId);
    return { chatId, markedUnread: true };
};

export const markChatSeen = async (client: Client, chatId: string) => ({
    chatId,
    seen: await client.sendSeen(chatId),
});

export const getPinnedMessages = async (client: Client, chatId: string) =>
    (await plainWaError(() => client.getPinnedMessages(chatId), "Could not read pinned messages: the current WhatsApp Web version does not support it yet.")).map(mapMessage);

export const fetchMessages = async (
    client: Client,
    chatId: string,
    limit?: number,
    fromMe?: boolean
) => {
    const chat = await client.getChatById(chatId);
    const messages = await chat.fetchMessages({ limit: limit ?? 20, fromMe });
    return messages.map(mapMessage);
};

export const clearChat = async (client: Client, chatId: string) => {
    const chat = await client.getChatById(chatId);
    return { chatId, cleared: await chat.clearMessages() };
};

export const deleteChat = async (client: Client, chatId: string) => {
    const chat = await client.getChatById(chatId);
    return { chatId, deleted: await chat.delete() };
};

export const syncHistory = async (client: Client, chatId: string) => ({
    chatId,
    synced: await client.syncHistory(chatId),
});

// ---------------------------------------------------------------------------
// Messages
// ---------------------------------------------------------------------------

export const getMessage = async (client: Client, messageId: string) =>
    mapMessage(await client.getMessageById(messageId));

export const searchMessages = async (
    client: Client,
    query: string,
    chatId?: string,
    limit?: number,
    page?: number
) => {
    const messages = await client.searchMessages(query, { chatId, limit, page });
    return messages.map(mapMessage);
};

export const reactToMessage = async (client: Client, messageId: string, reaction: string) => {
    const message = await client.getMessageById(messageId);
    await message.react(reaction);
    return { messageId, reaction, reacted: true };
};

export const replyToMessage = async (client: Client, messageId: string, content: string) => {
    const message = await client.getMessageById(messageId);
    return mapMessage(await message.reply(content));
};

export const forwardMessage = async (client: Client, messageId: string, toChatId: string) => {
    const message = await client.getMessageById(messageId);
    await message.forward(toChatId);
    return { messageId, toChatId, forwarded: true };
};

export const editMessage = async (client: Client, messageId: string, content: string) => {
    const message = await client.getMessageById(messageId);
    const edited = await message.edit(content);
    return edited ? mapMessage(edited) : { messageId, edited: false };
};

export const deleteMessage = async (client: Client, messageId: string, everyone?: boolean) => {
    const message = await client.getMessageById(messageId);
    await message.delete(everyone ?? false);
    return { messageId, deleted: true, everyone: everyone ?? false };
};

export const starMessage = async (client: Client, messageId: string) => {
    const message = await client.getMessageById(messageId);
    await message.star();
    return { messageId, starred: true };
};

export const unstarMessage = async (client: Client, messageId: string) => {
    const message = await client.getMessageById(messageId);
    await message.unstar();
    return { messageId, starred: false };
};

export const getMessageInfo = async (client: Client, messageId: string) => {
    const message = await client.getMessageById(messageId);
    return message.getInfo();
};

export const getMessageReactions = async (client: Client, messageId: string) => {
    const message = await client.getMessageById(messageId);
    return message.getReactions();
};

// ---------------------------------------------------------------------------
// Groups (admin)
// ---------------------------------------------------------------------------

export const createGroup = async (client: Client, title: string, participantIds: string[]) => {
    const result = await client.createGroup(title, participantIds);
    return result;
};

export const getGroup = async (client: Client, groupId: string) =>
    mapGroup(await requireGroup(client, groupId));

export const addParticipants = async (client: Client, groupId: string, participantIds: string[]) => {
    const group = await requireGroup(client, groupId);
    return group.addParticipants(participantIds);
};

export const removeParticipants = async (client: Client, groupId: string, participantIds: string[]) => {
    const group = await requireGroup(client, groupId);
    return group.removeParticipants(participantIds);
};

export const promoteParticipants = async (client: Client, groupId: string, participantIds: string[]) => {
    const group = await requireGroup(client, groupId);
    return group.promoteParticipants(participantIds);
};

export const demoteParticipants = async (client: Client, groupId: string, participantIds: string[]) => {
    const group = await requireGroup(client, groupId);
    return group.demoteParticipants(participantIds);
};

export const setGroupSubject = async (client: Client, groupId: string, subject: string) => {
    const group = await requireGroup(client, groupId);
    return { groupId, updated: await group.setSubject(subject) };
};

export const setGroupDescription = async (client: Client, groupId: string, description: string) => {
    const group = await requireGroup(client, groupId);
    return { groupId, updated: await group.setDescription(description) };
};

export const setMessagesAdminsOnly = async (client: Client, groupId: string, adminsOnly: boolean) => {
    const group = await requireGroup(client, groupId);
    return { groupId, updated: await group.setMessagesAdminsOnly(adminsOnly) };
};

export const setInfoAdminsOnly = async (client: Client, groupId: string, adminsOnly: boolean) => {
    const group = await requireGroup(client, groupId);
    return { groupId, updated: await group.setInfoAdminsOnly(adminsOnly) };
};

export const setAddMembersAdminsOnly = async (client: Client, groupId: string, adminsOnly: boolean) => {
    const group = await requireGroup(client, groupId);
    return { groupId, updated: await group.setAddMembersAdminsOnly(adminsOnly) };
};

export const getGroupInviteCode = async (client: Client, groupId: string) => {
    const group = await requireGroup(client, groupId);
    const code = await plainWaError(() => group.getInviteCode(), "Could not get the invite code: you must be a group admin, and the current WhatsApp Web version may not support it.");
    return { groupId, inviteCode: code, inviteLink: `https://chat.whatsapp.com/${code}` };
};

export const revokeGroupInvite = async (client: Client, groupId: string) => {
    const group = await requireGroup(client, groupId);
    await group.revokeInvite();
    return { groupId, revoked: true };
};

export const leaveGroup = async (client: Client, groupId: string) => {
    const group = await requireGroup(client, groupId);
    await group.leave();
    return { groupId, left: true };
};

export const listMembershipRequests = async (client: Client, groupId: string) => {
    const group = await requireGroup(client, groupId);
    return group.getGroupMembershipRequests();
};

export const approveMembershipRequests = async (
    client: Client,
    groupId: string,
    requesterIds?: string[]
) => {
    const group = await requireGroup(client, groupId);
    return group.approveGroupMembershipRequests({
        requesterIds: requesterIds && requesterIds.length ? requesterIds : null,
        sleep: null,
    });
};

export const rejectMembershipRequests = async (
    client: Client,
    groupId: string,
    requesterIds?: string[]
) => {
    const group = await requireGroup(client, groupId);
    return group.rejectGroupMembershipRequests({
        requesterIds: requesterIds && requesterIds.length ? requesterIds : null,
        sleep: null,
    });
};

export const acceptGroupInvite = async (client: Client, inviteCode: string) => ({
    inviteCode,
    joinedGroupId: await client.acceptInvite(inviteCode),
});

export const getGroupInviteInfo = async (client: Client, inviteCode: string) =>
    plainWaError(() => client.getInviteInfo(inviteCode), "No group found for that invite code, or the link was reset.");

// ---------------------------------------------------------------------------
// Rich content (send)
// ---------------------------------------------------------------------------

export const sendLocation = async (
    client: Client,
    chatId: string,
    latitude: number,
    longitude: number,
    name?: string,
    address?: string,
    url?: string
) => {
    const location = new Location(latitude, longitude, { name, address, url });
    return mapMessage(await client.sendMessage(chatId, location));
};

export const sendPoll = async (
    client: Client,
    chatId: string,
    question: string,
    options: string[],
    allowMultipleAnswers?: boolean
) => {
    const poll = new Poll(question, options, {
        allowMultipleAnswers: allowMultipleAnswers ?? false,
        messageSecret: undefined,
    });
    return mapMessage(await client.sendMessage(chatId, poll));
};

export const getPollVotes = async (client: Client, messageId: string) => {
    const message = await client.getMessageById(messageId);
    return message.getPollVotes();
};

export const sendContactCard = async (client: Client, chatId: string, contactId: string) => {
    const contact = await client.getContactById(contactId);
    return mapMessage(await client.sendMessage(chatId, contact));
};

// ---------------------------------------------------------------------------
// Labels (WhatsApp Business)
// ---------------------------------------------------------------------------

export const listLabels = async (client: Client) => (await client.getLabels()).map(mapLabel);

export const getChatLabels = async (client: Client, chatId: string) =>
    (await client.getChatLabels(chatId)).map(mapLabel);

export const getChatsByLabel = async (client: Client, labelId: string) =>
    (await client.getChatsByLabelId(labelId)).map(mapChat);

export const setChatLabels = async (client: Client, chatIds: string[], labelIds: string[]) => {
    await client.addOrRemoveLabels(labelIds, chatIds);
    return { chatIds, labelIds, updated: true };
};

// ---------------------------------------------------------------------------
// Presence / profile
// ---------------------------------------------------------------------------

export const setPresence = async (client: Client, available: boolean) => {
    if (available) await client.sendPresenceAvailable();
    else await client.sendPresenceUnavailable();
    return { available };
};

export const setStatus = async (client: Client, status: string) => {
    await client.setStatus(status);
    return { status, updated: true };
};

export const setDisplayName = async (client: Client, displayName: string) => ({
    displayName,
    updated: await client.setDisplayName(displayName),
});

export const sendTypingState = async (
    client: Client,
    chatId: string,
    state: "typing" | "recording" | "stop"
) => {
    const chat = await client.getChatById(chatId);
    if (state === "typing") await chat.sendStateTyping();
    else if (state === "recording") await chat.sendStateRecording();
    else await chat.clearState();
    return { chatId, state };
};

// ---------------------------------------------------------------------------
// Session / health
// ---------------------------------------------------------------------------

export const getState = async (client: Client) => ({ state: await client.getState() });

export const getWWebVersion = async (client: Client) => ({
    wwebVersion: await client.getWWebVersion(),
});

export const getConnectionInfo = async (client: Client) => {
    const state = await client.getState().catch(() => null);
    const info = client.info;
    return {
        state,
        connected: state === "CONNECTED",
        me: info
            ? {
                  id: info.wid?._serialized ?? null,
                  number: info.wid?.user ? `+${info.wid.user}` : null,
                  pushname: info.pushname ?? null,
                  platform: info.platform ?? null,
              }
            : null,
    };
};
