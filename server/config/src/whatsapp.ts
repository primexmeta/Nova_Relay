import { Client, LocalAuth, MessageAck } from "whatsapp-web.js";
import type { GroupNotification, Message, MessageContent, MessageSendOptions, PollVote, Reaction } from "whatsapp-web.js";
import type { Response } from "express";
import * as fs from "fs";
import * as path from "path";
import { log } from "./logger";
import { chromePaths, resolveChromePath } from "./chrome";
import { processWhatsAppAutomation, processWhatsAppPollVote, processWhatsAppGroupMessage, processWhatsAppGroupMembership, processWhatsAppReaction } from "../../helpers";
import { downloadWithTimeout, ensureConversation, isSystemMessage, recordWebAck, recordWebMessage, refreshContact, setMessageDeleted, setMessageEdited, setMessageReaction, conversationByChatId, patchConversation as patchInboxConversation } from "../../inbox";
import { insertInboxMessage, updateSendingLogByMessageId, getConnection, updateConnection } from "../../data";
import { messageText } from "../../../lib/inbox/message-text";
import { wasAutomatedSend } from "./automatedSends";

/**
 * Force reload the WhatsApp Web page to recover from detached frame errors
 * @param client WhatsApp client instance
 * @returns true if page reloaded successfully, false otherwise
 */
const forcePageReload = async (client: Client): Promise<boolean> => {
    try {
        log.warning('Detached frame detected - forcing WhatsApp Web page reload...');
        
        // Access the puppeteer page and reload it
        const page = client.pupPage;
        if (!page) {
            log.error('Cannot access puppeteer page');
            return false;
        }
        
        // Reload the page
        await page.reload({ waitUntil: 'networkidle0', timeout: 30000 });
        log.success('WhatsApp Web page reloaded');
        
        // Wait for the client to reconnect
        log.info('Waiting for client to reconnect after reload...');
        await new Promise(resolve => setTimeout(resolve, 5000));
        
        // Check if connection is restored
        const state = await client.getState();
        if (state === 'CONNECTED') {
            log.success('WhatsApp client reconnected successfully after reload!');
            return true;
        } else {
            log.warning(`Client state after reload: ${state}`);
            return false;
        }
        
    } catch (error) {
        log.error(`Failed to reload page: ${error instanceof Error ? error.message : String(error)}`);
        return false;
    }
};

/**
 * After a send failed with the page's frame gone, the message may still have reached WhatsApp (the error can come after
 * the send itself). Look for it among the last messages this account sent in that chat since `sinceSec`.
 * Returns the message, null when it is surely not there, or "unknown" when the chat could not be read.
 */
const findSentCopy = async (
    client: Client,
    chatId: string,
    content: MessageContent,
    options: MessageSendOptions | undefined,
    sinceSec: number
): Promise<Message | null | "unknown"> => {
    try {
        const chat = await client.getChatById(chatId);
        const recent = await chat.fetchMessages({ limit: 15, fromMe: true });
        const text = typeof content === "string" ? content : (options?.caption ?? "");
        const isMedia = typeof content !== "string";
        return recent.find((m) => m.fromMe && m.timestamp >= sinceSec - 5 && (m.body ?? "") === text && (!isMedia || m.hasMedia)) ?? null;
    } catch {
        return "unknown";
    }
};

/**
 * Safely send a WhatsApp message with retry logic for detached frame errors. Before sending again it checks whether
 * the failed attempt got through after all, so a retry never sends the same message twice.
 * @param client WhatsApp client instance
 * @param chatId Chat ID to send message to
 * @param content Message content or MessageMedia
 * @param options Send options
 * @param maxRetries Maximum number of retry attempts (default: 3)
 * @returns Sent message object
 */
