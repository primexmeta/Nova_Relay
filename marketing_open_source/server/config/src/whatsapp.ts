import { Client, LocalAuth, MessageAck } from "whatsapp-web.js";
import type { GroupNotification, Message, PollVote, Reaction } from "whatsapp-web.js";
import type { Response } from "express";
import * as fs from "fs";
import * as path from "path";
import { log } from "./logger";
import { resolveChromePath } from "./chrome";
import { requireWorkspaceId, runInWorkspace } from "./workspace";
import { sendAuthFailureEmail, sendAuthSuccessEmail, sendDisconnectionEmail, processWhatsAppAutomation, processWhatsAppPollVote, processWhatsAppGroupMessage, processWhatsAppGroupMembership, processWhatsAppReaction } from "../../helpers";
import { recordWebAck, recordWebMessage } from "../../inbox";
import { insertInboxMessage, updateSendingLogByMessageId, ensureConnection, updateConnection, claimPhoneNumber, listDesiredConnections } from "../../supabase";

/**
 * Force reload the WhatsApp Web page to recover from detached frame errors
 * @param client WhatsApp client instance
 * @returns true if page reloaded successfully, false otherwise
 */
const forcePageReload = async (client: Client): Promise<boolean> => {
    try {
        log.warning('Detached frame detected - forcing WhatsApp Web page reload...');
        
        // Access the puppeteer page and reload it
        const page = (client as any).pupPage;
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
 * Safely send a WhatsApp message with retry logic for detached frame errors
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
    content: any,
    options?: any,
    maxRetries: number = 3
): Promise<any> => {
    let lastError: Error | null = null;
    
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
// Sessions: one live WhatsApp Web client per workspace
// ---------------------------------------------------------------------------

export type SessionStatus = "off" | "initializing" | "qr" | "authenticated" | "ready" | "error" | "capacity";

class WhatsAppSession {
    client: Client | null = null;
    currentQR: string | null = null;
    sseClients: Response[] = [];
    isReady = false;
    /** Unix timestamp (seconds) when the client last became ready — used to ignore replayed old messages */
    readyAt = 0;
    /** set while a start/restart is in flight so two callers do not launch two browsers */
    starting = false;

    constructor(readonly workspaceId: string, readonly authClientId: string) {}
}

const sessions = new Map<string, WhatsAppSession>();

/** Each session is a headless Chrome. Past this many, new workspaces are told there is no room rather than taking the host down. */
const maxSessions = () => {
    const n = Number(process.env.MAX_WHATSAPP_SESSIONS ?? 3);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 3;
};

const sessionFor = (workspaceId?: string): WhatsAppSession | null => sessions.get(workspaceId ?? requireWorkspaceId("WhatsApp session")) ?? null;

export const listSessionWorkspaceIds = (): string[] => [...sessions.keys()];

/** Persist what the dashboard shows about this workspace's connection. Never throws: status is best effort. */
const recordStatus = async (
    session: WhatsAppSession,
    status: SessionStatus,
    detail: string | null = null,
    extra: { phone_number?: string | null; last_ready_at?: string } = {},
): Promise<void> => {
    try {
        await updateConnection(session.workspaceId, { status, status_detail: detail, ...extra });
    } catch {
        /* status is informational */
    }
};

export const initializeWhatsAppClient = (workspaceId: string = requireWorkspaceId("WhatsApp client"), authClientId?: string): Client => {
    const existing = sessions.get(workspaceId);
    if (existing?.client) return existing.client;

    const session = existing ?? new WhatsAppSession(workspaceId, authClientId ?? `ws-${workspaceId}`);
    sessions.set(workspaceId, session);

    // Everything the client calls back into runs inside this workspace.
    const inWs = <A extends unknown[], R>(fn: (...args: A) => R) => (...args: A): R => runInWorkspace(workspaceId, () => fn(...args));

    const client = new Client({
        authStrategy: new LocalAuth({
            clientId: session.authClientId,
            dataPath: ".wwebjs_auth",
        }),
        puppeteer: {
            headless: true,
            executablePath: resolveChromePath(),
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
    client.on("qr", inWs((qr: string) => {
        log.whatsapp(`[${workspaceId.slice(0, 8)}] QR Code generated - Waiting for scan`);
        session.currentQR = qr;
        broadcastQR(session, qr);
        broadcastStatus(session, "waiting", "Waiting for QR code scan");
        void recordStatus(session, "qr", "Waiting for QR code scan");
    }));

    // Client ready event
    client.on("ready", inWs(async () => {
        log.success(`[${workspaceId.slice(0, 8)}] WhatsApp client is ready!`);

        try {
            const info = client.info;
            if (info) {
                const loggedInNumber = `+${info.wid.user}`;

                log.subheader("Logged in as");
                log.info(`  Phone Number: ${loggedInNumber}`);
                log.info(`  Name: ${info.pushname || "N/A"}`);
                log.info(`  Platform: ${info.platform || "N/A"}`);
                console.log("");

                // A number can serve only one workspace. The database enforces it (unique phone_number);
                // if another workspace already holds this number, this login is refused and removed.
                const claimed = await claimPhoneNumber(workspaceId, loggedInNumber);
                if (!claimed.ok) {
                    log.error(`❌ ${loggedInNumber} is already connected to another workspace`);
                    broadcastStatus(session, "error", `${loggedInNumber} is already connected to another workspace. Disconnect it there first.`);
                    await sendAuthFailureEmail({
                        reason: `Number ${loggedInNumber} is already connected to another workspace`,
                        timestamp: new Date().toLocaleString(),
                        attemptedAction: "Session deleted"
                    });
                    session.currentQR = null;
                    await stopSession(session, { deleteLogin: true, restart: false });
                    await recordStatus(session, "error", `${loggedInNumber} is already connected to another workspace`);
                    return;
                }

                log.success(`✓ Number verified: ${loggedInNumber}`);

                session.currentQR = null;
                session.isReady = true;
                session.readyAt = Math.floor(Date.now() / 1000);
                broadcastReady(session);
                broadcastStatus(session, "ready", "WhatsApp client is ready and connected");
                await recordStatus(session, "ready", null, { phone_number: loggedInNumber, last_ready_at: new Date().toISOString() });

                await sendAuthSuccessEmail({
                    phoneNumber: loggedInNumber,
                    name: info.pushname || "N/A",
                    platform: info.platform || "N/A",
                    timestamp: new Date().toLocaleString()
                });

                // Send a message to yourself
                try {
                    const myNumber = `${info.wid.user}@c.us`;
                    const message = "🤖 Hey there! I'm online now, don't worry I'm here for you! Your automation bot is ready to rock! 🚀";
                    await sendMessageWithRetry(client, myNumber, message, { sendSeen: false });
                    log.success("Sent greeting message to yourself!");
                } catch (msgError) {
                    log.warning("Could not send greeting message (non-critical)");
                }
            }
        } catch (error) {
            log.warning("Error fetching account info (non-critical)");
            session.currentQR = null;
            session.isReady = true;
            session.readyAt = Math.floor(Date.now() / 1000);
            broadcastReady(session);
            broadcastStatus(session, "ready", "WhatsApp client is ready and connected");
            await recordStatus(session, "ready");
        }
    }));

    // Authentication success
    client.on("authenticated", inWs(() => {
        log.success("WhatsApp authenticated successfully!");
        broadcastStatus(session, "authenticated", "WhatsApp authenticated successfully");
        void recordStatus(session, "authenticated");
    }));

    // Authentication failure
    client.on("auth_failure", inWs(async (msg: unknown) => {
        try {
            log.error("WhatsApp authentication failed");
            log.info("Session expired. Deleting session and restarting...");
            broadcastStatus(session, "auth_failure", "Authentication failed. Restarting...");
            await sendAuthFailureEmail({
                reason: msg?.toString() || "Session expired or authentication rejected",
                timestamp: new Date().toLocaleString(),
                attemptedAction: "Session deleted and system restarting"
            });
            await stopSession(session, { deleteLogin: true, restart: true });
        } catch (error) {
            log.error("Error handling auth failure");
        }
    }));

    // Disconnected event
    client.on("disconnected", inWs(async (reason: string) => {
        try {
            log.warning(`WhatsApp client disconnected: ${reason}`);
            log.info("Deleting session and restarting...");
            broadcastStatus(session, "disconnected", `Disconnected: ${reason}. Restarting...`);

            let phoneNumber: string | undefined;
            try {
                phoneNumber = client.info?.wid?.user ? `+${client.info.wid.user}` : undefined;
            } catch (e) {
                // Ignore error if we can't get phone number
            }

            await sendDisconnectionEmail({
                reason: reason || "Unknown reason",
                timestamp: new Date().toLocaleString(),
                phoneNumber
            });

            await stopSession(session, { deleteLogin: true, restart: true });
        } catch (error) {
            log.error("Error handling disconnection");
        }
    }));

    // Loading screen event
    client.on("loading_screen", inWs((percent: string, message: string) => {
        log.info(`Loading WhatsApp: ${percent}% - ${message}`);
        if (Number(percent) < 100) {
            broadcastStatus(session, "loading", `Loading WhatsApp: ${percent}%`);
        }
    }));

    // Incoming message event — save to whatsapp_inbox_messages + run automation
    client.on("message", inWs(async (msg: Message) => {
        try {
            // Skip messages sent by us (outgoing)
            if (msg.fromMe) return;

            const from = msg.from; // e.g. "919876543210@c.us"
            const body = msg.body || null;

            // Detect messages replayed from before this server session started.
            const isOldMessage = msg.timestamp < session.readyAt;
            if (isOldMessage) {
                log.info(`Skipping automation for pre-restart message from ${from} (msg ts=${msg.timestamp}, ready ts=${session.readyAt})`);
            }

            const downloaded = msg.hasMedia ? await msg.downloadMedia() : null;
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
            if (!isGroup) recordWebMessage(msg, downloaded).catch((e) => log.error(`[Inbox] record incoming: ${e instanceof Error ? e.message : e}`));
            if (body && !isGroup && !isOldMessage) {
                const senderName = ((msg as any)._data?.notifyName as string | undefined) || undefined;
                processWhatsAppAutomation(from, body, inboxRow?.id, senderName).catch((err) =>
                    log.error(`Automation processor error: ${err instanceof Error ? err.message : String(err)}`)
                );
            } else if (isGroup && !isOldMessage && msg.author) {
                // media without a caption too — automod can block stickers, voice notes, …
                const senderName = ((msg as any)._data?.notifyName as string | undefined) || undefined;
                processWhatsAppGroupMessage({ chatId: from, senderId: msg.author, senderName, body: body ?? "", msg }).catch(() => {});
            }
        } catch (error) {
            log.error(`Error handling incoming message: ${error instanceof Error ? error.message : String(error)}`);
        }
    }));

    // Our own outgoing DMs (sent from the phone, the dashboard or an automation) → inbox
    client.on("message_create", inWs((msg: Message) => {
        if (!msg.fromMe) return;
        recordWebMessage(msg).catch((e) => log.error(`[Inbox] record outgoing: ${e instanceof Error ? e.message : e}`));
    }));

    // Group membership — Invite Tracker
    client.on("group_join", inWs((notification: GroupNotification) => {
        processWhatsAppGroupMembership("join", notification).catch(() => {});
    }));
    client.on("group_leave", inWs((notification: GroupNotification) => {
        processWhatsAppGroupMembership("leave", notification).catch(() => {});
    }));

    // Reaction on a message — Giveaway "react to enter" requirement
    client.on("message_reaction", inWs((reaction: Reaction) => {
        if (!reaction?.msgId || !reaction.senderId) return;
        processWhatsAppReaction({
            chatId: reaction.msgId.remote,
            messageId: reaction.msgId._serialized,
            senderId: reaction.senderId,
            emoji: reaction.reaction ?? "",
        }).catch((error) => log.error(`Error handling reaction: ${error instanceof Error ? error.message : String(error)}`));
    }));

    // Poll vote — FAQ menus / quizzes / polls are sent as polls; a tap arrives here, not as a message
    client.on("vote_update", inWs(async (vote: PollVote) => {
        try {
            const parent = vote.parentMessage;
            // only votes on polls we sent (FAQ menus in DMs, quiz/poll activities in groups)
            if (!parent?.fromMe || !parent.to || !vote.voter) return;
            const options = (vote.selectedOptions ?? []).map((o) => o.name);
            await processWhatsAppPollVote(parent.to, parent.id._serialized, vote.voter, options);
        } catch (error) {
            log.error(`Error handling poll vote: ${error instanceof Error ? error.message : String(error)}`);
        }
    }));

    // Outgoing message status update — update whatsapp_sending_log by message_id
    client.on("message_ack", inWs(async (msg: Message, ack: number) => {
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
    }));

    return client;
};

/** The current workspace's client (or the one named), if it has started. */
export const getWhatsAppClient = (workspaceId?: string): Client | null => sessionFor(workspaceId)?.client ?? null;

export const getIsClientReady = (workspaceId?: string): boolean => sessionFor(workspaceId)?.isReady ?? false;

export const getCurrentQR = (workspaceId?: string): string | null => sessionFor(workspaceId)?.currentQR ?? null;

export const getSessionStatus = (workspaceId?: string): SessionStatus => {
    const s = sessionFor(workspaceId);
    if (!s) return "off";
    if (s.isReady) return "ready";
    if (s.currentQR) return "qr";
    return s.client ? "initializing" : "off";
};

/**
 * Start (or reuse) one workspace's WhatsApp session. Refuses, with status "capacity", when the host is already
 * running as many browsers as it is configured for.
 */
export const startWhatsAppClient = async (workspaceId: string = requireWorkspaceId("WhatsApp client")): Promise<void> => {
    const live = sessions.get(workspaceId);
    if (live?.client || live?.starting) return;

    if (sessions.size >= maxSessions()) {
        log.warning(`WhatsApp capacity reached (${maxSessions()} sessions); not starting ${workspaceId}`);
        await runInWorkspace(workspaceId, () => updateConnection(workspaceId, { status: "capacity", status_detail: "This server is at its WhatsApp session limit" }));
        return;
    }

    await runInWorkspace(workspaceId, async () => {
        const connection = await ensureConnection(workspaceId);
        const session = new WhatsAppSession(workspaceId, connection.auth_client_id);
        session.starting = true;
        sessions.set(workspaceId, session);
        try {
            log.whatsapp(`Initializing WhatsApp client for workspace ${workspaceId.slice(0, 8)}...`);
            broadcastStatus(session, "initializing", "Initializing WhatsApp client...");
            await recordStatus(session, "initializing");
            const client = initializeWhatsAppClient(workspaceId, connection.auth_client_id);
            await client.initialize();
        } finally {
            session.starting = false;
        }
    });
};

/** Boot: bring up every workspace whose connection is meant to be on, one after another so Chrome starts do not pile up. */
export const startAllWhatsAppSessions = async (): Promise<void> => {
    const wanted = await listDesiredConnections();
    log.whatsapp(`Starting ${wanted.length} WhatsApp session(s)`);
    for (const c of wanted) {
        try {
            await startWhatsAppClient(c.workspace_id);
        } catch (error) {
            const errMsg = error instanceof Error ? (error.message || error.stack || String(error)) : String(error);
            log.error(`WhatsApp client for ${c.workspace_id} failed to start: ${errMsg}`);
            await runInWorkspace(c.workspace_id, () => updateConnection(c.workspace_id, { status: "error", status_detail: errMsg.slice(0, 300) }));
        }
    }
};

/** Disconnect one workspace. `deleteLogin` also forgets the saved login so the next start asks for a QR code. */
export const disconnectWhatsApp = async (workspaceId: string, opts: { deleteLogin?: boolean } = {}): Promise<void> => {
    const session = sessions.get(workspaceId);
    if (!session) return;
    await stopSession(session, { deleteLogin: opts.deleteLogin ?? false, restart: false });
    await runInWorkspace(workspaceId, () => updateConnection(workspaceId, { status: "off", desired: false, phone_number: opts.deleteLogin ? null : undefined }));
};

// SSE Helper Functions
const broadcastQR = (session: WhatsAppSession, qr: string) => {
    log.debug(`Broadcasting QR to ${session.sseClients.length} connected client(s)`);
    const data = JSON.stringify({ type: "qr", qr });
    session.sseClients.forEach((client) => {
        try {
            client.write(`data: ${data}\n\n`);
        } catch (error) {
            log.debug("Error broadcasting QR to client");
        }
    });
};

const broadcastReady = (session: WhatsAppSession) => {
    log.debug(`Broadcasting ready status to ${session.sseClients.length} connected client(s)`);
    const data = JSON.stringify({ type: "ready" });
    session.sseClients.forEach((client) => {
        try {
            client.write(`data: ${data}\n\n`);
        } catch (error) {
            log.debug("Error broadcasting ready to client");
        }
    });
    // Clear all clients after broadcasting ready
    session.sseClients = [];
};

const broadcastStatus = (session: WhatsAppSession, type: string, message: string) => {
    log.debug(`Broadcasting ${type} status to ${session.sseClients.length} connected client(s)`);
    const data = JSON.stringify({ type, message });
    session.sseClients.forEach((client) => {
        try {
            client.write(`data: ${data}\n\n`);
        } catch (error) {
            log.debug(`Error broadcasting ${type} status to client`);
        }
    });
};

/** Destroy the browser; optionally forget the saved login; optionally start again. Touches only this workspace's session. */
const stopSession = async (session: WhatsAppSession, opts: { deleteLogin: boolean; restart: boolean }) => {
    try {
        if (session.client) {
            try {
                await session.client.destroy();
                log.success("WhatsApp client destroyed");
            } catch (destroyError) {
                log.warning("Error destroying client (continuing anyway)");
            }
            session.client = null;
            session.isReady = false;
        }

        // Wait for resources to be released
        await new Promise(resolve => setTimeout(resolve, 2000));

        if (opts.deleteLogin) {
            // LocalAuth keeps each login in its own folder; only this workspace's is removed.
            const sessionPath = path.join(process.cwd(), ".wwebjs_auth", `session-${session.authClientId}`);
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

        sessions.delete(session.workspaceId);

        if (opts.restart) {
            await new Promise(resolve => setTimeout(resolve, 1000));
            log.info("Restarting WhatsApp client...");
            broadcastStatus(session, "restarting", "Restarting WhatsApp client...");
            await startWhatsAppClient(session.workspaceId);
        }
    } catch (error) {
        log.error("Error during session cleanup and restart");
        broadcastStatus(session, "error", `Restart failed: ${error}`);
    }
};

export const addSSEClient = (client: Response, workspaceId?: string) => {
    const session = sessionFor(workspaceId);
    if (!session) return;
    session.sseClients.push(client);
    log.debug(`SSE client added. Total clients: ${session.sseClients.length}`);

    // If QR is already available, send it immediately
    if (session.currentQR) {
        try {
            log.debug("Sending existing QR to new client");
            const data = JSON.stringify({ type: "qr", qr: session.currentQR });
            client.write(`data: ${data}\n\n`);
        } catch (error) {
            log.debug("Error sending QR to new client");
        }
    }
};

export const removeSSEClient = (client: Response, workspaceId?: string) => {
    const session = sessionFor(workspaceId);
    if (session) session.sseClients = session.sseClients.filter((c) => c !== client);
};
