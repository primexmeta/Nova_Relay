// Which outgoing messages a bot sent. Every message this number sends shows up as "message_create" (fromMe), whether a
// person typed it (phone, dashboard inbox, API, MCP) or an automation or campaign did. A person's reply pauses the bot
// for that chat, so automated sends are noted here first: by text before sending, by message id once sent.

const WINDOW_MS = 2 * 60_000;
const texts: { text: string; at: number }[] = [];
const ids = new Map<string, number>();

const norm = (t: string | null | undefined) => String(t ?? "").replace(/\s+/g, " ").trim();

const prune = (now: number) => {
    while (texts.length && now - texts[0].at > WINDOW_MS) texts.shift();
    for (const [id, at] of ids) if (now - at > WINDOW_MS) ids.delete(id);
};

/** Call before an automation or campaign sends. */
export const noteAutomatedText = (text: string | null | undefined): void => {
    const now = Date.now();
    prune(now);
    texts.push({ text: norm(text), at: now });
};

/** Call with the sent message's id. */
export const noteAutomatedId = (id: string | null | undefined): void => {
    if (!id) return;
    const now = Date.now();
    prune(now);
    ids.set(id, now);
};

/** Was this outgoing message sent by a bot? Uses up the matching text, so a person repeating it later still counts. */
export const wasAutomatedSend = (id: string | null | undefined, text: string | null | undefined): boolean => {
    const now = Date.now();
    prune(now);
    const t = norm(text);
    const i = texts.findIndex((e) => e.text === t);
    if (i >= 0) texts.splice(i, 1);
    return (!!id && ids.has(id)) || i >= 0;
};

/** Run an automated send: noted before (by text) and after (by id). */
export const automatedSend = async <T>(text: string | null | undefined, send: () => Promise<T>): Promise<T> => {
    noteAutomatedText(text);
    const sent = await send();
    noteAutomatedId((sent as { id?: { _serialized?: string } } | null)?.id?._serialized);
    return sent;
};

/** Tests only. */
export const resetAutomatedSends = () => {
    texts.length = 0;
    ids.clear();
};