export const sendMessageWithRetry = async (
    client: Client,
    chatId: string,
    content: MessageContent,
    options?: MessageSendOptions,
    maxRetries: number = 3
): Promise<Message> => {
    let lastError: Error | null = null;
    const startedSec = Math.floor(Date.now() / 1000);

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            // Attempt to send the message
            const sentMessage = await client.sendMessage(chatId, content, options);
            
            // If successful, return the message
            if (attempt > 1) {
                log.success(`Message sent successfully on attempt ${attempt}`);
            }
            return sentMessage;
            
        } catch (error) {
            lastError = error as Error;
            const errorMessage = error instanceof Error ? error.message : String(error);
            
            // Check if it's a detached frame error or similar recoverable error
            const isDetachedFrameError = 
                errorMessage.includes('detached Frame') ||
                errorMessage.includes('Execution context was destroyed') ||
                errorMessage.includes('Session closed') ||
                errorMessage.includes('Target closed');
            
            if (isDetachedFrameError && attempt < maxRetries) {
                log.error(`Detached frame error on attempt ${attempt}/${maxRetries}: ${errorMessage}`);
                
                // Force page reload to recover from detached frame
                const reloaded = await forcePageReload(client);
                
                if (!reloaded) {
                    log.error('Failed to reload page, continuing to retry...');
                    // Wait a bit before retrying anyway
                    await new Promise(resolve => setTimeout(resolve, 3000));
                }
                
                // did the failed attempt reach WhatsApp anyway? then it is sent: do not send it again
                let copy = await findSentCopy(client, chatId, content, options, startedSec);
                if (copy === "unknown") {
                    await new Promise((resolve) => setTimeout(resolve, 3000));
                    copy = await findSentCopy(client, chatId, content, options, startedSec);
                }
                if (copy === "unknown") {
                    throw new Error(`Delivery unknown after a WhatsApp page error (${errorMessage}); not sent again to avoid a duplicate`);
                }
                if (copy) {
                    log.success("The message had been sent before the error; not sending it again");
                    return copy;
                }

                log.info(`Retrying message send (attempt ${attempt + 1}/${maxRetries})...`);
                
            } else if (attempt === maxRetries) {
                // Last attempt failed
                throw new Error(`Failed after ${maxRetries} attempts. Last error: ${errorMessage}`);
            } else {
                // Non-recoverable error, throw immediately
                throw error;
            }
        }
    }
    
    // This should never be reached, but TypeScript needs it
    throw lastError || new Error('Unknown error in sendMessageWithRetry');
};

// ---------------------------------------------------------------------------
// The one WhatsApp Web session (QR-linked) this server runs
// ---------------------------------------------------------------------------

export type SessionStatus = "off" | "initializing" | "qr" | "authenticated" | "ready" | "error";

/** LocalAuth saves the login under <WWEBJS_AUTH_DIR>/session-default. */
const AUTH_CLIENT_ID = "default";
const authDir = (): string => process.env.WWEBJS_AUTH_DIR?.trim() || ".wwebjs_auth";

class WhatsAppSession {
    client: Client | null = null;
    currentQR: string | null = null;
    sseClients: Response[] = [];
    isReady = false;
    /** Unix timestamp (seconds) when the client last became ready — used to ignore replayed old messages */
    readyAt = 0;
    /** set while a start/restart is in flight so two callers do not launch two browsers */
    starting = false;
    /** true from the moment the phone scans the QR until the session is ready (WhatsApp is pairing and syncing) */
    linking = false;
    /** set on the first "authenticated" of a link; whatsapp-web.js repeats the event while the first history sync runs */
    authenticated = false;
}

const session = new WhatsAppSession();

/**
 * The real phone number behind a chat. Most contacts now arrive under a private "@lid" id instead of their number;
 * WhatsApp can tell us the number, so look it up once per contact and remember it.
 */
const phoneCache = new Map<string, string | null>();
const phoneForChat = async (client: Client, chatId: string | undefined): Promise<string | null> => {
    if (!chatId?.endsWith("@lid")) return null;
    if (phoneCache.has(chatId)) return phoneCache.get(chatId) ?? null;
    try {
        const [pair] = await client.getContactLidAndPhone([chatId]);
        const pn = pair?.pn ?? null;
        phoneCache.set(chatId, pn);
        return pn;
    } catch {
        return null;
    }
};

/**
 * A person replied in a personal chat (typed on the phone, in the dashboard inbox, or sent through the API or MCP):
 * pause every bot in that chat so they do not talk over the person. Bot and campaign sends are marked in
 * automatedSends and do not count. Waits a moment first: the send call that marks a message by id may still be running.
 */
const pauseBotsIfPersonReplied = async (client: Client, msg: Message): Promise<void> => {
    try {
        const chatId = msg.to;
        if (!chatId || chatId.endsWith("@g.us") || chatId.endsWith("@newsletter") || chatId === "status@broadcast") return;
        if (isSystemMessage(String(msg.type))) return;
        // messages caught up after a restart are old news, not a reply now
        if (msg.timestamp && Date.now() / 1000 - msg.timestamp > 600) return;
        await new Promise((r) => setTimeout(r, 3000));
        if (wasAutomatedSend(msg.id?._serialized, messageText(msg) ?? "")) return;
        const [{ loadPromptAutomation }, { pauseChatAi, phoneForChatId, phoneKey }] = await Promise.all([
            import("../../automations/prompt-based"),
            import("../../data/src/chatAi/chatAi"),
        ]);
        const hours = (await loadPromptAutomation()).config.human_reply_pause_hours;
        if (!(hours > 0)) return;
        const phone = phoneKey(await phoneForChat(client, chatId)) ?? (await phoneForChatId(chatId));
        if (!phone) return;
        const paused = await pauseChatAi(phone, hours, "You replied in this chat");
        if (paused?.state === "paused") log.info(`[ChatAI] A person replied to ${phone}: bots paused for ${hours}h`);
    } catch (e) {
        log.error(`[ChatAI] pause after reply: ${e instanceof Error ? e.message : e}`);
    }
};

