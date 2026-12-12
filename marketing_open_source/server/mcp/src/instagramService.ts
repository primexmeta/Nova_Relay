/**
 * instagramService
 * ----------------
 * Thin wrappers over the Meta Graph API for Instagram (messaging, comments,
 * media, insights). Unlike WhatsApp there is no in-process session — these are
 * stateless HTTPS calls authenticated with a Graph API token.
 *
 * Config is read from the environment at call time (so the module is importable
 * without credentials, and tests can exercise the "not configured" path):
 *   INSTAGRAM_ACCESS_TOKEN   long-lived Graph API token
 *   INSTAGRAM_ACCOUNT_ID     Instagram Business/Creator account ID
 *   INSTAGRAM_GRAPH_VERSION  Graph API version (default v21.0)
 */

const sourceEnv: Record<string, string | undefined> =
    typeof Bun !== "undefined" && Bun.env ? Bun.env : process.env;

interface IgConfig {
    token: string;
    accountId: string;
    version: string;
}

const requireConfig = (): IgConfig => {
    const token = sourceEnv["INSTAGRAM_ACCESS_TOKEN"];
    const accountId = sourceEnv["INSTAGRAM_ACCOUNT_ID"];
    const version = sourceEnv["INSTAGRAM_GRAPH_VERSION"] || "v21.0";
    if (!token || !accountId) {
        throw new Error(
            "Instagram not configured. Set INSTAGRAM_ACCESS_TOKEN and INSTAGRAM_ACCOUNT_ID in the environment."
        );
    }
    return { token, accountId, version };
};

interface ApiOptions {
    method?: "GET" | "POST" | "DELETE";
    query?: Record<string, string | number | undefined>;
    body?: Record<string, unknown>;
}

const api = async (path: string, options: ApiOptions = {}): Promise<any> => {
    const cfg = requireConfig();
    const { method = "GET", query = {}, body } = options;

    const url = new URL(`https://graph.facebook.com/${cfg.version}/${path}`);
    for (const [key, value] of Object.entries(query)) {
        if (value !== undefined) url.searchParams.set(key, String(value));
    }
    url.searchParams.set("access_token", cfg.token);

    const response = await fetch(url.toString(), {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
    });

    const json: any = await response.json().catch(() => ({}));
    if (!response.ok) {
        const message = json?.error?.message ?? JSON.stringify(json);
        throw new Error(`Instagram Graph API ${response.status}: ${message}`);
    }
    return json;
};

/** Resolve the configured account id (throws if unconfigured). */
const accountId = (): string => requireConfig().accountId;

// ---------------------------------------------------------------------------
// Account / media
// ---------------------------------------------------------------------------

export const getAccount = async (fields?: string) =>
    api(accountId(), {
        query: {
            fields:
                fields ??
                "id,username,name,biography,followers_count,follows_count,media_count,profile_picture_url",
        },
    });

export const listMedia = async (limit?: number) =>
    api(`${accountId()}/media`, {
        query: {
            fields: "id,caption,media_type,media_url,permalink,timestamp,like_count,comments_count",
            limit,
        },
    });

export const getMediaComments = async (mediaId: string) =>
    api(`${mediaId}/comments`, { query: { fields: "id,text,username,timestamp,like_count,replies" } });

export const replyToComment = async (commentId: string, message: string) =>
    api(`${commentId}/replies`, { method: "POST", body: { message } });

export const hideComment = async (commentId: string, hide: boolean) =>
    api(`${commentId}`, { method: "POST", body: { hide } });

export const getInsights = async (metric: string, period?: string) =>
    api(`${accountId()}/insights`, { query: { metric, period: period ?? "day" } });

/** Publish a photo: create a media container, then publish it. */
export const publishPhoto = async (imageUrl: string, caption?: string) => {
    const container = await api(`${accountId()}/media`, {
        method: "POST",
        body: { image_url: imageUrl, caption },
    });
    return api(`${accountId()}/media_publish`, {
        method: "POST",
        body: { creation_id: container.id },
    });
};

// ---------------------------------------------------------------------------
// Messaging (Instagram DMs via the Messaging API)
// ---------------------------------------------------------------------------

export const listConversations = async (limit?: number) =>
    api(`${accountId()}/conversations`, {
        query: { platform: "instagram", fields: "id,participants,updated_time,message_count", limit },
    });

export const getConversationMessages = async (conversationId: string) =>
    api(`${conversationId}`, {
        query: { fields: "messages{id,from,to,message,created_time}" },
    });

export const sendDirectMessage = async (recipientId: string, text: string) =>
    api(`${accountId()}/messages`, {
        method: "POST",
        body: { recipient: { id: recipientId }, message: { text } },
    });

/**
 * Pull DM messages across recent conversations into a flat, storable shape.
 * Used by the `ig_sync_inbox` tool to persist messages into Supabase.
 */
export const fetchInboxMessages = async (
    limit?: number
): Promise<
    {
        message_id: string;
        conversation_id: string;
        from_id: string | null;
        to_id: string | null;
        text: string | null;
        created_time: string | null;
    }[]
> => {
    const conversations = await listConversations(limit);
    const out: {
        message_id: string;
        conversation_id: string;
        from_id: string | null;
        to_id: string | null;
        text: string | null;
        created_time: string | null;
    }[] = [];

    for (const conv of conversations?.data ?? []) {
        const detail = await getConversationMessages(conv.id);
        for (const m of detail?.messages?.data ?? []) {
            out.push({
                message_id: m.id,
                conversation_id: conv.id,
                from_id: m.from?.id ?? null,
                to_id: m.to?.data?.[0]?.id ?? null,
                text: m.message ?? null,
                created_time: m.created_time ?? null,
            });
        }
    }
    return out;
};
