// Shapes the automation engine works with. The Instagram adapter (provider.ts) turns Meta's
// webhooks into these and turns these back into Graph API calls.

export type ContactRef = {
  externalUserId: string
  username?: string
}

type EventBase = {
  // the connected account (ours) that received the event
  externalAccountId: string
  // stable id used to dedupe Meta's retries
  externalEventId: string
  occurredAt: Date
  contact: ContactRef
  raw: unknown
}

export type CommentCreatedEvent = EventBase & {
  type: "comment.created"
  data: { commentId: string; text: string; mediaId: string; mediaProductType?: string; parentCommentId?: string }
}

export type MessageReceivedEvent = EventBase & {
  type: "message.received"
  data: { messageId: string; text?: string; quickReplyPayload?: string }
}

export type ButtonClickedEvent = EventBase & {
  type: "button.clicked"
  data: { messageId: string; title: string; payload: string }
}

/** Someone replied to one of the account's stories. Arrives as a DM carrying the story it answers. */
export type StoryReplyEvent = EventBase & {
  type: "story.reply"
  data: { messageId: string; text?: string; storyId?: string; storyUrl?: string }
}

/** Someone put the account in their own story. Arrives as a DM with the story attached. */
export type StoryMentionEvent = EventBase & {
  type: "story.mention"
  data: { messageId: string; text?: string; storyUrl?: string }
}

/** A comment during one of the account's Lives. Meta refuses a private reply once the Live ends. */
export type LiveCommentCreatedEvent = EventBase & {
  type: "live_comment.created"
  data: { commentId: string; text: string; mediaId: string }
}

export type NormalizedEvent =
  | CommentCreatedEvent
  | MessageReceivedEvent
  | ButtonClickedEvent
  | StoryReplyEvent
  | StoryMentionEvent
  | LiveCommentCreatedEvent
export type EventType = NormalizedEvent["type"]

export type MessageButton =
  | { type: "url"; title: string; url: string }
  | { type: "postback"; title: string; payload: string }

export type QuickReply = { title: string; payload: string }

export type OutboundMessage = {
  text: string
  buttons?: MessageButton[]
  quickReplies?: QuickReply[]
}

// Who a message goes to: an existing conversation participant, or a comment (private reply).
export type MessageRecipient = { contactExternalId: string } | { commentId: string }

export type ContactProfile = {
  externalUserId: string
  username?: string
  displayName?: string
  avatarUrl?: string
  followerCount?: number
  followsAccount?: boolean
}

export type ConnectedAccount = {
  externalAccountId: string
  username?: string
  displayName?: string
  avatarUrl?: string
  scopes: string[]
  accessToken: string
  tokenExpiresAt: Date | null
  metadata?: Record<string, unknown>
}

export type ContentItem = {
  id: string
  caption?: string
  kind?: string
  thumbnailUrl?: string
  permalink?: string
  createdAt?: string
}

export interface InstagramActions {
  replyToComment(commentId: string, text: string): Promise<{ id: string }>
  sendMessage(recipient: MessageRecipient, message: OutboundMessage): Promise<{ messageId: string }>
  getContactProfile(contactExternalId: string): Promise<ContactProfile>
  listRecentContent(limit: number): Promise<ContentItem[]>
}

// Why a step couldn't be delivered. Drives what Activity tells the business.
export type FailureReason =
  | "dm_closed"
  | "dm_window_closed"
  | "already_replied"
  | "comment_unavailable"
  | "recipient_unavailable"
  | "recipient_restricted"
  | "another_app"
  | "rate_limited"
  | "token_invalid"
  | "temporary"
  | "unknown"

const FAILURE_MESSAGES: Record<FailureReason, string> = {
  dm_closed: "They don't accept messages from businesses, so the DM couldn't be delivered.",
  dm_window_closed: "Instagram's reply window for this conversation has closed.",
  already_replied: "Instagram allows one DM per comment, and this comment already got one.",
  comment_unavailable: "The comment is no longer available to reply to — deleted, too old, or restricted.",
  recipient_unavailable: "That Instagram account is unavailable — deactivated, deleted, or it blocked you.",
  recipient_restricted: "Their Instagram settings don't allow this message.",
  another_app: "Another app is handling that conversation, so Instagram refused the message.",
  rate_limited: "Instagram is rate-limiting this account right now.",
  token_invalid: "Instagram stopped accepting this connection. Reconnect the account.",
  temporary: "Instagram had a temporary problem.",
  unknown: "Instagram refused the message.",
}

export class ProviderError extends Error {
  constructor(
    message: string,
    // authError: Meta rejected the access token itself, so the account must be reconnected
    readonly details: {
      status?: number
      code?: number | string
      retryable: boolean
      authError?: boolean
      reason?: FailureReason
      raw?: unknown
      /** How long Meta asked us to wait. Honour it rather than guessing at a backoff. */
      retryAfterSeconds?: number
    },
  ) {
    super(message)
    this.name = "ProviderError"
  }

  get friendlyMessage(): string {
    return FAILURE_MESSAGES[this.details.reason ?? "unknown"]
  }
}
