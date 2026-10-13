import { createHmac, timingSafeEqual } from "node:crypto"
import { requireEnv } from "@/lib/instagram/server"
import {
  ProviderError,
  type ConnectedAccount,
  type ContactProfile,
  type FailureReason,
  type InstagramActions,
  type MessageRecipient,
  type NormalizedEvent,
  type OutboundMessage,
} from "@/lib/instagram/types"

// Instagram API with Instagram Login. Ported from ochra-automation's provider adapter.

const GRAPH = process.env.INSTAGRAM_GRAPH_BASE ?? "https://graph.instagram.com"
const OAUTH_BASE = process.env.INSTAGRAM_OAUTH_BASE ?? "https://api.instagram.com"
const GRAPH_VERSION = "v25.0"
const SCOPES = [
  "instagram_business_basic",
  "instagram_business_manage_comments",
  "instagram_business_manage_messages",
]
// live_comments needs no extra permission: it rides on the comments scope.
const SUBSCRIBED_FIELDS = ["comments", "live_comments", "messages", "messaging_postbacks"]

// Meta rate-limit / throttling codes worth retrying
const RETRYABLE_CODES = new Set([1, 2, 4, 17, 32, 341, 613])

// Meta's messaging failures, keyed "code/subcode" first, then "code" alone.
// https://developers.facebook.com/docs/messenger-platform/error-codes
const FAILURE_CODES: Record<string, FailureReason> = {
  "10/2534022": "dm_window_closed",
  "10/2018300": "another_app",
  "100/2534025": "comment_unavailable",
  "100/2018001": "recipient_unavailable",
  "100/2534014": "recipient_unavailable",
  "100/2534001": "recipient_unavailable",
  "190": "token_invalid",
  "200/2534041": "dm_closed",
  "200/2534066": "token_invalid",
  "368/1404169": "rate_limited",
  "368": "rate_limited",
  "551/1545041": "recipient_unavailable",
  "551": "recipient_unavailable",
  "613/2534040": "rate_limited",
  "613": "rate_limited",
  "1/1545120": "temporary",
  "2/1545133": "temporary",
  "10900": "already_replied",
  "10903/1893049": "recipient_restricted",
  "10903": "recipient_restricted",
  "10904/1893050": "dm_closed",
}

function classify(code?: number, subcode?: number): FailureReason {
  if (code === undefined) return "unknown"
  return FAILURE_CODES[`${code}/${subcode}`] ?? FAILURE_CODES[String(code)] ?? "unknown"
}

type GraphError = { error?: { message?: string; code?: number; error_subcode?: number; type?: string } }

/** Minutes Meta says until it lets us back in, read off the business-use-case header. */
function regainSeconds(res: Response): number {
  try {
    const raw = res.headers.get("x-business-use-case-usage")
    if (!raw) return 0
    const entries = Object.values(JSON.parse(raw) as Record<string, unknown[]>).flat()
    const minutes = Math.max(
      0,
      ...entries.map((e) => (e as { estimated_time_to_regain_access?: number }).estimated_time_to_regain_access ?? 0),
    )
    return minutes * 60
  } catch {
    return 0
  }
}

async function graph<T>(url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, { ...init, cache: "no-store" })
  const body = (await res.json().catch(() => ({}))) as T & GraphError
  if (!res.ok || body.error) {
    const code = body.error?.code
    const reason = classify(code, body.error?.error_subcode)
    // Meta's own estimate first; a Retry-After header second; nothing invented.
    const retryAfterHeader = Number(res.headers.get("retry-after"))
    const regain = regainSeconds(res)
    throw new ProviderError(body.error?.message ?? `Instagram API error (${res.status})`, {
      status: res.status,
      code,
      retryAfterSeconds:
        regain > 0 ? regain : Number.isFinite(retryAfterHeader) && retryAfterHeader > 0 ? retryAfterHeader : undefined,
      retryable:
        reason === "temporary" ||
        reason === "rate_limited" ||
        res.status === 429 ||
        res.status >= 500 ||
        (code !== undefined && RETRYABLE_CODES.has(code)),
      // 190 = OAuthException: token invalid, expired or revoked by the user
      authError: reason === "token_invalid",
      reason,
      raw: body,
    })
  }
  return body
}