/** Persist what the dashboard shows about the connection. Never throws: status is best effort. */
const recordStatus = async (
    status: SessionStatus,
    detail: string | null = null,
    extra: { phone_number?: string | null; last_ready_at?: string } = {},
): Promise<void> => {
    try {
        await updateConnection({ status, status_detail: detail, ...extra });
    } catch {
        /* status is informational */
    }
};

/** A current desktop Chrome, as WhatsApp Web expects to see. */
const WEB_USER_AGENT =
    process.env.WHATSAPP_USER_AGENT?.trim() ||
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36";

export const initializeWhatsAppClient = (executablePath: string | undefined = resolveChromePath()): Client => {
    if (session.client) return session.client;

    const client = new Client({
        // whatsapp-web.js waits 30 s by default for WhatsApp Web to start after the page loads; a first load
        // on a new Chrome profile or a slow line takes longer, and failed with "Waiting failed: 30000ms exceeded".
        authTimeoutMs: 120_000,
        // Its default user agent is Chrome 101 (2022), which WhatsApp Web can turn away as too old.
        userAgent: WEB_USER_AGENT,
        authStrategy: new LocalAuth({
            clientId: AUTH_CLIENT_ID,
            dataPath: authDir(),
        }),
        puppeteer: {
            headless: true,
            executablePath,
            args: [
                "--no-sandbox",
                "--disable-setuid-sandbox",
                "--disable-dev-shm-usage",
                "--disable-accelerated-2d-canvas",
                "--no-first-run",
                "--no-zygote",
                "--disable-gpu",
            ],
        },
    });
    session.client = client;

    // QR Code event - Store and broadcast via SSE
    client.on("qr", (qr: string) => {
        log.whatsapp("QR Code generated - Waiting for scan");
        session.currentQR = qr;
        session.linking = false;
        session.authenticated = false;
        broadcastQR(qr);
        broadcastStatus("waiting", "Waiting for QR code scan");
        void recordStatus("qr", "Waiting for QR code scan");
    });

    // Client ready event
    client.on("ready", async () => {
        log.success("WhatsApp client is ready!");
        clearReadyWatchdog(true);
        watchPage(client);
        startHealthCheck();

        try {
            const info = client.info;
            if (info) {
                const loggedInNumber = `+${info.wid.user}`;

                log.subheader("Logged in as");
                log.info(`  Phone Number: ${loggedInNumber}`);
                log.info(`  Name: ${info.pushname || "N/A"}`);
                log.info(`  Platform: ${info.platform || "N/A"}`);
                console.log("");

                session.currentQR = null;
                session.linking = false;
                session.isReady = true;
                session.readyAt = Math.floor(Date.now() / 1000);
                broadcastReady();
                broadcastStatus("ready", "WhatsApp client is ready and connected");
                await recordStatus("ready", null, { phone_number: loggedInNumber, last_ready_at: new Date().toISOString() });

                // Copy the phone's chats into the inbox (names, last messages, unread counts), as "Sync chats from
                // phone" does. A moment later: right after a QR scan the phone is still handing its chats over.
                setTimeout(() => {
                    if (session.client !== client || !session.isReady) return;
                    void import("../../data/src/inbox/conversationActions")
                        .then(({ importChats }) => importChats(client))
                        .then((r) => {
                            if (r.error === undefined) log.info(`[Inbox] chats imported from the phone: ${r.data.synced} of ${r.data.total}`);
                            else log.warning(`[Inbox] could not import chats from the phone: ${r.message}`);
                        })
                        // then the "General" audience: the phone's saved contacts and everyone just imported
                        .then(() => import("../../data/src/audiences/general"))
                        .then(({ syncGeneralFromPhone }) => syncGeneralFromPhone(client))
                        .catch((e) => log.warning(`[Inbox] could not import chats from the phone: ${e instanceof Error ? e.message : e}`));
                }, 15_000);


                // Optional "I'm online" note to your own number (STARTUP_GREETING=1); off by default so restarts stay quiet
                if (process.env.STARTUP_GREETING === "1") try {
                    const myNumber = `${info.wid.user}@c.us`;
                    const message = "🤖 Hey there! I'm online now, don't worry I'm here for you! Your automation bot is ready to rock! 🚀";
                    await sendMessageWithRetry(client, myNumber, message, { sendSeen: false });
                    log.success("Sent greeting message to yourself!");
                } catch {
                    log.warning("Could not send greeting message (non-critical)");
                }
            }
        } catch {
            log.warning("Error fetching account info (non-critical)");
            session.currentQR = null;
            session.linking = false;
            session.isReady = true;
            session.readyAt = Math.floor(Date.now() / 1000);
            broadcastReady();
            broadcastStatus("ready", "WhatsApp client is ready and connected");
            await recordStatus("ready");
        }
    });

    // Authentication success
    client.on("authenticated", () => {
        if (session.authenticated) return; // repeat from the history sync: already handled
        session.authenticated = true;
        session.linking = !session.isReady;
        log.success("WhatsApp authenticated successfully!");
        broadcastStatus("authenticated", "WhatsApp authenticated successfully");
        void recordStatus("authenticated");
        armReadyWatchdog(client);
    });

    // Authentication failure
    client.on("auth_failure", async () => {
        session.linking = false;
        session.authenticated = false;
        try {
            log.error("WhatsApp authentication failed");
            log.info("Session expired. Deleting session and restarting...");
            broadcastStatus("auth_failure", "Authentication failed. Restarting...");
            await stopSession({ deleteLogin: true, restart: true });
        } catch {
            log.error("Error handling auth failure");
        }
    });

    // Disconnected event
    client.on("disconnected", async (reason: string) => {
        try {
            log.warning(`WhatsApp client disconnected: ${reason}`);
            // Only an unlink from the phone (LOGOUT) or an unpaired device ends the login. Anything else (a navigation,
            // a conflict, a network hiccup) restarts with the saved login, so nobody has to scan the QR code again.
            if (!/LOGOUT|UNPAIRED/i.test(String(reason))) {
                await recoverWhatsAppSession(`disconnected: ${reason}`);
                return;
            }
            session.linking = false;
            session.authenticated = false;
            log.info("Logged out from the phone: deleting the saved login and restarting...");
            broadcastStatus("disconnected", `Disconnected: ${reason}. Restarting...`);

            await stopSession({ deleteLogin: true, restart: true });
        } catch {
            log.error("Error handling disconnection");
        }
    });

    // Loading screen event
    // Fires as soon as the phone scans the QR code (WhatsApp starts pairing and syncing), well before
    // "authenticated". Tell the dashboard straight away so it moves to "Linking your phone".
    client.on("loading_screen", (percent: string, message: string) => {
        log.info(`Loading WhatsApp: ${percent}% - ${message}`);
        if (session.isReady) return;
        extendReadyWatchdog(client);
        const firstSignal = !session.linking;
        session.linking = true;
        session.currentQR = null;
        broadcastLoading(Number(percent) || 0);
        if (firstSignal) void recordStatus("authenticated", "Linking your phone");
    });

    // Incoming message event — save to whatsapp_inbox_messages + run automation
    client.on("message", async (msg: Message) => {
        try {
            // Skip messages sent by us (outgoing)
            if (msg.fromMe) return;
            // WhatsApp's own notices ("messages are end-to-end encrypted", security code changed, ...): not a message
            if (isSystemMessage(String(msg.type))) return;

            const from = msg.from; // e.g. "919876543210@c.us"
            // a photo without a caption has no words (whatsapp-web.js puts its thumbnail in body)
            const body = messageText(msg);

            // Detect messages replayed from before this server session started.
            const isOldMessage = msg.timestamp < session.readyAt;
            if (isOldMessage) {
                log.info(`Skipping automation for pre-restart message from ${from} (msg ts=${msg.timestamp}, ready ts=${session.readyAt})`);
            }

            const downloaded = msg.hasMedia ? await downloadWithTimeout(msg) : null;
            // Store as proper data URL so task2.ts can distinguish base64 from HTTP URL
            const mediaUrl = downloaded ? `data:${downloaded.mimetype};base64,${downloaded.data}` : null;

            log.info(`Incoming WhatsApp message from ${from}: ${body?.slice(0, 60) ?? "(media)"}`);
            const inboxRow = await insertInboxMessage({
                to_number: from,
                message_body: body ?? undefined,
                media_url: typeof mediaUrl === "string" ? mediaUrl : undefined,
                status: "received", // incoming message — must NOT be picked up by task2 outbox scheduler
                raw_data: {
                    id: msg.id._serialized,
                    from,
                    type: msg.type,
                    timestamp: msg.timestamp,
                    hasMedia: msg.hasMedia,
                    replayed: isOldMessage,
                },
            });

            // Run automation engine only for new messages in personal chats (not groups)
            const isGroup = from.endsWith("@g.us");
            // Inbox (chat UI): DMs only, media goes to Storage
            // groups go to the inbox too
            if (isGroup) recordWebMessage(msg, downloaded, null).catch((e) => log.error(`[Inbox] record group: ${e instanceof Error ? e.message : e}`));
            if (!isGroup) {
                const phone = await phoneForChat(client, from);
                recordWebMessage(msg, downloaded, phone)
                    // a message is a good moment to see whether their name or photo changed (at most hourly)
                    .then(async () => {
                        const conv = await ensureConversation("web", from, {}, phone);
                        if (conv) await refreshContact(client, conv, 3600_000);
                    })
                    .catch((e) => log.error(`[Inbox] record incoming: ${e instanceof Error ? e.message : e}`));
            }
            if (body && !isGroup && !isOldMessage) {
                const senderName = (msg as unknown as { _data?: { notifyName?: string } })._data?.notifyName || undefined;
                processWhatsAppAutomation(from, body, inboxRow?.id, senderName).catch((err) =>
                    log.error(`Automation processor error: ${err instanceof Error ? err.message : String(err)}`)
                );
            } else if (isGroup && !isOldMessage && msg.author) {
                // media without a caption too — automod can block stickers, voice notes, …
                const senderName = (msg as unknown as { _data?: { notifyName?: string } })._data?.notifyName || undefined;
                processWhatsAppGroupMessage({ chatId: from, senderId: msg.author, senderName, body: body ?? "", msg }).catch(() => {});
            }
        } catch (error) {
            log.error(`Error handling incoming message: ${error instanceof Error ? error.message : String(error)}`);
        }
    });

    // Our own outgoing DMs (sent from the phone, the dashboard or an automation) → inbox
    client.on("message_create", (msg: Message) => {
        if (!msg.fromMe) return;
        void (async () => recordWebMessage(msg, null, await phoneForChat(client, msg.to)))().catch((e) => log.error(`[Inbox] record outgoing: ${e instanceof Error ? e.message : e}`));
        void pauseBotsIfPersonReplied(client, msg);
    });

    // Inbox: deleted for everyone, edited, reacted to
    client.on("message_revoke_everyone", (message: Message, revoked?: Message | null) => {
        const id = revoked?.id?._serialized ?? message?.id?._serialized;
        if (id) setMessageDeleted(id).catch(() => undefined);
    });
    client.on("message_edit", (message: Message, newBody: unknown) => {
        const id = message?.id?._serialized;
        if (id && typeof newBody === "string") setMessageEdited(id, newBody).catch(() => undefined);
    });

    // Archived / unarchived on the phone
    client.on("chat_archived", (chat: { id?: { _serialized?: string } }, archived: boolean) => {
        const chatId = chat?.id?._serialized;
        if (!chatId) return;
        void conversationByChatId(chatId).then((c) => (c ? patchInboxConversation(c.id, { archived: !!archived }) : null)).catch(() => undefined);
    });

    // Group membership — Invite Tracker
    client.on("group_join", (notification: GroupNotification) => {
        processWhatsAppGroupMembership("join", notification).catch(() => {});
    });
    client.on("group_leave", (notification: GroupNotification) => {
        processWhatsAppGroupMembership("leave", notification).catch(() => {});
    });

    // Reaction on a message — Giveaway "react to enter" requirement
    client.on("message_reaction", (reaction: Reaction) => {
        if (!reaction?.msgId || !reaction.senderId) return;
        const fromMe = !!(reaction.id as unknown as { fromMe?: boolean } | undefined)?.fromMe;
        setMessageReaction(reaction.msgId._serialized, fromMe ? "me" : reaction.senderId, reaction.reaction ?? "").catch(() => undefined);
        processWhatsAppReaction({
            chatId: reaction.msgId.remote,
            messageId: reaction.msgId._serialized,
            senderId: reaction.senderId,
            emoji: reaction.reaction ?? "",
        }).catch((error) => log.error(`Error handling reaction: ${error instanceof Error ? error.message : String(error)}`));
    });

    // Poll vote — FAQ menus / quizzes / polls are sent as polls; a tap arrives here, not as a message
    client.on("vote_update", async (vote: PollVote) => {
        try {
            const parent = vote.parentMessage;
            // only votes on polls we sent (FAQ menus in DMs, quiz/poll activities in groups)
            if (!parent?.fromMe || !parent.to || !vote.voter) return;
            const options = (vote.selectedOptions ?? []).map((o) => o.name);
            // a poll a campaign sent: keep the answer for the campaign's results
            const { recordCampaignPollVote } = await import("../../data/src/campaigns/pollVotes");
            if (await recordCampaignPollVote(parent.id._serialized, parent.to, vote.voter, options)) return;
            await processWhatsAppPollVote(parent.to, parent.id._serialized, vote.voter, options);
        } catch (error) {
            log.error(`Error handling poll vote: ${error instanceof Error ? error.message : String(error)}`);
        }
    });

    // Outgoing message status update — update whatsapp_sending_log by message_id
    client.on("message_ack", async (msg: Message, ack: number) => {
        try {
            // ack values: ACK_ERROR=-1, ACK_PENDING=0, ACK_SERVER=1, ACK_DEVICE=2, ACK_READ=3, ACK_PLAYED=4
            const messageId = msg.id._serialized;

            let status: string;
            let extraFields: Record<string, string> = {};

            switch (ack) {
                case MessageAck.ACK_SERVER:
                    status = "sent";
                    extraFields = { sent_at: new Date().toISOString() };
                    break;
                case MessageAck.ACK_DEVICE:
                    status = "delivered";
                    extraFields = { delivered_at: new Date().toISOString() };
                    break;
                case MessageAck.ACK_READ:
                case MessageAck.ACK_PLAYED:
                    status = "read";
                    extraFields = { read_at: new Date().toISOString() };
                    break;
                case MessageAck.ACK_ERROR:
                    status = "failed";
                    break;
                default:
                    return; // ACK_PENDING — ignore
            }

            log.info(`Message ACK: ${messageId} → ${status}`);

            recordWebAck(messageId, status as "sent" | "delivered" | "read" | "failed").catch(() => {});
            await updateSendingLogByMessageId(messageId, { status, ...extraFields });
        } catch (error) {
            log.error(`Error handling message_ack: ${error instanceof Error ? error.message : String(error)}`);
        }
    });

    return client;
};

