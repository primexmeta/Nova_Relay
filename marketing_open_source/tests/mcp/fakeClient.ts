import type { Client } from "whatsapp-web.js";

/**
 * A minimal in-memory fake of the whatsapp-web.js `Client`, implementing just
 * the methods exercised by the MCP end-to-end tests. It returns objects shaped
 * like the real library's Contact/Chat/GroupChat/Message so the service-layer
 * DTO mappers behave exactly as they would in production — without a browser,
 * a phone, or a real WhatsApp session.
 */

const cid = (id: string) => {
    const [user, server] = id.split("@");
    return { _serialized: id, user: user ?? id, server: server ?? "c.us" };
};

const fakeMessage = (id: string, body: string, overrides: Record<string, unknown> = {}) => ({
    id: cid(id),
    body,
    type: "chat",
    from: "919999999999@c.us",
    to: "918888888888@c.us",
    author: null,
    fromMe: false,
    hasMedia: false,
    hasQuotedMsg: false,
    hasReaction: false,
    isForwarded: false,
    isStarred: false,
    ack: 1,
    timestamp: 1700000000,
    mentionedIds: [],
    links: [],
    react: async () => undefined,
    reply: async (content: string) => fakeMessage(`${id}-reply`, content),
    ...overrides,
});

const fakeContact = (id: string, name: string) => ({
    id: cid(id),
    number: cid(id).user,
    name,
    pushname: name,
    shortName: name,
    isMe: false,
    isMyContact: true,
    isUser: true,
    isGroup: false,
    isWAContact: true,
    isBusiness: false,
    isEnterprise: false,
    isBlocked: false,
    labels: [],
    getProfilePicUrl: async () => `https://example.test/pic/${cid(id).user}.jpg`,
    getAbout: async () => "Available",
    block: async () => true,
    unblock: async () => true,
});

const baseChatFields = (id: string, name: string) => ({
    id: cid(id),
    name,
    isReadOnly: false,
    isMuted: false,
    muteExpiration: 0,
    unreadCount: 0,
    timestamp: 1700000000,
    archived: false,
    pinned: false,
    isLocked: false,
    lastMessage: { body: "hi", timestamp: 1700000000, fromMe: false },
});

const fakePersonalChat = (id: string, name: string) => ({
    ...baseChatFields(id, name),
    isGroup: false,
    fetchMessages: async ({ limit }: { limit?: number; fromMe?: boolean }) =>
        Array.from({ length: Math.min(limit ?? 3, 3) }, (_v, i) =>
            fakeMessage(`msg-${i}@${id}`, `message ${i}`)
        ),
    clearMessages: async () => true,
    delete: async () => true,
});

const fakeGroupChat = (id: string, name: string) => ({
    ...baseChatFields(id, name),
    isGroup: true,
    owner: cid("918888888888@c.us"),
    description: "A test group",
    createdAt: new Date("2024-01-01T00:00:00.000Z"),
    participants: [
        { id: cid("918888888888@c.us"), isAdmin: true, isSuperAdmin: true },
        { id: cid("919999999999@c.us"), isAdmin: false, isSuperAdmin: false },
    ],
    addParticipants: async (ids: string[]) =>
        Object.fromEntries(ids.map((p) => [p, { code: 200, message: "added" }])),
    removeParticipants: async () => ({ status: 200 }),
    promoteParticipants: async () => ({ status: 200 }),
    demoteParticipants: async () => ({ status: 200 }),
    setSubject: async () => true,
    setDescription: async () => true,
    getInviteCode: async () => "ABCDEF123456",
    revokeInvite: async () => undefined,
    leave: async () => undefined,
});

export const makeFakeClient = (): Client => {
    const fake = {
        // session / health
        info: {
            wid: cid("918888888888@c.us"),
            pushname: "Marketing Bot",
            platform: "android",
        },
        getState: async () => "CONNECTED",
        getWWebVersion: async () => "2.3000.0",

        // contacts
        getContacts: async () => [
            fakeContact("919999999999@c.us", "Alice"),
            fakeContact("917777777777@c.us", "Bob"),
        ],
        getContactById: async (id: string) => fakeContact(id, "Alice"),
        getProfilePicUrl: async (id: string) => `https://example.test/pic/${cid(id).user}.jpg`,
        isRegisteredUser: async () => true,
        getCommonGroups: async () => [cid("120363000000000000@g.us")],
        getCountryCode: async () => "91",
        getFormattedNumber: async () => "+91 99999 99999",
        getBlockedContacts: async () => [],

        // chats
        getChats: async () => [
            fakePersonalChat("919999999999@c.us", "Alice"),
            fakeGroupChat("120363000000000000@g.us", "Test Group"),
        ],
        getChatById: async (id: string) =>
            id.endsWith("@g.us") ? fakeGroupChat(id, "Test Group") : fakePersonalChat(id, "Alice"),
        archiveChat: async () => true,
        unarchiveChat: async () => false,
        pinChat: async () => true,
        unpinChat: async () => false,
        sendSeen: async () => true,
        markChatUnread: async () => undefined,

        // messages
        getMessageById: async (id: string) => fakeMessage(id, "an existing message"),
        searchMessages: async () => [fakeMessage("search-1@c.us", "found message")],
        sendMessage: async (_chatId: string, _content: unknown) => fakeMessage("sent-1@c.us", "sent content"),

        // groups
        createGroup: async (title: string) => ({
            gid: cid("120363999999999999@g.us"),
            title,
            participants: {},
        }),

        // labels
        getLabels: async () => [{ id: "1", name: "Lead", hexColor: "#ff0000" }],
        getChatLabels: async () => [{ id: "1", name: "Lead", hexColor: "#ff0000" }],

        // presence / profile
        sendPresenceAvailable: async () => undefined,
        sendPresenceUnavailable: async () => undefined,
        setStatus: async () => undefined,
        setDisplayName: async () => true,
    };

    return fake as unknown as Client;
};