function versioned(path: string, params: Record<string, string> = {}) {
  const url = new URL(`${GRAPH}/${GRAPH_VERSION}/${path}`)
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v))
  return url.toString()
}

function toGraphMessage(message: OutboundMessage) {
  if (message.buttons?.length) {
    return {
      attachment: {
        type: "template",
        payload: {
          template_type: "button",
          text: message.text,
          buttons: message.buttons.map((b) =>
            b.type === "url"
              ? { type: "web_url", url: b.url, title: b.title }
              : { type: "postback", title: b.title, payload: b.payload },
          ),
        },
      },
    }
  }
  if (message.quickReplies?.length) {
    return {
      text: message.text,
      quick_replies: message.quickReplies.map((q) => ({ content_type: "text", title: q.title, payload: q.payload })),
    }
  }
  return { text: message.text }
}

export function instagramActions(accessToken: string, externalAccountId: string): InstagramActions {
  const auth = { Authorization: `Bearer ${accessToken}` }

  return {
    async replyToComment(commentId, text) {
      return graph<{ id: string }>(versioned(`${commentId}/replies`), {
        method: "POST",
        headers: { ...auth, "Content-Type": "application/json" },
        body: JSON.stringify({ message: text }),
      })
    },

    async sendMessage(recipient: MessageRecipient, message) {
      const to = "commentId" in recipient ? { comment_id: recipient.commentId } : { id: recipient.contactExternalId }
      const res = await graph<{ recipient_id?: string; message_id: string }>(
        versioned(`${externalAccountId}/messages`),
        {
          method: "POST",
          headers: { ...auth, "Content-Type": "application/json" },
          body: JSON.stringify({ recipient: to, message: toGraphMessage(message) }),
        },
      )
      return { messageId: res.message_id }
    },

    // Only works once the contact has messaged the account or tapped a button (Meta consent rule).
    async getContactProfile(contactExternalId): Promise<ContactProfile> {
      const p = await graph<{
        name?: string
        username?: string
        profile_pic?: string
        follower_count?: number
        is_user_follow_business?: boolean
      }>(
        versioned(contactExternalId, {
          fields: "name,username,profile_pic,follower_count,is_user_follow_business,is_business_follow_user",
        }),
        { headers: auth },
      )
      return {
        externalUserId: contactExternalId,
        username: p.username,
        displayName: p.name,
        avatarUrl: p.profile_pic,
        followerCount: p.follower_count,
        followsAccount: p.is_user_follow_business,
      }
    },

    async listRecentContent(limit) {
      const res = await graph<{
        data: {
          id: string
          caption?: string
          media_type?: string
          media_product_type?: string
          media_url?: string
          thumbnail_url?: string
          permalink?: string
          timestamp?: string
        }[]
      }>(
        versioned(`${externalAccountId}/media`, {
          fields: "id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp",
          limit: String(limit),
        }),
        { headers: auth },
      )
      return res.data.map((m) => ({
        id: m.id,
        caption: m.caption,
        kind: m.media_product_type === "REELS" ? "Reel" : "Post",
        thumbnailUrl: m.thumbnail_url ?? (m.media_type === "VIDEO" ? undefined : m.media_url),
        permalink: m.permalink,
        createdAt: m.timestamp,
      }))
    },
  }
}

type RawEntry = {
  id: string
  time?: number
  changes?: { field: string; value: Record<string, unknown> }[]
  messaging?: {
    sender: { id: string }
    recipient: { id: string }
    timestamp: number | string
    message?: {
      mid: string
      text?: string
      is_echo?: boolean
      is_deleted?: boolean
      quick_reply?: { payload: string }
      reply_to?: { story?: { id?: string; url?: string } }
      attachments?: { type?: string; payload?: { url?: string } }[]
    }
    postback?: { mid: string; title: string; payload: string }
  }[]
}