/** The WhatsApp client, if it has started. */
export const getWhatsAppClient = (): Client | null => session.client;

export const getIsClientReady = (): boolean => session.isReady;

export const getCurrentQR = (): string | null => session.currentQR;

export const getSessionStatus = (): SessionStatus => {
    if (session.isReady) return "ready";
    if (session.linking) return "authenticated";
    if (session.currentQR) return "qr";
    return session.client ? "initializing" : "off";
};

/** After a failed start: what the hidden WhatsApp Web page showed (address, title, first text), for the log. */
const logWhatsAppPage = async (client: Client): Promise<void> => {
    try {
        const page = client.pupPage;
        if (!page || page.isClosed()) return;
        const shown = await page.evaluate(() => ({
            title: document.title,
            text: (document.body?.innerText ?? "").replace(/\s+/g, " ").trim().slice(0, 300),
        }));
        log.warning(`WhatsApp Web page: ${page.url()} | title: ${shown.title || "(none)"} | text: ${shown.text || "(empty)"}`);
    } catch {
        /* the page may already be gone */
    }
};

/** Start (or reuse) the WhatsApp session. Shows a QR code when there is no saved login. */
export const startWhatsAppClient = async (): Promise<void> => {
    if (session.client || session.starting) return;
    session.starting = true;
    try {
        log.whatsapp("Initializing WhatsApp client...");
        broadcastStatus("initializing", "Initializing WhatsApp client...");
        await recordStatus("initializing");
        // Try each Chrome in turn: a copy that will not even launch (macOS killing a downloaded Chrome,
        // a broken download) should not stop WhatsApp when another Chrome on this machine works.
        const paths = chromePaths();
        const tries: (string | undefined)[] = paths.length ? paths : [undefined];
        for (let i = 0; i < tries.length; i++) {
            const chrome = tries[i];
            const client = initializeWhatsAppClient(chrome);
            try {
                await client.initialize();
                if (i > 0) log.success(`WhatsApp started with ${chrome}`);
                return;
            } catch (error) {
                // A start that failed (no Chrome, no network) must not leave a half-made client behind: while
                // session.client is set, every later Connect returns early and the status stays "initializing".
                if (session.client === client) {
                    session.client = null;
                    session.isReady = false;
                    session.currentQR = null;
                }
                await logWhatsAppPage(client);
                await client.destroy().catch(() => undefined);
                const message = error instanceof Error ? error.message : String(error);
                const launchFailed = /Failed to launch the browser process/i.test(message);
                if (launchFailed) log.error(`Chrome would not start: ${chrome ?? "(puppeteer default)"}`);
                if (launchFailed && i + 1 < tries.length) {
                    log.warning(`Trying the next Chrome: ${tries[i + 1]}`);
                    continue;
                }
                const hint = launchFailed
                    ? " Run `npm run doctor`; it names a Chrome that starts. On a Mac, installing Google Chrome usually fixes this."
                    : "";
                broadcastStatus("disconnected", `WhatsApp could not start: ${message}${hint}`);
                throw error;
            }
        }
    } finally {
        session.starting = false;
    }
};

