// Catalog of the backend MCP (Model Context Protocol) servers and their tools.
// Mirrors src/mcp/src/registry.ts + tools/* in the backend. The base URL comes
// from NEXT_PUBLIC_WHATSAPP_API_URL; each server is reachable at `${base}/mcp/<name>`.

export interface McpTool {
  name: string;
  description: string;
  group?: string;
  /** Write/outward-facing or destructive action (shown with a warning badge). */
  write?: boolean;
}

export interface McpServerInfo {
  name: string;
  title: string;
  description: string;
  /** lucide icon key, mapped to a component in the page */
  icon: string;
  accent: string;
  backedBy: string;
  requiresEnv?: string[];
  tools: McpTool[];
}

export const MCP_SERVERS: McpServerInfo[] = [
  {
    name: "whatsapp",
    title: "WhatsApp",
    description:
      "Contacts, chats, messages, group admin, rich content, labels, presence and session — over the live WhatsApp Web session.",
    icon: "MessageCircle",
    accent: "#25D366",
    backedBy: "whatsapp-web.js (shared live session)",
    tools: [
      // Contacts
      { group: "Contacts", name: "wa_list_contacts", description: "List known contacts (optional limit)." },
      { group: "Contacts", name: "wa_get_contact", description: "Fetch a contact's details by ID." },
      { group: "Contacts", name: "wa_get_profile_pic", description: "Get a contact's profile picture URL." },
      { group: "Contacts", name: "wa_is_registered_user", description: "Check if an ID is on WhatsApp." },
      { group: "Contacts", name: "wa_get_common_groups", description: "Groups in common with a contact." },
      { group: "Contacts", name: "wa_get_country_code", description: "Resolve a number's country code." },
      { group: "Contacts", name: "wa_get_formatted_number", description: "Human-format a number." },
      { group: "Contacts", name: "wa_get_contact_about", description: "Read a contact's 'about' text." },
      { group: "Contacts", name: "wa_get_contact_device_count", description: "Linked device count." },
      { group: "Contacts", name: "wa_list_blocked_contacts", description: "List blocked contacts." },
      { group: "Contacts", name: "wa_block_contact", description: "Block a contact.", write: true },
      { group: "Contacts", name: "wa_unblock_contact", description: "Unblock a contact.", write: true },
      { group: "Contacts", name: "wa_set_customer_note", description: "Set a Business customer note.", write: true },
      { group: "Contacts", name: "wa_get_customer_note", description: "Read a Business customer note." },
      { group: "Contacts", name: "wa_save_addressbook_contact", description: "Create/edit an address-book contact.", write: true },
      { group: "Contacts", name: "wa_delete_addressbook_contact", description: "Delete an address-book contact.", write: true },
      // Chats
      { group: "Chats", name: "wa_list_chats", description: "List all chats (optional limit)." },
      { group: "Chats", name: "wa_get_chat", description: "Fetch a chat (group metadata if group)." },
      { group: "Chats", name: "wa_fetch_messages", description: "Load recent messages from a chat." },
      { group: "Chats", name: "wa_get_pinned_messages", description: "Get pinned messages in a chat." },
      { group: "Chats", name: "wa_archive_chat", description: "Archive a chat.", write: true },
      { group: "Chats", name: "wa_unarchive_chat", description: "Unarchive a chat.", write: true },
      { group: "Chats", name: "wa_pin_chat", description: "Pin a chat.", write: true },
      { group: "Chats", name: "wa_unpin_chat", description: "Unpin a chat.", write: true },
      { group: "Chats", name: "wa_mute_chat", description: "Mute a chat (optionally until a date).", write: true },
      { group: "Chats", name: "wa_unmute_chat", description: "Unmute a chat.", write: true },
      { group: "Chats", name: "wa_mark_chat_unread", description: "Mark a chat unread.", write: true },
      { group: "Chats", name: "wa_mark_chat_seen", description: "Mark a chat seen (read receipts).", write: true },
      { group: "Chats", name: "wa_sync_history", description: "Trigger a history sync for a chat.", write: true },
      { group: "Chats", name: "wa_clear_chat", description: "Delete all messages in a chat.", write: true },
      { group: "Chats", name: "wa_delete_chat", description: "Delete an entire chat.", write: true },
      // Messages
      { group: "Messages", name: "wa_get_message", description: "Fetch a message by ID." },
      { group: "Messages", name: "wa_search_messages", description: "Full-text search messages." },
      { group: "Messages", name: "wa_get_message_info", description: "Delivery/read info for a sent message." },
      { group: "Messages", name: "wa_get_message_reactions", description: "List reactions on a message." },
      { group: "Messages", name: "wa_react_to_message", description: "React to a message with an emoji.", write: true },
      { group: "Messages", name: "wa_reply_to_message", description: "Reply quoting a message.", write: true },
      { group: "Messages", name: "wa_forward_message", description: "Forward a message to another chat.", write: true },
      { group: "Messages", name: "wa_edit_message", description: "Edit a sent message.", write: true },
      { group: "Messages", name: "wa_delete_message", description: "Delete a message (optionally for everyone).", write: true },
      { group: "Messages", name: "wa_star_message", description: "Star a message.", write: true },
      { group: "Messages", name: "wa_unstar_message", description: "Unstar a message.", write: true },
      // Group admin
      { group: "Group admin", name: "wa_create_group", description: "Create a group with participants.", write: true },
      { group: "Group admin", name: "wa_get_group", description: "Group metadata + participants." },
      { group: "Group admin", name: "wa_add_participants", description: "Add participants.", write: true },
      { group: "Group admin", name: "wa_remove_participants", description: "Remove participants.", write: true },
      { group: "Group admin", name: "wa_promote_participants", description: "Promote to admin.", write: true },
      { group: "Group admin", name: "wa_demote_participants", description: "Demote admins.", write: true },
      { group: "Group admin", name: "wa_set_group_subject", description: "Update group subject.", write: true },
      { group: "Group admin", name: "wa_set_group_description", description: "Update group description.", write: true },
      { group: "Group admin", name: "wa_set_messages_admins_only", description: "Only admins can message.", write: true },
      { group: "Group admin", name: "wa_set_info_admins_only", description: "Only admins edit info.", write: true },
      { group: "Group admin", name: "wa_set_add_members_admins_only", description: "Only admins add members.", write: true },
      { group: "Group admin", name: "wa_get_group_invite_code", description: "Get invite code + link." },
      { group: "Group admin", name: "wa_revoke_group_invite", description: "Revoke + regenerate invite.", write: true },
      { group: "Group admin", name: "wa_leave_group", description: "Leave a group.", write: true },
      { group: "Group admin", name: "wa_list_membership_requests", description: "List join requests." },
      { group: "Group admin", name: "wa_approve_membership_requests", description: "Approve join requests.", write: true },
      { group: "Group admin", name: "wa_reject_membership_requests", description: "Reject join requests.", write: true },
      { group: "Group admin", name: "wa_accept_group_invite", description: "Join a group via invite code.", write: true },
      { group: "Group admin", name: "wa_get_group_invite_info", description: "Inspect an invite code." },
      // Rich content / labels / presence / session
      { group: "Rich content", name: "wa_send_location", description: "Send a location pin.", write: true },
      { group: "Rich content", name: "wa_send_poll", description: "Send a poll.", write: true },
      { group: "Rich content", name: "wa_get_poll_votes", description: "Get votes on a poll." },
      { group: "Rich content", name: "wa_send_contact_card", description: "Share a contact vCard.", write: true },
      { group: "Labels", name: "wa_list_labels", description: "List Business labels." },
      { group: "Labels", name: "wa_get_chat_labels", description: "Labels on a chat." },
      { group: "Labels", name: "wa_get_chats_by_label", description: "Chats with a label." },
      { group: "Labels", name: "wa_set_chat_labels", description: "Add/remove labels on chats.", write: true },
      { group: "Presence / session", name: "wa_set_presence", description: "Set online/offline.", write: true },
      { group: "Presence / session", name: "wa_set_status", description: "Set 'about'/status text.", write: true },
      { group: "Presence / session", name: "wa_set_display_name", description: "Set display name.", write: true },
      { group: "Presence / session", name: "wa_send_typing_state", description: "Show typing/recording.", write: true },
      { group: "Presence / session", name: "wa_get_state", description: "Connection state." },
      { group: "Presence / session", name: "wa_get_connection_info", description: "Account identity + state." },
      { group: "Presence / session", name: "wa_get_wweb_version", description: "WhatsApp Web version." },
      // Messaging & campaigns (Phase 1 — queue-routed, opt-out aware)
      { group: "Messaging & campaigns", name: "wa_send_text", description: "Queue a text message (respects limits + opt-out).", write: true },
      { group: "Messaging & campaigns", name: "wa_send_media", description: "Queue a media message by URL.", write: true },
      { group: "Messaging & campaigns", name: "wa_send_to_group", description: "Send to a group (immediate).", write: true },
      { group: "Messaging & campaigns", name: "wa_set_campaign_status", description: "Start / pause / complete a campaign.", write: true },
      { group: "Messaging & campaigns", name: "wa_list_inbox_messages", description: "List inbox/outbox rows." },
      { group: "Messaging & campaigns", name: "wa_get_conversation_history", description: "Recent chat history for a contact." },
      { group: "Messaging & campaigns", name: "wa_get_conversation_summary", description: "Stored AI conversation summary." },
    ],
  },
  {
    name: "email",
    title: "Email",
    description: "Send email and manage audiences, contacts, inbox and campaigns via Resend.",
    icon: "Mail",
    accent: "#1BA4E5",
    backedBy: "Resend + email data-layer",
    tools: [
      { name: "email_send", description: "Send an email (from defaults to MAIL_SENDER).", write: true },
      { name: "email_list_audiences", description: "List email audiences with counts." },
      { name: "email_get_audience", description: "Fetch one audience by ID." },
      { name: "email_upload_contacts", description: "Upsert contacts into an audience.", write: true },
      { name: "email_inbox_list", description: "Inbox emails grouped by sender." },
      { name: "email_get_by_sender", description: "All emails from a sender." },
      { name: "email_mark_read", description: "Mark an inbox email read.", write: true },
      { name: "email_fetch_received", description: "Pull received emails from Resend." },
      { name: "email_get_received", description: "Full content of one received email." },
      { name: "email_campaign_pending_count", description: "Pending emails left in a campaign." },
      { name: "email_set_campaign_status", description: "Set campaign active/paused/completed.", write: true },
      { name: "email_unsubscribe_contact", description: "Mark a contact unsubscribed.", write: true },
    ],
  },
  {
    name: "sms",
    title: "SMS",
    description: "Send SMS and manage audiences, contacts, settings, stats and campaigns via Twilio.",
    icon: "Smartphone",
    accent: "#8B5CF6",
    backedBy: "Twilio + SMS data-layer",
    tools: [
      { name: "sms_send", description: "Send an SMS to an E.164 number.", write: true },
      { name: "sms_list_audiences", description: "List SMS audiences with counts." },
      { name: "sms_upload_contacts", description: "Upsert contacts into an audience.", write: true },
      { name: "sms_get_settings", description: "Rate-limit / break settings." },
      { name: "sms_get_stats", description: "Whether the send limit is exceeded." },
      { name: "sms_complete_campaign", description: "Mark a campaign completed.", write: true },
    ],
  },
  {
    name: "insta",
    title: "Instagram",
    description: "Account, media, comments, insights and direct messages via the Meta Graph API.",
    icon: "Instagram",
    accent: "#E1306C",
    backedBy: "Meta Graph API",
    requiresEnv: ["INSTAGRAM_ACCESS_TOKEN", "INSTAGRAM_ACCOUNT_ID"],
    tools: [
      { name: "ig_get_account", description: "Account profile + counts." },
      { name: "ig_list_media", description: "Recent media (posts)." },
      { name: "ig_get_media_comments", description: "Comments on a media object." },
      { name: "ig_reply_to_comment", description: "Reply to a comment (public).", write: true },
      { name: "ig_hide_comment", description: "Hide/unhide a comment.", write: true },
      { name: "ig_get_insights", description: "Account insights for a metric." },
      { name: "ig_publish_photo", description: "Publish a photo post from a URL.", write: true },
      { name: "ig_list_conversations", description: "DM conversations." },
      { name: "ig_get_conversation_messages", description: "Messages in a conversation." },
      { name: "ig_send_dm", description: "Send a direct message.", write: true },
      { name: "ig_sync_inbox", description: "Pull DMs into the instagram_inbox table.", write: true },
    ],
  },
  {
    name: "analytics",
    title: "Analytics",
    description: "Cross-channel rate-limit/stats, auto-reply logs and automation settings (read-only).",
    icon: "TrendingUp",
    accent: "#F59E0B",
    backedBy: "Supabase stats + logs",
    tools: [
      { name: "analytics_whatsapp_inbox_limit", description: "WhatsApp outbox limit status." },
      { name: "analytics_whatsapp_limit", description: "WhatsApp updates limit status." },
      { name: "analytics_sms_limit", description: "SMS limit status." },
      { name: "analytics_email_campaign_pending", description: "Pending count for an email campaign." },
      { name: "analytics_auto_reply_logs", description: "Recent AI/flow auto-reply logs." },
      { name: "analytics_whatsapp_logs_config", description: "Configured api_logs groups." },
      { name: "analytics_automation_settings", description: "Automation settings per channel." },
    ],
  },
  {
    name: "crm",
    title: "CRM",
    description: "Unified audiences, contact upload and the cross-channel opt-out registry.",
    icon: "Users",
    accent: "#10B981",
    backedBy: "Supabase contacts + audiences",
    tools: [
      { name: "crm_list_whatsapp_audiences", description: "WhatsApp audiences." },
      { name: "crm_list_email_audiences", description: "Email audiences." },
      { name: "crm_list_sms_audiences", description: "SMS audiences." },
      { name: "crm_add_whatsapp_contacts", description: "Insert WhatsApp contacts.", write: true },
      { name: "crm_add_email_contacts", description: "Upsert email contacts.", write: true },
      { name: "crm_add_sms_contacts", description: "Upsert SMS contacts.", write: true },
      { name: "crm_check_opt_out", description: "Check a contact's opt-out status." },
      { name: "crm_mark_opted_out", description: "Add a contact to the opt-out registry.", write: true },
    ],
  },
  {
    name: "automation",
    title: "Automation",
    description: "AI auto-reply automation config: feature toggles, prompt config and conditional flows.",
    icon: "Bot",
    accent: "#6366F1",
    backedBy: "Supabase automation tables",
    tools: [
      { name: "automation_get_settings", description: "Get automation flags + AI reply delay." },
      { name: "automation_update_settings", description: "Toggle AI/conditional, set delay.", write: true },
      { name: "automation_get_prompt_config", description: "Get AI prompt config." },
      { name: "automation_update_prompt_config", description: "Update prompt/tone/topics/fallback.", write: true },
      { name: "automation_list_flows", description: "List conditional flows." },
      { name: "automation_upsert_flow", description: "Create or update a flow.", write: true },
      { name: "automation_delete_flow", description: "Delete a flow.", write: true },
    ],
  },
];

/** Resolve the backend base URL (no trailing slash). */
export const getMcpBaseUrl = (): string =>
  (process.env.NEXT_PUBLIC_WHATSAPP_API_URL || "http://localhost:3001").replace(/\/+$/, "");