export function parseWebhook(body: unknown): NormalizedEvent[] {
  const payload = body as { object?: string; entry?: RawEntry[] }
  if (payload?.object !== "instagram" || !Array.isArray(payload.entry)) return []

  const events: NormalizedEvent[] = []

  for (const entry of payload.entry) {
    const accountId = String(entry.id)

    for (const change of entry.changes ?? []) {
      const live = change.field === "live_comments"
      if (change.field !== "comments" && !live) continue
      const v = change.value as {
        id?: string
        comment_id?: string
        text?: string
        parent_id?: string
        from?: { id: string; username?: string }
        media?: { id: string; media_product_type?: string }
      }
      const commentId = v.id ?? v.comment_id
      // Skip the account's own comments (including our auto-replies) to avoid reply loops.
      if (!commentId || !v.from?.id || !v.media?.id || v.from.id === accountId) continue
      const occurredAt = entry.time ? new Date(entry.time * 1000) : new Date()
      const contact = { externalUserId: v.from.id, username: v.from.username }

      if (live) {
        events.push({
          type: "live_comment.created",
          externalAccountId: accountId,
          externalEventId: `live_comment:${commentId}`,
          occurredAt,
          contact,
          data: { commentId, text: v.text ?? "", mediaId: v.media.id },
          raw: change,
        })
        continue
      }

      events.push({
        type: "comment.created",
        externalAccountId: accountId,
        externalEventId: `comment:${commentId}`,
        occurredAt,
        contact,
        data: {
          commentId,
          text: v.text ?? "",
          mediaId: v.media.id,
          mediaProductType: v.media.media_product_type,
          parentCommentId: v.parent_id,
        },
        raw: change,
      })
    }

    for (const m of entry.messaging ?? []) {
      const occurredAt = new Date(Number(m.timestamp))
      const contact = { externalUserId: m.sender.id }

      if (m.postback) {
        events.push({
          type: "button.clicked",
          externalAccountId: accountId,
          externalEventId: `postback:${m.postback.mid}:${m.postback.payload}`,
          occurredAt,
          contact,
          data: { messageId: m.postback.mid, title: m.postback.title, payload: m.postback.payload },
          raw: m,
        })
        continue
      }

      if (m.message && !m.message.is_echo && !m.message.is_deleted) {
        // Story replies and mentions both arrive on the messages webhook; what sets them apart
        // is what the message is attached to.
        const story = m.message.reply_to?.story
        if (story) {
          events.push({
            type: "story.reply",
            externalAccountId: accountId,
            externalEventId: `message:${m.message.mid}`,
            occurredAt,
            contact,
            data: { messageId: m.message.mid, text: m.message.text, storyId: story.id, storyUrl: story.url },
            raw: m,
          })
          continue
        }

        const mention = m.message.attachments?.find((a) => a.type === "story_mention")
        if (mention) {
          events.push({
            type: "story.mention",
            externalAccountId: accountId,
            externalEventId: `message:${m.message.mid}`,
            occurredAt,
            contact,
            data: { messageId: m.message.mid, text: m.message.text, storyUrl: mention.payload?.url },
            raw: m,
          })
          continue
        }

        events.push({
          type: "message.received",
          externalAccountId: accountId,
          externalEventId: `message:${m.message.mid}`,
          occurredAt,
          contact,
          data: { messageId: m.message.mid, text: m.message.text, quickReplyPayload: m.message.quick_reply?.payload },
          raw: m,
        })
      }
    }
  }

  return events
}

export function authorizeUrl(state: string, redirectUri: string): string {
  const url = new URL("https://www.instagram.com/oauth/authorize")
  url.searchParams.set("client_id", requireEnv("INSTAGRAM_APP_ID"))
  url.searchParams.set("redirect_uri", redirectUri)
  url.searchParams.set("response_type", "code")
  url.searchParams.set("scope", SCOPES.join(","))
  url.searchParams.set("state", state)
  return url.toString()
}