/** Boot: bring the session up if the owner left it connected (whatsapp_connections.desired). */
export const startWhatsAppSession = async (): Promise<void> => {
    const connection = await getConnection();
    if (connection && !connection.desired) {
        log.whatsapp("WhatsApp is disconnected; not starting a session (connect it from the dashboard)");
        return;
    }
    try {
        await startWhatsAppClient();
    } catch (error) {
        const errMsg = error instanceof Error ? (error.message || error.stack || String(error)) : String(error);
        log.error(`WhatsApp client failed to start: ${errMsg}`);
        await recordStatus("error", errMsg.slice(0, 300));
    }
};

/** Disconnect. `deleteLogin` also forgets the saved login so the next start asks for a QR code. */
export const disconnectWhatsApp = async (opts: { deleteLogin?: boolean } = {}): Promise<void> => {
    await stopSession({ deleteLogin: opts.deleteLogin ?? false, restart: false });
    await updateConnection({ status: "off", status_detail: null, desired: false, phone_number: opts.deleteLogin ? null : undefined });
};

// SSE Helper Functions
const broadcastQR = (qr: string) => {
    log.debug(`Broadcasting QR to ${session.sseClients.length} connected client(s)`);
    const data = JSON.stringify({ type: "qr", qr });
    session.sseClients.forEach((client) => {
        try {
            client.write(`data: ${data}\n\n`);
        } catch {
            log.debug("Error broadcasting QR to client");
        }
    });
};