export async function completeAuthorization(code: string, redirectUri: string): Promise<ConnectedAccount> {
  const form = new URLSearchParams({
    client_id: requireEnv("INSTAGRAM_APP_ID"),
    client_secret: requireEnv("INSTAGRAM_APP_SECRET"),
    grant_type: "authorization_code",
    redirect_uri: redirectUri,
    code,
  })
  type ShortToken = { access_token: string; user_id: string | number; permissions?: string[] | string }
  const short = await graph<ShortToken | { data: ShortToken[] }>(`${OAUTH_BASE}/oauth/access_token`, {
    method: "POST",
    body: form,
  })
  const token = "data" in short ? short.data[0] : short

  // Short-lived (1h) → long-lived (60 days)
  const long = await graph<{ access_token: string; expires_in: number }>(
    `${GRAPH}/access_token?${new URLSearchParams({
      grant_type: "ig_exchange_token",
      client_secret: requireEnv("INSTAGRAM_APP_SECRET"),
      access_token: token.access_token,
    })}`,
  )

  const me = await graph<{ user_id: string; username?: string; name?: string; profile_picture_url?: string }>(
    versioned("me", { fields: "user_id,username,name,profile_picture_url" }),
    { headers: { Authorization: `Bearer ${long.access_token}` } },
  )

  const permissions = Array.isArray(token.permissions)
    ? token.permissions
    : (token.permissions ?? "").split(",").filter(Boolean)

  return {
    externalAccountId: String(me.user_id),
    username: me.username,
    displayName: me.name,
    avatarUrl: me.profile_picture_url,
    scopes: permissions,
    accessToken: long.access_token,
    tokenExpiresAt: new Date(Date.now() + long.expires_in * 1000),
    // Deauthorize / data-deletion callbacks may identify the user by this app-scoped id
    metadata: { appScopedUserId: String(token.user_id) },
  }
}

export async function refreshAccessToken(accessToken: string) {
  const res = await graph<{ access_token: string; expires_in: number }>(
    `${GRAPH}/refresh_access_token?${new URLSearchParams({ grant_type: "ig_refresh_token", access_token: accessToken })}`,
  )
  return { accessToken: res.access_token, expiresAt: new Date(Date.now() + res.expires_in * 1000) }
}

/** Meta treats this as "set the list to this", so calling it again is harmless. */
export async function subscribeToEvents(accessToken: string) {
  await graph<{ success: boolean }>(versioned("me/subscribed_apps", { subscribed_fields: SUBSCRIBED_FIELDS.join(",") }), {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}` },
  })
}

/** Webhook setup handshake: the body to echo back, or null to reject. */
export function verifyChallenge(params: URLSearchParams): string | null {
  if (params.get("hub.mode") !== "subscribe") return null
  if (params.get("hub.verify_token") !== requireEnv("META_WEBHOOK_VERIFY_TOKEN")) return null
  return params.get("hub.challenge")
}

export function verifyWebhookSignature(rawBody: string, headers: Headers): boolean {
  const signatureHeader = headers.get("x-hub-signature-256")
  if (!signatureHeader?.startsWith("sha256=")) return false
  const expected = createHmac("sha256", requireEnv("INSTAGRAM_APP_SECRET")).update(rawBody, "utf8").digest()
  const received = Buffer.from(signatureHeader.slice("sha256=".length), "hex")
  return received.length === expected.length && timingSafeEqual(received, expected)
}

/** Signed callback Meta sends on app removal / data deletion; null if the signature is invalid. */
export function parseSignedRequest(signedRequest: string): { userId: string } | null {
  const [encodedSignature, encodedPayload] = signedRequest.split(".")
  if (!encodedSignature || !encodedPayload) return null

  const expected = createHmac("sha256", requireEnv("INSTAGRAM_APP_SECRET")).update(encodedPayload).digest()
  const received = Buffer.from(encodedSignature, "base64url")
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) return null

  try {
    const payload = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8")) as {
      user_id?: string | number
      algorithm?: string
    }
    if (payload.algorithm?.toUpperCase() !== "HMAC-SHA256" || payload.user_id === undefined) return null
    return { userId: String(payload.user_id) }
  } catch {
    return null
  }
}