const broadcastReady = () => {
    log.debug(`Broadcasting ready status to ${session.sseClients.length} connected client(s)`);
    const data = JSON.stringify({ type: "ready" });
    session.sseClients.forEach((client) => {
        try {
            client.write(`data: ${data}\n\n`);
        } catch {
            log.debug("Error broadcasting ready to client");
        }
    });
    // Clear all clients after broadcasting ready
    session.sseClients = [];
};

const broadcastLoading = (progress: number) => {
    const data = JSON.stringify({ type: "loading", progress, message: "Linking your phone" });
    session.sseClients.forEach((client) => {
        try {
            client.write(`data: ${data}\n\n`);
        } catch {
            /* a closed stream is removed on its close event */
        }
    });
};

const broadcastStatus = (type: string, message: string) => {
    log.debug(`Broadcasting ${type} status to ${session.sseClients.length} connected client(s)`);
    const data = JSON.stringify({ type, message });
    session.sseClients.forEach((client) => {
        try {
            client.write(`data: ${data}\n\n`);
        } catch {
            log.debug(`Error broadcasting ${type} status to client`);
        }
    });
};

/** Destroy the browser; optionally forget the saved login; optionally start again. */
const stopSession = async (opts: { deleteLogin: boolean; restart: boolean }) => {
    try {
        if (session.client) {
            try {
                await session.client.destroy();
                log.success("WhatsApp client destroyed");
            } catch {
                log.warning("Error destroying client (continuing anyway)");
            }
            session.client = null;
            session.isReady = false;
            session.linking = false;
            session.authenticated = false;
            session.currentQR = null;
        }

        // Wait for resources to be released
        await new Promise(resolve => setTimeout(resolve, 2000));

        if (opts.deleteLogin) {
            // LocalAuth keeps the login in <WWEBJS_AUTH_DIR>/session-<clientId>.
            const sessionPath = path.resolve(authDir(), `session-${AUTH_CLIENT_ID}`);
            if (fs.existsSync(sessionPath)) {
                log.info("Deleting session directory...");

                let retries = 3;
                let deleted = false;

                while (retries > 0 && !deleted) {
                    try {
                        fs.rmSync(sessionPath, { recursive: true, force: true });
                        log.success("Session directory deleted");
                        deleted = true;
                    } catch (deleteError) {
                        retries--;
                        const errorCode = (deleteError as NodeJS.ErrnoException)?.code;
                        if (errorCode === 'EBUSY' && retries > 0) {
                            log.warning(`Directory busy, retrying... (${retries} attempts left)`);
                            await new Promise(resolve => setTimeout(resolve, 1000));
                        } else if (retries === 0) {
                            log.warning("Could not delete session directory (files may be locked). Continuing anyway...");
                            deleted = true;
                        }
                    }
                }
            }
        }

        session.currentQR = null;
        session.readyAt = 0;

        if (opts.restart) {
            await new Promise(resolve => setTimeout(resolve, 1000));
            log.info("Restarting WhatsApp client...");
            broadcastStatus("restarting", "Restarting WhatsApp client...");
            await startWhatsAppClient();
        }
    } catch (error) {
        log.error("Error during session cleanup and restart");
        broadcastStatus("error", `Restart failed: ${error}`);
    }
};

/** Errors that mean the WhatsApp Web page under the client is gone (crashed, reloaded or closed), not that a request was bad. */
export const isBrokenPageError = (error: unknown): boolean => {
    const m = error instanceof Error ? error.message : String(error ?? "");
    return /detached Frame|Execution context was destroyed|Session closed|Target closed|Protocol error|Navigating frame was detached|page has been closed|Connection closed/i.test(m);
};

let recovering: Promise<void> | null = null;

/**
 * Logged in but never ready: WhatsApp Web can hang after "authenticated" (seen after an abrupt restart). If the client
 * is not ready READY_TIMEOUT after logging in (the timer restarts while the loading screen still reports progress),
 * restart the session with the saved login. After MAX_STUCK such restarts in a row, stop and show an error instead.
 */
const READY_TIMEOUT = 4 * 60_000;
const MAX_STUCK = 3;
let readyTimer: NodeJS.Timeout | null = null;
let readyClient: Client | null = null;
let stuckRestarts = 0;
const clearReadyWatchdog = (ready = false) => {
    if (readyTimer) clearTimeout(readyTimer);
    readyTimer = null;
    readyClient = null;
    if (ready) stuckRestarts = 0;
};
const armReadyWatchdog = (client: Client) => {
    clearReadyWatchdog();
    readyClient = client;
    readyTimer = setTimeout(() => {
        readyTimer = null;
        if (session.client !== client || session.isReady || recovering) return;
        stuckRestarts++;
        if (stuckRestarts > MAX_STUCK) {
            log.error(`WhatsApp logged in but did not finish loading after ${MAX_STUCK} restarts; giving up`);
            broadcastStatus("error", "WhatsApp did not finish loading. Disconnect and connect again.");
            void recordStatus("error", "WhatsApp logged in but did not finish loading");
            return;
        }
        void recoverWhatsAppSession(`not ready ${READY_TIMEOUT / 60_000} minutes after logging in (try ${stuckRestarts} of ${MAX_STUCK})`);
    }, READY_TIMEOUT);
    readyTimer.unref?.();
};
/** Loading progress after login means it is still working: give it the full time again. */
const extendReadyWatchdog = (client: Client) => {
    if (readyTimer && readyClient === client) armReadyWatchdog(client);
};

/**
 * The WhatsApp Web page broke (a network drop or WhatsApp reloading itself can do this) but the client still
 * looks connected. Restart the browser and keep the saved login, so it comes back on its own without a QR code.
 * Calls while a recovery is running share it.
 */
export const recoverWhatsAppSession = (reason: string): Promise<void> => {
    if (recovering) return recovering;
    if (!session.client || session.starting) return Promise.resolve();
    clearReadyWatchdog();
    log.warning(`WhatsApp page broke (${reason}); restarting the session with the saved login...`);
    session.isReady = false;
    broadcastStatus("restarting", "Reconnecting WhatsApp...");
    void recordStatus("initializing", "Reconnecting after the WhatsApp page broke");
    recovering = stopSession({ deleteLogin: false, restart: true }).finally(() => {
        recovering = null;
    });
    return recovering;
};

/** Watch the page of a ready client: a crash, a close or a detached main frame starts a recovery. */
const watchedPages = new WeakSet<object>();
const watchPage = (client: Client) => {
    const page = client.pupPage;
    if (!page || watchedPages.has(page)) return;
    watchedPages.add(page);
    const broke = (why: string) => {
        if (session.client === client && session.isReady) void recoverWhatsAppSession(why);
    };
    page.on("framedetached", (frame) => {
        if (frame === page.mainFrame()) broke("main frame detached");
    });
    page.on("close", () => broke("page closed"));
    page.on("error", (e: Error) => broke(`page crashed: ${e?.message ?? e}`));
    client.pupBrowser?.on?.("disconnected", () => broke("browser closed"));
};

/** Every 30 s, check that a ready client's page still answers; two broken answers in a row start a recovery. */
let healthTimer: NodeJS.Timeout | null = null;
let healthFails = 0;
const startHealthCheck = () => {
    if (healthTimer) return;
    healthTimer = setInterval(async () => {
        const client = session.client;
        if (!client || !session.isReady || recovering) {
            healthFails = 0;
            return;
        }
        const page = client.pupPage;
        try {
            if (!page || page.isClosed()) throw new Error("page has been closed");
            await Promise.race([
                page.evaluate(() => typeof (window as unknown as { WWebJS?: unknown }).WWebJS !== "undefined"),
                new Promise((_, reject) => setTimeout(() => reject(new Error("health check timed out")), 15000)),
            ]);
            healthFails = 0;
        } catch (e) {
            healthFails = isBrokenPageError(e) || healthFails > 0 ? healthFails + 1 : 1;
            if (healthFails >= 2) {
                healthFails = 0;
                void recoverWhatsAppSession(e instanceof Error ? e.message : String(e));
            }
        }
    }, 30000);
    healthTimer.unref?.();
};

export const addSSEClient = (client: Response) => {
    session.sseClients.push(client);
    log.debug(`SSE client added. Total clients: ${session.sseClients.length}`);

    // If QR is already available, send it immediately
    if (session.currentQR) {
        try {
            log.debug("Sending existing QR to new client");
            const data = JSON.stringify({ type: "qr", qr: session.currentQR });
            client.write(`data: ${data}\n\n`);
        } catch {
            log.debug("Error sending QR to new client");
        }
    }
};

export const removeSSEClient = (client: Response) => {
    session.sseClients = session.sseClients.filter((c) => c !== client);
};
